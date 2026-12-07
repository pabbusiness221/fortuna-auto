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

/** Longueur maximale d'un titre de page, avant le suffixe « | FORTUNA AUTO » (FA-223). */
export const PAGE_TITLE_MAX = 60;

/** Longueur maximale d'une description (FA-229) : au-delà, Google la tronque dans ses résultats. */
export const PAGE_DESCRIPTION_MAX = 155;

/** Description de la rubrique Guides (FA-214, FA-229). */
export const GUIDES_DESCRIPTION =
  "Guides FORTUNA AUTO pour acheter ou importer une voiture au Sénégal : étapes de l'importation, choix entre neuf et occasion, fonctionnement du courtage.";

/**
 * Titres qui citent la ville du point de vente (FA-223). La ville vient des paramètres. On prend la
 * première forme qui tient en 60 caractères ; sans ville, ou si aucune ne tient, le titre de repli.
 * La marque n'y figure pas, le modèle de titre ajoutant déjà « | FORTUNA AUTO ».
 */
export function titleWithCity(
  city: string | null,
  forms: readonly ((city: string) => string)[],
  fallback: string,
): string {
  if (!city) return fallback;
  return forms.map((form) => form(city)).find((t) => t.length <= PAGE_TITLE_MAX) ?? fallback;
}

export const contactTitle = (city: string | null) =>
  titleWithCity(city, [(c) => `Nous contacter à ${c}`], "Contact");

export const aboutTitle = (city: string | null) =>
  titleWithCity(
    city,
    [
      (c) => `Qui sommes-nous ? Vente et importation de voitures à ${c}`,
      // Forme courte quand la ville est trop longue pour la forme complète.
      (c) => `Vente et importation de voitures à ${c}`,
    ],
    "À propos",
  );
