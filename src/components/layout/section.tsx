import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Section de page (FA-015) : rythme vertical, conteneur et fond de la charte.
 * - `light` : blanc (défaut) ; `muted` : gris clair chaud ; `dark` : noir profond.
 */
interface SectionProps {
  tone?: "light" | "muted" | "dark";
  eyebrow?: string;
  title?: string;
  intro?: string;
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
  eyebrow,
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
          <header data-reveal suppressHydrationWarning className="mb-10 max-w-2xl md:mb-14">
            {eyebrow && (
              <p
                className={cn(
                  "text-sm font-semibold tracking-[0.2em] uppercase",
                  tone === "dark" ? "text-brand-gold" : "text-brand-gold-deep",
                )}
              >
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="font-display mt-2 text-3xl leading-tight font-bold sm:text-4xl">
                {title}
              </h2>
            )}
            {intro && (
              <p
                className={cn(
                  "mt-4 text-base sm:text-lg",
                  tone === "dark" ? "text-white/75" : "text-muted-foreground",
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
