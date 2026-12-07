"use client";

import { useEffect, useRef } from "react";

/**
 * Amène un message à l'écran et y place le focus dès qu'il apparaît (`message` non vide) et
 * que l'envoi est terminé (`ready`) : sur un long formulaire, la réponse du serveur ne doit pas
 * s'afficher hors de la vue, sinon le visiteur croit que rien ne se passe.
 */
export function useReveal<T extends HTMLElement>(message: unknown, ready: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!message || !ready) return;
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    ref.current?.focus({ preventScroll: true });
  }, [message, ready]);
  return ref;
}
