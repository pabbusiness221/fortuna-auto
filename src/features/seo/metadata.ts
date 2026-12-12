import type { Metadata } from "next";

import { PLACEHOLDER_IMAGE } from "@/features/vehicles/images";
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
  "AXIS AUTO vend des voitures neuves et d'occasion au Sénégal : catalogue en ligne, importation, courtage et pièces détachées, suivis à chaque étape.";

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

/** Format des images de partage (FA-216). */
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/jpeg";
export const OG_ALT = `${businessDefaults.name} – ${businessDefaults.slogan}`;

/**
 * Image de partage par défaut du site : src/app/opengraph-image.tsx (FA-232).
 *
 * Next n'hérite pas de cette image dès qu'une page définit son propre `openGraph` : sans elle,
 * un lien partagé (WhatsApp, Facebook) s'affichait sans image. Elle est donc citée explicitement.
 */
export const DEFAULT_OG_IMAGE = {
  url: "/opengraph-image",
  width: OG_SIZE.width,
  height: OG_SIZE.height,
  type: OG_CONTENT_TYPE,
  alt: OG_ALT,
} as const;

/**
 * Titre, description, adresse canonique et aperçu de partage d'une page publique. L'aperçu
 * reprend les champs communs, car Next remplace l'objet `openGraph` du layout sans le fusionner.
 *
 * `ownImage` : la page a son propre fichier `opengraph-image` à côté d'elle. Une image citée ici
 * le remplacerait, elle n'est donc ajoutée que pour les autres pages (FA-232).
 */
export function pageMetadata(
  page: { title: string; description: string; path: string },
  options: { ownImage?: boolean } = {},
): Metadata {
  return {
    title: fittedTitle(page.title),
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      title: page.title,
      description: page.description,
      url: page.path,
      ...(options.ownImage ? {} : { images: [DEFAULT_OG_IMAGE] }),
    },
  };
}

/**
 * Image de partage d'une fiche véhicule (FA-232) : sa photo principale, ou l'image du site quand
 * le véhicule n'a pas encore de photo.
 */
export function vehicleShareImage(
  photoUrl: string,
  alt: string,
): { url: string; alt: string } | typeof DEFAULT_OG_IMAGE {
  return photoUrl === PLACEHOLDER_IMAGE ? DEFAULT_OG_IMAGE : { url: photoUrl, alt };
}

/** Longueur maximale d'un titre de page, avant le suffixe « | AXIS AUTO » (FA-223). */
export const PAGE_TITLE_MAX = 60;

/** Suffixe ajouté par le modèle de titre du site (`src/app/layout.tsx`). */
export const TITLE_SUFFIX = ` | ${businessDefaults.name}`;

/**
 * Titre affiché dans l'onglet et dans Google (audit BUG-009, FA-267). Le suffixe « | AXIS AUTO »
 * n'est ajouté que si le titre complet tient en 60 caractères ; sinon, le titre de la page seul
 * (Google coupe vers 60 caractères, et c'est le début du titre qui compte). Les règles de
 * longueur des titres eux-mêmes (FA-220, FA-223) ne changent pas.
 */
export function fittedTitle(title: string): string | { absolute: string } {
  return title.length + TITLE_SUFFIX.length <= PAGE_TITLE_MAX ? title : { absolute: title };
}

/** Longueur maximale d'une description (FA-229) : au-delà, Google la tronque dans ses résultats. */
export const PAGE_DESCRIPTION_MAX = 155;

/** Description de la rubrique Guides (FA-214, FA-229). */
export const GUIDES_DESCRIPTION =
  "Guides AXIS AUTO pour acheter ou importer une voiture au Sénégal : étapes de l'importation, choix entre neuf et occasion, fonctionnement du courtage.";

/**
 * Titres qui citent la ville du point de vente (FA-223). La ville vient des paramètres. On prend la
 * première forme qui tient en 60 caractères ; sans ville, ou si aucune ne tient, le titre de repli.
 * La marque n'y figure pas, le modèle de titre ajoutant déjà « | AXIS AUTO ».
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
