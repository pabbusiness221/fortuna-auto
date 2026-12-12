import type { MetadataRoute } from "next";

import { brandPath } from "@/features/catalogue/brands";
import { catalogueHref, CONDITION_PARAMS } from "@/features/catalogue/filters";
import { vehiclePath, type VehicleUrlParts } from "@/features/catalogue/vehicle-url";
import { partPath, type PartUrlParts } from "@/features/parts/url";
import type { VehicleCondition } from "@/features/vehicles/status";

/**
 * Indexation du site (FA-147, FA-148). Seul l'environnement de production est indexable :
 * préproduction et développement refusent tous les robots, pour ne jamais concurrencer le
 * vrai site dans les résultats de recherche.
 */

/** Pages publiques à indexer, avec leur importance relative. */
export const PUBLIC_ROUTES: readonly {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
}[] = [
  { path: "/", priority: 1, changeFrequency: "daily" },
  { path: "/vehicules", priority: 0.9, changeFrequency: "daily" },
  { path: "/marques", priority: 0.7, changeFrequency: "weekly" },
  { path: "/importation", priority: 0.8, changeFrequency: "monthly" },
  { path: "/courtage", priority: 0.8, changeFrequency: "monthly" },
  { path: "/pieces-detachees", priority: 0.8, changeFrequency: "monthly" },
  { path: "/services", priority: 0.7, changeFrequency: "monthly" },
  { path: "/a-propos", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.6, changeFrequency: "yearly" },
  { path: "/mentions-legales", priority: 0.2, changeFrequency: "yearly" },
  { path: "/conditions", priority: 0.2, changeFrequency: "yearly" },
  { path: "/confidentialite", priority: 0.2, changeFrequency: "yearly" },
];

/** Espaces privés, formulaires et documents : jamais explorés. */
export const DISALLOWED_PATHS = [
  "/admin",
  "/compte",
  "/api",
  "/auth",
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/reservation",
  "/documents",
  "/vehicules/documents",
  "/charte",
] as const;

export function buildRobots(siteUrl: string, indexable: boolean): MetadataRoute.Robots {
  if (!indexable) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...DISALLOWED_PATHS] },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
    host: new URL(siteUrl).origin,
  };
}

/** Date réelle de dernière modification : mise à jour si connue, sinon publication. */
const lastModifiedOf = (item: { updated_at?: string | null; published_at: string | null }) =>
  item.updated_at ?? item.published_at ?? undefined;

/** Date la plus récente d'une liste (dates ISO, comparables comme du texte). */
const latest = (dates: readonly (string | undefined)[]) =>
  dates
    .filter((d): d is string => d !== undefined)
    .sort()
    .at(-1);

export function buildSitemap(
  siteUrl: string,
  content: {
    vehicles: readonly (VehicleUrlParts & {
      condition: VehicleCondition;
      published_at: string | null;
      updated_at?: string | null;
    })[];
    /** Marques ayant au moins un véhicule publié (FA-212). */
    brands: readonly { slug: string; lastModified: string | null }[];
    /** Articles publiés, brouillons exclus (FA-214). */
    guides: readonly { slug: string; date: string; updated?: string }[];
    /** Pièces détachées publiées (FA-255). */
    parts?: readonly (PartUrlParts & { updated_at: string })[];
  },
): MetadataRoute.Sitemap {
  const { vehicles, brands, guides, parts = [] } = content;
  const url = (path: string) => new URL(path, siteUrl).toString();
  // Date de dernière modification des pages de liste (audit BUG-010, FA-268) : celle de leur
  // contenu le plus récent. Les pages rédactionnelles (services, à propos, mentions…) n'ont pas
  // de date fiable : mieux vaut ne rien indiquer qu'une date inventée.
  const vehiclesDate = latest(vehicles.map(lastModifiedOf));
  const partsDate = latest(parts.map((p) => p.updated_at));
  const listDates: Partial<Record<string, string>> = {
    "/": latest([vehiclesDate, partsDate]),
    "/vehicules": vehiclesDate,
    "/marques": latest(brands.map((b) => b.lastModified ?? undefined)),
    "/pieces-detachees": partsDate,
  };
  return [
    ...PUBLIC_ROUTES.map((r) => {
      const lastModified = listDates[r.path];
      return {
        url: url(r.path),
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: r.changeFrequency,
        priority: r.priority,
      };
    }),
    // Pages « voitures neuves » et « voitures d'occasion » (FA-222), seulement si non vides.
    ...(Object.entries(CONDITION_PARAMS) as [keyof typeof CONDITION_PARAMS, VehicleCondition][])
      .map(([param, condition]) => ({
        param,
        matching: vehicles.filter((v) => v.condition === condition),
      }))
      .filter(({ matching }) => matching.length > 0)
      .map(({ param, matching }) => ({
        url: url(catalogueHref({ etat: param })),
        lastModified: latest(matching.map(lastModifiedOf)),
        changeFrequency: "daily" as const,
        priority: 0.9,
      })),
    // La rubrique n'est listée qu'à partir du premier article publié.
    ...(guides.length > 0
      ? [
          {
            url: url("/guides"),
            lastModified: latest(guides.map((g) => g.updated ?? g.date)),
            changeFrequency: "weekly" as const,
            priority: 0.6,
          },
        ]
      : []),
    ...guides.map((g) => ({
      url: url(`/guides/${g.slug}`),
      lastModified: g.updated ?? g.date,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...brands.map((b) => ({
      url: url(brandPath(b.slug)),
      lastModified: b.lastModified ?? undefined,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...vehicles.map((v) => ({
      url: url(vehiclePath(v)),
      lastModified: lastModifiedOf(v),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...parts.map((p) => ({
      url: url(partPath(p)),
      lastModified: p.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
