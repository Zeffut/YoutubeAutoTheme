/**
 * YouTube Auto Theme
 * ------------------
 * Synchronise le thème de YouTube avec celui du système d'exploitation.
 *
 * Le thème sombre de YouTube est piloté par l'attribut `dark` sur <html> :
 * sa présence bascule toutes les variables CSS de l'interface. Il suffit donc
 * de poser ou retirer cet attribut selon le thème du système.
 *
 * YouTube réapplique cependant SON propre thème à certains moments (démarrage,
 * navigation, ouverture du menu « Apparence »). Un MutationObserver surveille
 * l'attribut et rétablit aussitôt le thème voulu.
 */
(() => {
  "use strict";

  const LOG = "[YouTube Auto Theme]";
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

  /** Aligne l'attribut `dark` de <html> sur le thème du système. */
  const enforce = () => {
    const html = document.documentElement;
    const wantDark = mediaQuery.matches;
    const isDark = html.hasAttribute("dark");

    if (wantDark && !isDark) {
      html.setAttribute("dark", "true");
    } else if (!wantDark && isDark) {
      html.removeAttribute("dark");
    }
  };

  console.log(
    `${LOG} actif — thème système : ${mediaQuery.matches ? "sombre" : "clair"}`
  );

  // Application immédiate, dès le début du chargement de la page.
  enforce();

  // Surveille l'attribut `dark` : si YouTube (ou autre chose) le modifie à
  // l'encontre du thème système, on le rétablit. enforce() ne touche à rien
  // quand l'état est déjà correct, donc aucune boucle de modifications.
  new MutationObserver(enforce).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["dark"],
  });

  // Réagit en temps réel aux changements de thème du système.
  mediaQuery.addEventListener("change", () => {
    console.log(
      `${LOG} thème système -> ${mediaQuery.matches ? "sombre" : "clair"}`
    );
    enforce();
  });
})();
