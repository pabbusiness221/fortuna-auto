import type { ReactNode } from "react";

import { PageHero } from "./page-hero";

/**
 * Gabarit des pages légales (FA-029, section 4.11). Tant que le texte n'est pas validé par un
 * juriste (section 14.4), un bandeau le signale clairement au visiteur.
 */
export function LegalPage({
  title,
  intro,
  provisional = true,
  children,
}: {
  title: string;
  intro?: string;
  provisional?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <PageHero eyebrow="Informations légales" title={title} intro={intro} />
      <div className="container-page py-12 md:py-16">
        {provisional && (
          <p
            role="note"
            className="border-brand-gold bg-brand-gold/10 text-brand-black mb-10 max-w-3xl rounded-lg border-l-4 p-4 text-sm"
          >
            Version provisoire, en cours de validation juridique. Elle sera complétée avant la mise
            en service définitive du site.
          </p>
        )}
        <div className="text-brand-gray-dark [&_h2]:font-display-wide [&_h2]:text-brand-black max-w-3xl space-y-10 [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:space-y-1">
          {children}
        </div>
      </div>
    </>
  );
}

/** Information à fournir par le propriétaire (section 1.1 bis) : signalée, jamais inventée. */
export function ToComplete({ value }: { value: string | null }) {
  return value ? (
    <span className="whitespace-pre-line">{value}</span>
  ) : (
    <span className="text-brand-gray-dark/60 italic">à compléter</span>
  );
}
