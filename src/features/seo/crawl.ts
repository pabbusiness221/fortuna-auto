import type { MetadataRoute } from "next";

import { vehiclePath, type VehicleUrlParts } from "@/features/catalogue/vehicle-url";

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
  { path: "/importation", priority: 0.8, changeFrequency: "monthly" },
  { path: "/courtage", priority: 0.8, changeFrequency: "monthly" },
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

export function buildSitemap(
  siteUrl: string,
  vehicles: readonly (VehicleUrlParts & { published_at: string | null })[],
): MetadataRoute.Sitemap {
  const url = (path: string) => new URL(path, siteUrl).toString();
  return [
    ...PUBLIC_ROUTES.map((r) => ({
      url: url(r.path),
      changeFrequency: r.changeFrequency,
      priority: r.priority,
    })),
    ...vehicles.map((v) => ({
      url: url(vehiclePath(v)),
      lastModified: v.published_at ?? undefined,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
