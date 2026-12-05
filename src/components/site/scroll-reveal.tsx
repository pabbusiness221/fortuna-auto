"use client";

import { useEffect } from "react";

const SELECTOR = "[data-reveal]:not([data-revealed])";

/**
 * Apparition au défilement des éléments marqués `data-reveal`.
 *
 * - Sans JavaScript, ou si l'utilisateur réduit les animations, rien n'est jamais masqué :
 *   la classe `reveal-ready` qui active l'effet n'est posée qu'ici.
 * - Ce qui est déjà à l'écran au chargement s'affiche sans animation.
 * - Le contenu arrivé plus tard (streaming, navigation) est pris en charge par un
 *   MutationObserver : aucun élément ne peut rester invisible.
 * - `data-revealed` peut être posé avant l'hydratation d'un contenu en streaming : chaque
 *   élément `data-reveal` porte donc `suppressHydrationWarning`.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const reveal = (el: Element) => el.setAttribute("data-revealed", "");
    const intersection = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal(entry.target);
            intersection.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    const track = (root: ParentNode) => {
      for (const el of root.querySelectorAll(SELECTOR)) intersection.observe(el);
    };

    // Déjà visible au premier affichage : pas d'animation, pas de clignotement.
    for (const el of document.querySelectorAll(SELECTOR)) {
      if (el.getBoundingClientRect().top < window.innerHeight) reveal(el);
    }
    document.documentElement.classList.add("reveal-ready");
    track(document);

    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element) {
            if (node.matches(SELECTOR)) intersection.observe(node);
            track(node);
          }
        }
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      intersection.disconnect();
      document.documentElement.classList.remove("reveal-ready");
    };
  }, []);

  return null;
}
