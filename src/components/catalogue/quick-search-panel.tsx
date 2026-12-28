"use client";

import { ChevronDown, Search } from "lucide-react";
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
 * derrière un grand champ à toucher (FA-280 : toute sa surface ouvre la recherche), pour laisser la place au message principal ; sur grand écran (lg), ils sont
 * toujours visibles et le titre n'est plus un bouton.
 */
export function QuickSearchPanel({ titleId, title, subtitle, children }: QuickSearchPanelProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <>
      <div className="border-brand-black has-focus-visible:ring-ring/50 has-focus-visible:ring-[3px] max-lg:relative max-lg:grid max-lg:grid-cols-[auto_1fr_auto] max-lg:items-center max-lg:gap-x-3 max-lg:rounded-full max-lg:border-2 max-lg:py-2.5 max-lg:pr-2.5 max-lg:pl-4">
        <Search aria-hidden className="text-brand-gold-deep size-6 lg:hidden" />
        <div className="min-w-0">
          <h2
            id={titleId}
            className="font-display text-[clamp(0.875rem,4.3vw,1.125rem)] leading-tight font-semibold lg:text-xl"
          >
            <button
              type="button"
              aria-expanded={open}
              aria-controls={contentId}
              onClick={() => setOpen((value) => !value)}
              className="text-left outline-none after:absolute after:inset-0 after:rounded-full lg:hidden"
            >
              {title}
            </button>
            <span className="hidden lg:inline">{title}</span>
          </h2>
          <p className="text-muted-foreground text-sm lg:mt-1">{subtitle}</p>
        </div>
        <span
          aria-hidden
          className="bg-brand-black text-brand-gold flex size-10 items-center justify-center rounded-full lg:hidden"
        >
          <ChevronDown className={cn("size-5 transition-transform", open && "rotate-180")} />
        </span>
      </div>
      <div id={contentId} className={cn(open ? "block" : "hidden", "lg:block")}>
        {children}
      </div>
    </>
  );
}
