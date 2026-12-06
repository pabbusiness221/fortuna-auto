/**
 * Mesure d'audience (FA-217) : Vercel Web Analytics et Speed Insights, sans cookie ni donnée
 * personnelle. Chargés uniquement en production et jamais sur les espaces privés.
 */

/** Espaces privés jamais mesurés (administration, espace client). */
const PRIVATE_PREFIXES = ["/admin", "/compte"] as const;

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Mesure active : production uniquement, hors espaces privés. */
export function shouldMeasure(appEnv: string | undefined, pathname: string): boolean {
  return appEnv === "production" && !isPrivatePath(pathname);
}

/**
 * Filtre appliqué à chaque événement avant envoi : un événement d'un espace privé est écarté,
 * et l'adresse est transmise sans ses paramètres (recherche, jetons éventuels).
 */
export function filterAudienceEvent<T extends { url: string }>(event: T): T | null {
  const url = new URL(event.url);
  if (isPrivatePath(url.pathname)) return null;
  return { ...event, url: `${url.origin}${url.pathname}` };
}
