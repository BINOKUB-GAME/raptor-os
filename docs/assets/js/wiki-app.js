/* ============================================================================
  NOM DU SCRIPT : docs/assets/js/wiki-app.js
  NUMÉRO DE RÉVISION : Révision 1.0
  BLOC DESCRIPTIF DES INTÉGRATIONS :
  - Moteur interactif autonome du Wiki CENTURION / RAPTOR-OS 2.0 :
    1. Recherche instantanée insensible à la casse et aux accents sur le guide
       pratique OBNL et les 12 fiches du glossaire encyclopédique.
    2. Filtrage rapide par domaine technique (Guide OBNL, Noyau, Confinement,
       Réseau & pf, Sentinelle & Réflexe).
    3. Suivi automatique de la section active dans le sommaire latéral gauche
       (scroll-spy) et pliage/dépliage du sommaire.
    4. Navigation bidirectionnelle mémorisant l'étape d'origine du guide lors
       d'un clic vers le glossaire pour offrir un retour en un clic.

  INDEX DES FONCTIONS NUMÉROTÉES :
  1. normaliserTexte(texte)
  2. filtrerContenuWiki(requete, categorieActive)
  3. gererNavigationBidirectionnelle()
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
                bloc.style.display = "";
                if (!bloc.classList.contains("wk-lead")) {
                    visibles++;
                }
            } else {
                bloc.style.display = "none";
            }
        });

        /* Masquer l'en-tête d'une grande partie si toutes ses sous-sections sont masquées */
        parties.forEach(function (partie) {
            var enfantsVisibles = partie.querySelectorAll(
                ".wk-searchable:not([style*='display: none'])"
            );
            partie.style.display = enfantsVisibles.length > 0 ? "" : "none";
        });

        if (statut) {
            if (terme === "" && categorieActive === "all") {
                statut.textContent = "";
            } else {
                statut.textContent =
                    visibles + (visibles > 1 ? " sections affichées" : " section affichée");
            }
        }
    }

    /* ------------------------------------------------------------------------
       3. gererNavigationBidirectionnelle()
       Mémorise la section d'origine lorsqu'on clique sur un lien croisé
       (.wk-xref) et affiche une barre de retour rapide.
    ------------------------------------------------------------------------ */
    function gererNavigationBidirectionnelle() {
        var liensCroises = Array.prototype.slice.call(
            document.querySelectorAll("a.wk-xref")
        );
        var barreRetour = document.getElementById("wk-return-bar");
        var labelRetour = document.getElementById("wk-return-label");
        var btnRetour = document.getElementById("wk-return-btn");
        var origineId = null;

        if (!barreRetour || !btnRetour) {
            return;
        }

        liensCroises.forEach(function (lien) {
            lien.addEventListener("click", function () {
                var sectionParente = lien.closest("article, section");
                var cibleHref = lien.getAttribute("href");

                if (sectionParente && sectionParente.id) {
                    origineId = sectionParente.id;
                    var titreOrigine = sectionParente.querySelector("h3, h2");
                    if (labelRetour && titreOrigine) {
                        labelRetour.textContent = "Depuis : " + titreOrigine.textContent.trim();
                    }
                    barreRetour.hidden = false;
                }

                /* Surligner brièvement la fiche cible */
                if (cibleHref && cibleHref.charAt(0) === "#") {
                    var cibleEl = document.getElementById(cibleHref.slice(1));
                    if (cibleEl) {
                        cibleEl.classList.add("is-highlighted");
                        window.setTimeout(function () {
                            cibleEl.classList.remove("is-highlighted");
                        }, 2400);
                    }
                }
            });
        });

        btnRetour.addEventListener("click", function () {
            if (origineId) {
                var elOrigine = document.getElementById(origineId);
                if (elOrigine) {
                    elOrigine.scrollIntoView({ behavior: "smooth", block: "start" });
                }
            }
            barreRetour.hidden = true;
            origineId = null;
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
            btnToggle.addEventListener("click", function () {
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
       Point d'entrée principal : branche la recherche, les filtres et le TOC.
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

        gererNavigationBidirectionnelle();
        initialiserSommaireEspion();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialiserWiki);
    } else {
        initialiserWiki();
    }
})();
