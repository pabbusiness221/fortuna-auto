import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Section de page (FA-015) : rythme vertical, conteneur et fond de la charte.
 * - `light` : blanc (défaut) ; `muted` : gris clair #F4F4F2 ; `dark` : noir profond.
 * - `index` : numéro éditorial (« 01 ») suivi d'un filet doré devant le surtitre.
 */
interface SectionProps {
  tone?: "light" | "muted" | "dark";
  eyebrow?: string;
  index?: string;
  title?: string;
  intro?: string;
  id?: string;
  className?: string;
  children: ReactNode;
}

const tones = {
  light: "bg-white text-brand-gray-dark",
  muted: "bg-brand-gray-light text-brand-gray-dark",
  dark: "dark bg-brand-black text-white",
} as const;

export function Section({
  tone = "light",
  eyebrow,
  index,
  title,
  intro,
  id,
  className,
  children,
}: SectionProps) {
  return (
    <section id={id} className={cn("section-y", tones[tone], className)}>
      <div className="container-page">
        {(eyebrow ?? title ?? intro) && (
          <header data-reveal className="mb-10 max-w-2xl md:mb-14">
            {eyebrow && (
              <p
                className={cn(
                  "flex items-center gap-3 text-xs font-bold tracking-[0.3em] uppercase",
                  tone === "dark" ? "text-brand-gold" : "text-brand-gold-deep",
                )}
              >
                {index && (
                  <>
                    <span className="font-display tabular-nums">{index}</span>
                    <span aria-hidden className="h-px w-10 bg-current opacity-60" />
                  </>
                )}
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="font-display-wide mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl md:text-4xl">
                {title}
              </h2>
            )}
            {intro && (
              <p
                className={cn(
                  "mt-4 text-base sm:text-lg",
                  tone === "dark" ? "text-white/75" : "text-brand-gray-dark/80",
                )}
              >
                {intro}
              </p>
            )}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}
