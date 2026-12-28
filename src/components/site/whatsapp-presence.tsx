"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/*
 * Le bouton WhatsApp flottant s'efface quand un autre bouton WhatsApp est à l'écran (FA-280) : sur
 * téléphone, il recouvrait la recherche de l'accueil et le nom du véhicule pour proposer la même
 * action. Chaque groupe de boutons de contact signale sa présence avec <WhatsAppPresence />.
 */
const visible = new Set<Element>();
const listeners = new Set<() => void>();

function update(element: Element, isVisible: boolean) {
  const before = visible.size;
  if (isVisible) visible.add(element);
  else visible.delete(element);
  if (visible.size !== before) for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Vrai quand au moins un bouton WhatsApp de la page est visible. */
export function useWhatsAppOnScreen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => visible.size > 0,
    () => false,
  );
}

/** Repère sans affichage, à placer dans le bloc qui contient le bouton WhatsApp. */
export function WhatsAppPresence() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const block = ref.current?.parentElement;
    if (!block) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) update(block, entry.isIntersecting);
    });
    observer.observe(block);
    return () => {
      observer.disconnect();
      update(block, false);
    };
  }, []);
  return <span ref={ref} hidden />;
}
