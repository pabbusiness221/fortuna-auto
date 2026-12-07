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
      <div className="container-page py-14 md:py-20">
        {eyebrow && (
          <p className="text-brand-gold text-sm font-semibold tracking-[0.25em] uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display mt-3 max-w-3xl text-4xl leading-tight font-bold sm:text-5xl">
          {title}
        </h1>
        {intro && <p className="mt-5 max-w-2xl text-base text-white/75 sm:text-lg">{intro}</p>}
        {children}
      </div>
    </div>
  );
}
