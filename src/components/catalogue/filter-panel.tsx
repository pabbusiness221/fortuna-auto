"use client";

import { SlidersHorizontal } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * Volet des filtres : replié sur mobile pour laisser la place aux véhicules, ouvert sur grand
 * écran. `<details>` natif : il fonctionne aussi sans JavaScript.
 */
export function FilterPanel({
  activeCount,
  children,
}: {
  activeCount: number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (window.matchMedia("(min-width: 64rem)").matches) ref.current?.setAttribute("open", "");
  }, []);

  return (
    <details
      ref={ref}
      className="group rounded-xl border border-black/10 bg-white shadow-xs lg:sticky lg:top-24"
    >
      <summary className="text-brand-black flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="size-4" aria-hidden />
          Filtrer et trier
          {activeCount > 0 && (
            <span className="bg-brand-black rounded-full px-2 py-0.5 text-xs text-white">
              {activeCount}
            </span>
          )}
        </span>
        <span aria-hidden className="text-brand-gray-dark/60 text-sm group-open:hidden">
          Afficher
        </span>
        <span aria-hidden className="text-brand-gray-dark/60 hidden text-sm group-open:inline">
          Masquer
        </span>
      </summary>
      <div className="border-t border-black/5 px-5 py-5">{children}</div>
    </details>
  );
}
