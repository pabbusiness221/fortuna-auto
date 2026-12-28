import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { frenchSpaces } from "@/utils/typography";

/**
 * Section de page (FA-015, FA-280) : rythme vertical, conteneur et fond de la charte.
 * - `light` : blanc (défaut) ; `muted` : gris acier ; `dark` : noir du logo.
 * Sur grand écran, l'introduction se place à droite du titre, alignée sur sa dernière ligne.
 * `split` : titre et introduction à gauche, contenu à droite (listes, questions, formulaires).
 */
interface SectionProps {
  tone?: "light" | "muted" | "dark";
  title?: string;
  intro?: string;
  split?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
}

const tones = {
  light: "bg-background text-foreground",
  muted: "bg-brand-gray-light text-foreground",
  dark: "dark bg-brand-black text-white",
} as const;

export function Section({
  tone = "light",
  title,
  intro,
  split = false,
  id,
  className,
  children,
}: SectionProps) {
  const header = (title ?? intro) && (
    <header
      className={cn(
        "mb-10 grid gap-x-12 gap-y-4",
        split
          ? "content-start lg:sticky lg:top-28 lg:mb-0 lg:self-start"
          : "md:mb-14 lg:grid-cols-[7fr_5fr] lg:items-end",
      )}
    >
      {title && (
        <h2 className="font-display max-w-[20ch] text-[1.75rem] leading-[1.08] font-semibold text-balance sm:text-4xl lg:text-[2.75rem]">
          {frenchSpaces(title)}
        </h2>
      )}
      {intro && (
        <p
          className={cn(
            "max-w-prose text-base sm:text-lg",
            tone === "dark" ? "text-white/75" : "text-muted-foreground",
          )}
        >
          {intro}
        </p>
      )}
    </header>
  );

  return (
    <section id={id} className={cn("section-y scroll-mt-16", tones[tone], className)}>
      <div className={cn("container-page", split && "lg:grid lg:grid-cols-[5fr_7fr] lg:gap-x-16")}>
        {header}
        {split ? <div className="min-w-0">{children}</div> : children}
      </div>
    </section>
  );
}
