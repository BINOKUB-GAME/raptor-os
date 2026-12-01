#!/bin/ksh
# ==============================================================================
# SCRIPT      : install.sh
# REVISION    : 1.1
# DESCRIPTION : Installeur modulaire et automatise de RAPTOR-OS sur socle
#               OpenBSD/amd64. Nouvelles integrations (Rev 1.1) :
#               - Verification du compilateur C (comp80.tgz) avant build
#               - Configuration automatique de /etc/installurl et test reseau
#               - Generation de secrets 24 caracteres 100% compatible OpenBSD
#                 via dd (remplacement de head -c) et sauvegarde securisee
#               - Validation syntaxique pfctl -nf et activation persistante pf
#               - Protection double trigger (UPDATE + DELETE) sur table canary
#               - Attente active du socket MariaDB avant injection SQL
#
# FONCTIONS NUMEROTEES :
#   01. check_environment       - Verification root, socle OS et compilateur C
#   02. install_dependencies    - Config miroir installurl, MariaDB et PHP 8.5
#   03. build_raptor_core       - Compilation et installation de raptor-core/
#   04. deploy_system_configs   - Deploiement system/etc/, pf et passerelle PHP
#   05. harden_mariadb          - Base raptor_db, double canary et identifiants
#   06. apply_rebranding_start  - Identite RAPTOR-OS, pf actif et 6 demons
# ==============================================================================

set -e

REPO_ROOT="$(cd "$(dirname "$0")" && pwd)"
APP_PASS=""
ROOT_PASS=""

# 01. Verification root, socle OS et compilateur C
check_environment() {
    echo "[01/06] Verification de l'environnement systeme..."
    if [ "$(id -u)" -ne 0 ]; then
        echo "ERREUR : Ce script doit etre execute en tant que root."
        exit 1
    fi
    if [ "$(uname -s)" != "OpenBSD" ]; then
        echo "ERREUR : Socle OpenBSD/amd64 requis."
        exit 1
    fi
    if ! command -v cc >/dev/null 2>&1 || ! command -v make >/dev/null 2>&1; then
        echo "ERREUR : Compilateur C (comp80.tgz) manquant. Installez comp80.tgz puis relancez."
        exit 1
    fi

    if [ -z "$RAPTOR_APP_PASS" ]; then
        APP_PASS="$(tr -dc 'A-Za-z0-9' < /dev/urandom | dd bs=1 count=24 2>/dev/null)"
    else
        APP_PASS="$RAPTOR_APP_PASS"
    fi

    if [ -z "$RAPTOR_ROOT_PASS" ]; then
        ROOT_PASS="$(tr -dc 'A-Za-z0-9' < /dev/urandom | dd bs=1 count=24 2>/dev/null)"
    else
        ROOT_PASS="$RAPTOR_ROOT_PASS"
    fi

    if [ -z "$APP_PASS" ] || [ -z "$ROOT_PASS" ]; then
        echo "ERREUR : Echec de generation des secrets aleatoires."
        exit 1
    fi
}

# 02. Config miroir installurl, MariaDB et PHP 8.5
install_dependencies() {
    echo "[02/06] Verification du miroir et installation des paquets..."
    if [ ! -s /etc/installurl ]; then
        echo "https://cdn.openbsd.org/pub/OpenBSD" > /etc/installurl
    fi
    if ! ping -c 1 -w 3 cdn.openbsd.org >/dev/null 2>&1; then
        echo "ERREUR : Aucun acces reseau vers cdn.openbsd.org. Verifiez la connexion avant de continuer."
        exit 1
    fi

    pkg_add -I mariadb-server php%8.5 php-pdo_mysql%8.5
    ln -sf /etc/php-8.5.sample/pdo_mysql.ini /etc/php-8.5/pdo_mysql.ini 2>/dev/null || true
}

