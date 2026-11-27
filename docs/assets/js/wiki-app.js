/* ============================================================================
  NOM DU SCRIPT : docs/assets/js/wiki-app.js
  NUMÉRO DE RÉVISION : Révision 1.2
  BLOC DESCRIPTIF DES INTÉGRATIONS :
  - Moteur interactif partagé entre les 3 pages du Wiki (wiki.html,
    wiki-pf.html et wiki-glossaire.html).
  - Recherche instantanée sans accent et filtrage par domaine (lorsque présents).
  - Suivi de lecture dans le sommaire latéral (scroll-spy) et pliage du TOC.
  - Boutons de copie rapide pour les exemples /etc/pf.conf et commandes shell.

  INDEX DES FONCTIONS NUMÉROTÉES :
  1. normaliserTexte(texte)
  2. filtrerContenuWiki(requete, categorieActive)
  3. initialiserBoutonsCopie()
  4. initialiserSommaireEspion()
  5. initialiserWiki()
============================================================================ */

(function () {
    "use strict";

    /* ------------------------------------------------------------------------
       1. normaliserTexte(texte)
       Supprime les accents et met en minuscules pour une recherche tolérante.
    ------------------------------------------------------------------------ */
    function normaliserTexte(texte) {
        if (!texte) {
            return "";
        }
        return texte
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    /* ------------------------------------------------------------------------
       2. filtrerContenuWiki(requete, categorieActive)
       Filtre les articles et fiches selon le texte saisi et la pilule active.
    ------------------------------------------------------------------------ */
    function filtrerContenuWiki(requete, categorieActive) {
        var blocs = Array.prototype.slice.call(
            document.querySelectorAll(".wk-searchable")
        );
        var parties = Array.prototype.slice.call(
            document.querySelectorAll(".wk-part")
        );
        var statut = document.getElementById("wk-search-status");
        var terme = normaliserTexte(requete.trim());
        var visibles = 0;

        blocs.forEach(function (bloc) {
            var cat = bloc.getAttribute("data-category") || "all";
            var okCategorie =
                categorieActive === "all" ||
                cat === "all" ||
                cat === categorieActive;

            var contenu = normaliserTexte(bloc.textContent);
            var okTexte = terme === "" || contenu.indexOf(terme) !== -1;

            if (okCategorie && okTexte) {
                bloc.hidden = false;
                bloc.style.display = "";
                if (!bloc.classList.contains("wk-lead")) {
                    visibles++;
                }
            } else {
                bloc.hidden = true;
                bloc.style.display = "none";
            }
        });

        parties.forEach(function (partie) {
            var enfants = Array.prototype.slice.call(
                partie.querySelectorAll(".wk-searchable")
            );
            var auMoinsUnVisible = enfants.some(function (enfant) {
                return !enfant.hidden;
            });
            partie.hidden = !auMoinsUnVisible;
            partie.style.display = auMoinsUnVisible ? "" : "none";
        });

        if (statut) {
            if (terme === "" && categorieActive === "all") {
                statut.textContent = "";
            } else if (visibles === 0) {
                statut.textContent = "Aucun résultat trouvé";
            } else {
                statut.textContent =
                    visibles + (visibles > 1 ? " fiches affichées" : " fiche affichée");
            }
        }
    }

    /* ------------------------------------------------------------------------
       3. initialiserBoutonsCopie()
       Branche la copie dans le presse-papiers sur les boutons .wk-copy-btn.
    ------------------------------------------------------------------------ */
    function initialiserBoutonsCopie() {
        var boutons = Array.prototype.slice.call(
            document.querySelectorAll(".wk-copy-btn")
        );

        boutons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                var entete = btn.closest(".wk-code-header");
                var pre = entete ? entete.nextElementSibling : null;
                var codeEl = pre ? pre.querySelector("code") : null;
                if (!codeEl) {
                    return;
                }

                var texte = codeEl.textContent;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(texte).then(function () {
                        btn.textContent = "Copié ✓";
                        window.setTimeout(function () {
                            btn.textContent = "Copier";
                        }, 1800);
                    });
                } else {
                    var zone = document.createElement("textarea");
                    zone.value = texte;
                    document.body.appendChild(zone);
                    zone.select();
                    document.execCommand("copy");
                    document.body.removeChild(zone);
                    btn.textContent = "Copié ✓";
                    window.setTimeout(function () {
                        btn.textContent = "Copier";
                    }, 1800);
                }
            });
        });
    }

    /* ------------------------------------------------------------------------
       4. initialiserSommaireEspion()
       Gère le pliage du sommaire et surligne la section en cours de lecture.
    ------------------------------------------------------------------------ */
    function initialiserSommaireEspion() {
        var btnToggle = document.getElementById("wk-toc-toggle");
        var navToc = document.getElementById("wk-toc-nav");

        if (btnToggle && navToc) {
            btnToggle.addEventListener("click", function (e) {
                e.preventDefault();
                var ferme = navToc.classList.toggle("is-collapsed");
                btnToggle.textContent = ferme ? "afficher" : "masquer";
                btnToggle.setAttribute("aria-expanded", String(!ferme));
            });
        }

        var liensSommaire = Array.prototype.slice.call(
            document.querySelectorAll("#wk-toc-nav a[href^='#']")
        );
        var sections = liensSommaire
            .map(function (lien) {
                return document.getElementById(lien.getAttribute("href").slice(1));
            })
            .filter(Boolean);

        if ("IntersectionObserver" in window && sections.length > 0) {
            var observer = new IntersectionObserver(
                function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            var idActif = "#" + entry.target.id;
                            liensSommaire.forEach(function (a) {
                                a.classList.toggle(
                                    "is-current",
                                    a.getAttribute("href") === idActif
                                );
                            });
                        }
                    });
                },
                { rootMargin: "-20% 0px -65% 0px", threshold: 0.05 }
            );

            sections.forEach(function (sec) {
                observer.observe(sec);
            });
        }
    }

    /* ------------------------------------------------------------------------
       5. initialiserWiki()
       Point d'entrée principal : branche recherche, filtres, copie et TOC.
    ------------------------------------------------------------------------ */
    function initialiserWiki() {
        var inputRecherche = document.getElementById("wk-search-input");
        var btnEffacer = document.getElementById("wk-search-clear");
        var pilules = Array.prototype.slice.call(
            document.querySelectorAll(".wk-pill")
        );
        var categorieActive = "all";

        if (inputRecherche) {
            inputRecherche.addEventListener("input", function () {
                var val = inputRecherche.value;
                if (btnEffacer) {
                    btnEffacer.hidden = val.length === 0;
                }
                filtrerContenuWiki(val, categorieActive);
            });
        }

        if (btnEffacer && inputRecherche) {
            btnEffacer.addEventListener("click", function () {
                inputRecherche.value = "";
                btnEffacer.hidden = true;
                filtrerContenuWiki("", categorieActive);
                inputRecherche.focus();
            });
        }

        pilules.forEach(function (pilule) {
            pilule.addEventListener("click", function () {
                pilules.forEach(function (p) {
                    p.classList.remove("is-active");
                });
                pilule.classList.add("is-active");
                categorieActive = pilule.getAttribute("data-filter") || "all";
                filtrerContenuWiki(
                    inputRecherche ? inputRecherche.value : "",
                    categorieActive
                );
            });
        });

        initialiserBoutonsCopie();
        initialiserSommaireEspion();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialiserWiki);
    } else {
        initialiserWiki();
    }
})();
