"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

interface QuickSearchPanelProps {
  /** Identifiant du titre, référencé par le formulaire (`aria-labelledby`). */
  titleId: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}

/**
 * Contenu de la recherche rapide de l'accueil. Sur mobile et tablette, les critères sont repliés
 * derrière le titre pour laisser la place au message principal ; sur grand écran (lg), ils sont
 * toujours visibles et le titre n'est plus un bouton.
 */
export function QuickSearchPanel({ titleId, title, subtitle, children }: QuickSearchPanelProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <>
      <h2 id={titleId} className="font-display-wide text-xl font-black tracking-tight sm:text-2xl">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((value) => !value)}
          className="focus-visible:ring-ring/50 flex w-full items-center justify-between gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] lg:hidden"
        >
          {title}
          <ChevronDown
            aria-hidden
            className={cn(
              "text-brand-gold size-6 shrink-0 transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
        <span className="hidden lg:inline">{title}</span>
      </h2>
      <p className="mt-1 text-sm text-white/65">{subtitle}</p>
      <div id={contentId} className={cn(open ? "block" : "hidden", "lg:block")}>
        {children}
      </div>
    </>
  );
}