# 03. Compilation et installation de raptor-core/
build_raptor_core() {
    echo "[03/06] Compilation des modules C dans raptor-core/..."
    if [ ! -d "$REPO_ROOT/raptor-core" ]; then
        echo "ERREUR : Repertoire $REPO_ROOT/raptor-core introuvable."
        exit 1
    fi

    mkdir -p /usr/local/src /var/www/cgi-bin /var/www/run /var/www/htdocs
    cp -R "$REPO_ROOT/raptor-core/"* /usr/local/src/
    rm -rf /usr/local/src/www

    for dir in /usr/local/src/*; do
        if [ -f "$dir/Makefile" ]; then
            echo "  -> Compilation de $(basename "$dir")"
            (cd "$dir" && make clean && make && make install)
        fi
    done
}

# 04. Deploiement system/etc/, pf et passerelle PHP
deploy_system_configs() {
    echo "[04/06] Deploiement des configurations system/ et de la passerelle PHP..."
    if [ -f "$REPO_ROOT/raptor-core/www/db_test.php" ]; then
        sed "s|CHANGE_ME_RAPTOR_APP_PASS|$APP_PASS|g" "$REPO_ROOT/raptor-core/www/db_test.php" > /var/www/htdocs/db_test.php
        chmod 0644 /var/www/htdocs/db_test.php
    fi

    [ -f "$REPO_ROOT/system/etc/httpd.conf" ] && cp "$REPO_ROOT/system/etc/httpd.conf" /etc/httpd.conf
    if [ -f "$REPO_ROOT/system/etc/pf.conf" ]; then
        cp "$REPO_ROOT/system/etc/pf.conf" /etc/pf.conf
        chmod 0600 /etc/pf.conf
        pfctl -nf /etc/pf.conf
    fi
    cp "$REPO_ROOT/system/etc/rc.d/raptor"* /etc/rc.d/ 2>/dev/null || true
    chmod 0555 /etc/rc.d/raptor* 2>/dev/null || true

    chown -R www:www /var/www/run
    chmod 0755 /var/www/run
}

# 05. Base raptor_db, double canary et identifiants
harden_mariadb() {
    echo "[05/06] Initialisation et durcissement de MariaDB..."
    if [ ! -d /var/mysql/mysql ]; then
        mariadb-install-db --user=_mysql --basedir=/usr/local --datadir=/var/mysql
    fi
    rcctl enable mysqld
    rcctl start mysqld

    i=0
    while [ ! -S /var/run/mysql/mysql.sock ] && [ "$i" -lt 15 ]; do
        sleep 1
        i=$((i + 1))
    done

    cat << SQL | mariadb --no-defaults -u root
CREATE DATABASE IF NOT EXISTS raptor_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE raptor_db;

CREATE TABLE IF NOT EXISTS raptor_status (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS raptor_vault_canary (
    id INT PRIMARY KEY,
    secret_token VARCHAR(128) NOT NULL
);

INSERT IGNORE INTO raptor_vault_canary (id, secret_token) VALUES (1, 'CANARY_TRAP_DO_NOT_TOUCH');

DELIMITER //
DROP TRIGGER IF EXISTS trg_raptor_canary_guard//
CREATE TRIGGER trg_raptor_canary_guard BEFORE UPDATE ON raptor_vault_canary
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RAPTOR_SQL_CANARY_BREACH';
END//
DROP TRIGGER IF EXISTS trg_raptor_canary_delete_guard//
CREATE TRIGGER trg_raptor_canary_delete_guard BEFORE DELETE ON raptor_vault_canary
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RAPTOR_SQL_CANARY_BREACH';
END//
DELIMITER ;

CREATE USER IF NOT EXISTS 'raptor_app'@'127.0.0.1' IDENTIFIED BY '$APP_PASS';
GRANT SELECT, INSERT ON raptor_db.* TO 'raptor_app'@'127.0.0.1';

ALTER USER 'root'@'localhost' IDENTIFIED BY '$ROOT_PASS';
DROP USER IF EXISTS ''@'localhost';
DROP DATABASE IF EXISTS test;
FLUSH PRIVILEGES;
SQL

    printf '[client]\nuser=root\npassword="%s"\n' "$ROOT_PASS" > /root/.my.cnf
    chmod 0600 /root/.my.cnf

    printf 'RAPTOR_ROOT_PASS=%s\nRAPTOR_APP_PASS=%s\n' "$ROOT_PASS" "$APP_PASS" > /root/raptor-credentials.txt
    chmod 0600 /root/raptor-credentials.txt
}

# 06. Identite RAPTOR-OS, pf actif et 6 demons
apply_rebranding_start() {
    echo "[06/06] Application de l'identite RAPTOR-OS et demarrage des services..."
    [ -f "$REPO_ROOT/system/etc/issue.net" ] && cp "$REPO_ROOT/system/etc/issue.net" /etc/issue.net
    [ -f "$REPO_ROOT/system/etc/motd" ] && cp "$REPO_ROOT/system/etc/motd" /etc/motd

    if ! grep -q "RAPTOR-OS/%m" /etc/gettytab; then
        cp /etc/gettytab /etc/gettytab.bak
        sed 's|%s/%m|RAPTOR-OS/%m|g' /etc/gettytab.bak > /etc/gettytab
    fi

    if ! grep -q 'sed "s/OpenBSD/RAPTOR-OS/g' /etc/rc; then
        cp /etc/rc /etc/rc.bak
        sed 's#sysctl -n kern.version | sed 1q >$T#sysctl -n kern.version | sed "s/OpenBSD/RAPTOR-OS/g;1q" >$T#' /etc/rc.bak > /etc/rc.new
        [ -s /etc/rc.new ] && mv /etc/rc.new /etc/rc && chmod 0644 /etc/rc
    fi

    if [ -f /etc/pf.conf ]; then
        rcctl enable pf
        pfctl -e 2>/dev/null || true
        pfctl -f /etc/pf.conf
    fi

    rcctl enable raptor mysqld raptor_sql_sentry slowcgi php85_fpm httpd
    rcctl restart raptor mysqld raptor_sql_sentry slowcgi php85_fpm httpd
    echo "Deploiement RAPTOR-OS termine avec succes (identifiants dans /root/raptor-credentials.txt)."
}

check_environment
install_dependencies
build_raptor_core
deploy_system_configs
harden_mariadb
apply_rebranding_start
