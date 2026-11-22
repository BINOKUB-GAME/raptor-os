/* ============================================================================
  NOM DU SCRIPT : veille-pager.js
  NUMÉRO DE RÉVISION : Révision 1.0
  BLOC DESCRIPTIF DES INTÉGRATIONS :
  - Pagination automatique par blocs de 10 bulletins sur la page 'veille.html'
    dès que le nombre total d'articles dépasse 10.
  - Extraction dynamique des années et numéros de semaine directement depuis
    les balises '.vl-badge-week' existantes (aucune mise à jour manuelle des
    listes déroulantes requise lors de l'ajout d'une veille hebdomadaire).
  - Double liste déroulante (Année + Semaine) couplée à une navigation par
    blocs de 10 en haut et en bas de la grille '#veille-list'.

  INDEX DES FONCTIONS :
  1. extraireMetadonneesCarte(carte)
  2. peuplerListeSemaines(selectSemaine, catalogue, anneeActive)
  3. construireInterfaceControles(zoneHaut, zoneBas, catalogue, etat)
  4. actualiserAffichage(catalogue, etat, elementsUI, defilerHaut)
  5. initialiserPaginationVeille()
============================================================================ */

(function () {
    "use strict";

    var BULLETINS_PAR_PAGE = 10;

    /* ------------------------------------------------------------------------
       1. extraireMetadonneesCarte(carte)
       Analyse le badge de semaine d'un article pour extraire l'année (ex. 2026)
       et l'intitulé de semaine (ex. Semaine 47) sans attribut HTML additionnel.
    ------------------------------------------------------------------------ */
    function extraireMetadonneesCarte(carte) {
        var badgeSemaine = carte.querySelector(".vl-badge-week");
        var texte = badgeSemaine ? badgeSemaine.textContent.trim() : "";

        var matchAnnee = texte.match(/\b(20\d{2})\b/);
        var annee = matchAnnee ? matchAnnee[1] : "Autres";

        var matchSemaine = texte.match(/Semaine\s+(\d{1,2})/i);
        var semaineCle = matchSemaine
            ? "S" + matchSemaine[1].padStart(2, "0")
            : "AUTRE";
        var semaineLabel = matchSemaine
            ? "Semaine " + matchSemaine[1].padStart(2, "0")
            : texte || "Bulletin spécial";

        return {
            element: carte,
            annee: annee,
            semaineCle: semaineCle,
            semaineLabel: semaineLabel
        };
    }

    /* ------------------------------------------------------------------------
       2. peuplerListeSemaines(selectSemaine, catalogue, anneeActive)
       Met à jour la 2e liste déroulante selon l'année choisie dans la 1re.
    ------------------------------------------------------------------------ */
    function peuplerListeSemaines(selectSemaine, catalogue, anneeActive) {
        selectSemaine.innerHTML = "";

        var optionToutes = document.createElement("option");
        optionToutes.value = "ALL";
        optionToutes.textContent = "Toutes les semaines (blocs de 10)";
        selectSemaine.appendChild(optionToutes);

        var vues = {};
        catalogue.forEach(function (item) {
            if (anneeActive !== "ALL" && item.annee !== anneeActive) {
                return;
            }
            var cleUnique = item.annee + "-" + item.semaineCle;
            if (!vues[cleUnique]) {
                vues[cleUnique] = true;
                var opt = document.createElement("option");
                opt.value = cleUnique;
                opt.textContent =
                    anneeActive === "ALL"
                        ? item.semaineLabel + " (" + item.annee + ")"
                        : item.semaineLabel;
                selectSemaine.appendChild(opt);
            }
        });
    }

    /* ------------------------------------------------------------------------
       3. construireInterfaceControles(zoneHaut, zoneBas, catalogue, etat)
       Génère les deux listes déroulantes (Année / Semaine) et les boutons de
       navigation par blocs de 10 en haut et en bas de la liste.
    ------------------------------------------------------------------------ */
    function construireInterfaceControles(zoneHaut, zoneBas, catalogue, etat) {
        var anneesUniques = [];
        catalogue.forEach(function (item) {
            if (anneesUniques.indexOf(item.annee) === -1) {
                anneesUniques.push(item.annee);
            }
        });

        /* Barre supérieure : Liste 1 (Années) + Liste 2 (Semaines) + Compteur */
        var barreFiltres = document.createElement("div");
        barreFiltres.className = "vl-filter-group";

        var labelAnnee = document.createElement("label");
        labelAnnee.setAttribute("for", "vl-select-year");
        labelAnnee.textContent = "Année :";

        var selectAnnee = document.createElement("select");
        selectAnnee.id = "vl-select-year";
        selectAnnee.className = "vl-select";

        var optToutesAnnees = document.createElement("option");
        optToutesAnnees.value = "ALL";
        optToutesAnnees.textContent = "Toutes les années (" + catalogue.length + ")";
        selectAnnee.appendChild(optToutesAnnees);

        anneesUniques.forEach(function (annee) {
            var opt = document.createElement("option");
            opt.value = annee;
            opt.textContent = annee;
            selectAnnee.appendChild(opt);
        });

        var labelSemaine = document.createElement("label");
        labelSemaine.setAttribute("for", "vl-select-week");
        labelSemaine.textContent = "Semaine :";

        var selectSemaine = document.createElement("select");
        selectSemaine.id = "vl-select-week";
        selectSemaine.className = "vl-select";
        peuplerListeSemaines(selectSemaine, catalogue, "ALL");

        barreFiltres.appendChild(labelAnnee);
        barreFiltres.appendChild(selectAnnee);
        barreFiltres.appendChild(labelSemaine);
        barreFiltres.appendChild(selectSemaine);

        /* Contrôles de pagination haut */
        var navHaut = document.createElement("div");
        navHaut.className = "vl-pager-group";

        var infoCompteur = document.createElement("span");
        infoCompteur.className = "vl-pager-info";

        var btnPrecHaut = document.createElement("button");
        btnPrecHaut.type = "button";
        btnPrecHaut.className = "vl-page-btn";
        btnPrecHaut.textContent = "← 10 plus récentes";

        var btnSuivHaut = document.createElement("button");
        btnSuivHaut.type = "button";
        btnSuivHaut.className = "vl-page-btn";
        btnSuivHaut.textContent = "10 suivantes →";

        navHaut.appendChild(infoCompteur);
        navHaut.appendChild(btnPrecHaut);
        navHaut.appendChild(btnSuivHaut);

        zoneHaut.appendChild(barreFiltres);
        zoneHaut.appendChild(navHaut);
        zoneHaut.hidden = false;

        /* Contrôles de pagination bas (pour lire confortablement en fin de bloc) */
        var infoBas = document.createElement("span");
        infoBas.className = "vl-pager-info";

        var btnPrecBas = document.createElement("button");
        btnPrecBas.type = "button";
        btnPrecBas.className = "vl-page-btn";
        btnPrecBas.textContent = "← 10 plus récentes";

        var btnSuivBas = document.createElement("button");
        btnSuivBas.type = "button";
        btnSuivBas.className = "vl-page-btn";
        btnSuivBas.textContent = "10 suivantes →";

        zoneBas.appendChild(btnPrecBas);
        zoneBas.appendChild(infoBas);
        zoneBas.appendChild(btnSuivBas);
        zoneBas.hidden = false;

        var elementsUI = {
            zoneHaut: zoneHaut,
            zoneBas: zoneBas,
            selectAnnee: selectAnnee,
            selectSemaine: selectSemaine,
            infoCompteur: infoCompteur,
            infoBas: infoBas,
            btnPrecHaut: btnPrecHaut,
            btnSuivHaut: btnSuivHaut,
            btnPrecBas: btnPrecBas,
            btnSuivBas: btnSuivBas
        };

        /* Événements des listes déroulantes et boutons */
        selectAnnee.addEventListener("change", function () {
            etat.annee = selectAnnee.value;
            etat.semaine = "ALL";
            etat.page = 1;
            peuplerListeSemaines(selectSemaine, catalogue, etat.annee);
            actualiserAffichage(catalogue, etat, elementsUI, false);
        });

        selectSemaine.addEventListener("change", function () {
            etat.semaine = selectSemaine.value;
            etat.page = 1;
            actualiserAffichage(catalogue, etat, elementsUI, false);
        });

        function allerPage(delta, depuisLeBas) {
            etat.page += delta;
            actualiserAffichage(catalogue, etat, elementsUI, depuisLeBas);
        }

        btnPrecHaut.addEventListener("click", function () { allerPage(-1, false); });
        btnSuivHaut.addEventListener("click", function () { allerPage(1, false); });
        btnPrecBas.addEventListener("click", function () { allerPage(-1, true); });
        btnSuivBas.addEventListener("click", function () { allerPage(1, true); });

        return elementsUI;
    }

    /* ------------------------------------------------------------------------
       4. actualiserAffichage(catalogue, etat, elementsUI, defilerHaut)
       Filtre les articles selon l'année/semaine choisie, découpe le bloc actif
       de 10 bulletins et met à jour l'état des boutons de navigation.
    ------------------------------------------------------------------------ */
    function actualiserAffichage(catalogue, etat, elementsUI, defilerHaut) {
        var filtres = catalogue.filter(function (item) {
            var okAnnee = etat.annee === "ALL" || item.annee === etat.annee;
            var cleItem = item.annee + "-" + item.semaineCle;
            var okSemaine = etat.semaine === "ALL" || cleItem === etat.semaine;
            return okAnnee && okSemaine;
        });

        var total = filtres.length;
        var totalPages = Math.max(1, Math.ceil(total / BULLETINS_PAR_PAGE));
        if (etat.page < 1) { etat.page = 1; }
        if (etat.page > totalPages) { etat.page = totalPages; }

        var debut = (etat.page - 1) * BULLETINS_PAR_PAGE;
        var fin = Math.min(debut + BULLETINS_PAR_PAGE, total);

        /* Masquer toutes les cartes puis afficher uniquement le bloc actif de 10 */
        catalogue.forEach(function (item) {
            item.element.style.display = "none";
        });

        for (var i = debut; i < fin; i++) {
            filtres[i].element.style.display = "";
        }

        var texteStatut =
            total === 0
                ? "Aucun bulletin pour cette sélection"
                : "Affichage " + (debut + 1) + "–" + fin + " sur " + total +
                  " (Bloc " + etat.page + "/" + totalPages + ")";

        elementsUI.infoCompteur.textContent = texteStatut;
        elementsUI.infoBas.textContent = texteStatut;

        var desactiverPrec = etat.page <= 1;
        var desactiverSuiv = etat.page >= totalPages;

        elementsUI.btnPrecHaut.disabled = desactiverPrec;
        elementsUI.btnPrecBas.disabled = desactiverPrec;
        elementsUI.btnSuivHaut.disabled = desactiverSuiv;
        elementsUI.btnSuivBas.disabled = desactiverSuiv;

        elementsUI.zoneBas.hidden = totalPages <= 1;

        if (defilerHaut && elementsUI.zoneHaut) {
            elementsUI.zoneHaut.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    /* ------------------------------------------------------------------------
       5. initialiserPaginationVeille()
       Point d'entrée : n'active la barre de contrôle que si > 10 bulletins.
    ------------------------------------------------------------------------ */
    function initialiserPaginationVeille() {
        var liste = document.getElementById("veille-list");
        var zoneHaut = document.getElementById("veille-controls");
        var zoneBas = document.getElementById("veille-pagination-bottom");

        if (!liste || !zoneHaut || !zoneBas) {
            return;
        }

        var cartes = Array.prototype.slice.call(
            liste.querySelectorAll("article.vl-article-card")
        );

        /* Sous le seuil de 10 bulletins, la page reste 100 % brute sans barre */
        if (cartes.length <= BULLETINS_PAR_PAGE) {
            return;
        }

        var catalogue = cartes.map(extraireMetadonneesCarte);
        var etat = {
            annee: "ALL",
            semaine: "ALL",
            page: 1
        };

        var elementsUI = construireInterfaceControles(
            zoneHaut,
            zoneBas,
            catalogue,
            etat
        );
        actualiserAffichage(catalogue, etat, elementsUI, false);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialiserPaginationVeille);
    } else {
        initialiserPaginationVeille();
    }
})();
