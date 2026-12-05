import type { ReactNode } from "react";

/** Bandeau de titre des pages intérieures du site public. */
export function PageHero({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
  children?: ReactNode;
}) {
  return (
    <div className="dark bg-brand-black text-white">
      <div className="container-page py-12 md:py-16">
        {eyebrow && (
          <p className="text-brand-gold text-xs font-bold tracking-[0.3em] uppercase">{eyebrow}</p>
        )}
        <h1 className="font-display-wide mt-3 max-w-3xl text-3xl leading-tight font-black tracking-tight sm:text-4xl md:text-5xl">
          {title}
        </h1>
        {intro && <p className="mt-4 max-w-2xl text-base text-white/75 sm:text-lg">{intro}</p>}
        {children}
      </div>
    </div>
  );
}
