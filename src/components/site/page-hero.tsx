import type { ReactNode } from "react";

import { frenchSpaces } from "@/utils/typography";

/**
 * Titre des pages intérieures du site public (FA-280) : fond blanc, grand titre dans la lettre
 * large du logo ; l'introduction et les actions se placent à droite sur grand écran.
 */
export function PageHero({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children?: ReactNode;
}) {
  return (
    <div className="bg-background text-foreground">
      <div className="container-page grid gap-x-12 gap-y-6 pt-10 pb-10 md:pt-16 md:pb-14 lg:grid-cols-[7fr_5fr] lg:items-end">
        <h1 className="font-display text-[2rem] leading-[1.04] font-semibold text-balance break-words sm:text-5xl xl:text-6xl">
          {frenchSpaces(title)}
        </h1>
        {(intro ?? children) && (
          <div>
            {intro && (
              <p className="text-muted-foreground text-base sm:text-lg">{frenchSpaces(intro)}</p>
            )}
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
