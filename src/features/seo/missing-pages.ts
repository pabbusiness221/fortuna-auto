import "server-only";

import { referenceFromSlug } from "@/features/catalogue/vehicle-url";
import { partReferenceFromSlug } from "@/features/parts/url";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/**
 * Vraie réponse 404 pour une fiche inexistante (FA-275, audit BUG-014).
 *
 * Avec Cache Components, une adresse que `generateStaticParams` ne connaît pas est rendue à la
 * première visite : le squelette part aussitôt avec un statut 200, et le `notFound()` de la page,
 * appelé ensuite, ne peut plus que l'accompagner d'un `noindex`. Seul le proxy, avant le rendu,
 * peut encore répondre 404 (documentation Next.js, « Status codes »). Il fait donc ici un simple
 * contrôle d'existence, sur les mêmes vues publiques que les pages.
 *
 * Le contrôle ne vise que le chargement complet d'une page (navigateur, moteur de recherche) :
 * une navigation interne (requête RSC, préchargement) n'a pas de statut visible et reste sans
 * requête. En cas de doute (base indisponible, liste des guides absente), la page s'affiche
 * comme avant : jamais de 404 sur une fiche qui existe.
 */

export type DetailPage =
  | { kind: "vehicle"; reference: string | null }
  | { kind: "part"; reference: string | null }
  | { kind: "brand"; slug: string }
  | { kind: "guide"; slug: string };

/** Fiche visée par une adresse publique, ou `null` pour toute autre adresse. */
export function detailPageFor(pathname: string): DetailPage | null {
  const segments = pathname.split("/").filter(Boolean);
  let decoded: string[];
  try {
    decoded = segments.map((s) => decodeURIComponent(s));
  } catch {
    return null;
  }
  const [section, slug, extra] = decoded;
  if (!section || !slug) return null;

  if (decoded.length === 2) {
    switch (section) {
      case "vehicules":
      case "reservation":
        return { kind: "vehicle", reference: referenceFromSlug(slug) };
      case "pieces-detachees":
        return { kind: "part", reference: partReferenceFromSlug(slug) };
      case "marques":
        return { kind: "brand", slug };
      case "guides":
        return { kind: "guide", slug };
    }
  }
  if (decoded.length === 3 && section === "pieces-detachees" && extra === "reserver") {
    return { kind: "part", reference: partReferenceFromSlug(slug) };
  }
  return null;
}

/** Existence d'une fiche dans la base : `null` si la base ne répond pas. */
export type DetailExists = (
  page: Exclude<DetailPage, { kind: "guide" }>,
) => Promise<boolean | null>;

/** Comptage sans cache sur les vues publiques, comme les pages (aucun contenu lu). */
export const detailExists: DetailExists = async (page) => {
  try {
    const supabase = createSupabasePublicClient();
    const query =
      page.kind === "brand"
        ? supabase
            .from("brands")
            .select("slug", { count: "exact", head: true })
            .eq("slug", page.slug)
        : supabase
            .from(page.kind === "vehicle" ? "vehicles_public" : "spare_parts_public")
            .select("reference", { count: "exact", head: true })
            .eq("reference", page.reference ?? "");
    const { count, error } = await query;
    return error ? null : (count ?? 0) > 0;
  } catch {
    // Configuration absente (tests sans base) : la page s'affiche.
    return null;
  }
};

/** Articles du dépôt (noms de fichiers), fixés au build par next.config.ts ; `null` si absents. */
export function guideSlugs(value: string | undefined = process.env.GUIDE_SLUGS): string[] | null {
  return value === undefined ? null : value.split(",").filter(Boolean);
}

interface PageRequest {
  method: string;
  headers: Headers;
  nextUrl: { pathname: string };
}

/** Chargement complet d'une page, seul cas où le statut HTTP compte. */
function isDocumentRequest(request: PageRequest): boolean {
  return (
    (request.method === "GET" || request.method === "HEAD") &&
    !request.headers.has("rsc") &&
    !request.headers.has("next-router-prefetch")
  );
}

/** Pour le proxy : `true` si l'adresse vise une fiche qui n'existe pas (réponse 404). */
export async function isMissingDetailPage(
  request: PageRequest,
  exists: DetailExists = detailExists,
  guides: string[] | null = guideSlugs(),
): Promise<boolean> {
  if (!isDocumentRequest(request)) return false;
  const page = detailPageFor(request.nextUrl.pathname);
  if (!page) return false;
  if (page.kind === "guide") return guides !== null && !guides.includes(page.slug);
  // Adresse sans référence valable : inexistante, sans requête.
  if (page.kind !== "brand" && page.reference === null) return true;
  return (await exists(page)) === false;
}
