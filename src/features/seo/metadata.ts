import type { Metadata } from "next";

import { businessDefaults } from "@/lib/business-defaults";

/**
 * Métadonnées communes des pages publiques (FA-211, FA-212).
 *
 * Règle absolue : seul l'environnement de production est indexable. Les pages ne définissent
 * `robots` que pour RESTREINDRE l'indexation ; comme Next remplace entièrement le `robots` du
 * layout par celui d'une page, ces restrictions passent par `restrictedRobots`, qui conserve
 * `noindex, nofollow` hors production.
 */

export const SITE_TITLE = `${businessDefaults.name} – Vente et importation de voitures au Sénégal`;

export const SITE_DESCRIPTION =
  "FORTUNA AUTO vend des voitures neuves et d'occasion au Sénégal : catalogue en ligne, importation sur mesure et courtage automobile, suivis à chaque étape.";

/** Seul `NEXT_PUBLIC_APP_ENV=production` rend le site indexable. */
export function isIndexable(appEnv: string | undefined = process.env.NEXT_PUBLIC_APP_ENV): boolean {
  return appEnv === "production";
}

/** Directive de tout le site : indexable en production, refusée partout ailleurs. */
export function siteRobots(indexable: boolean): NonNullable<Metadata["robots"]> {
  return indexable ? { index: true, follow: true } : { index: false, follow: false };
}

/**
 * Directive d'une page à ne pas indexer. `follow` n'est accordé qu'en production : hors
 * production, la page reste en `noindex, nofollow` comme tout le site.
 */
export function restrictedRobots(
  options: { follow: boolean },
  indexable: boolean = isIndexable(),
): NonNullable<Metadata["robots"]> {
  return { index: false, follow: indexable && options.follow };
}

/** Aperçu des liens partagés commun à toutes les pages (complété par chaque page). */
export const BASE_OPEN_GRAPH = {
  type: "website",
  locale: "fr_SN",
  siteName: businessDefaults.name,
} as const;

/**
 * Titre, description, adresse canonique et aperçu de partage d'une page publique. L'aperçu
 * reprend les champs communs, car Next remplace l'objet `openGraph` du layout sans le fusionner.
 */
export function pageMetadata(page: { title: string; description: string; path: string }): Metadata {
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      title: page.title,
      description: page.description,
      url: page.path,
    },
  };
}
