import "server-only";

import { createSupabasePublicClient } from "@/lib/supabase/public";

import {
  type CatalogueSearch,
  catalogueHref,
  catalogueQueryPlan,
  pageCount,
  parseCatalogueSearch,
} from "./filters";

/**
 * Pages du catalogue au-delà de la dernière (FA-230).
 *
 * La page /vehicules est rendue en streaming (PPR) : quand le nombre de résultats est connu, la
 * réponse est déjà partie avec un statut 200, et `redirect()` ne peut plus qu'insérer une
 * redirection différée côté navigateur (balise meta). La vraie redirection 308 est donc faite
 * par le proxy, avant le rendu, à partir d'un simple comptage.
 */

/** Adresse de la dernière page si `search.page` la dépasse, sinon `null`. */
export function lastPageRedirect(search: CatalogueSearch, total: number): string | null {
  const last = pageCount(total);
  return search.page > last ? catalogueHref({ ...search, page: last }) : null;
}

/** Véhicules publiés correspondant à la recherche, sans cache ; `null` si la base ne répond pas. */
export async function countCatalogue(search: CatalogueSearch): Promise<number | null> {
  try {
    let query = createSupabasePublicClient()
      .from("vehicles_public")
      .select("id", { count: "exact", head: true });
    for (const c of catalogueQueryPlan(search).conditions) {
      query = c.op === "eq" ? query.eq(c.column, c.value) : query[c.op](c.column, c.value);
    }
    const { count, error } = await query;
    return error ? null : (count ?? 0);
  } catch {
    // Configuration absente (tests sans base) : pas de redirection, la page s'affiche.
    return null;
  }
}

/**
 * Pour le proxy : adresse de la dernière page quand l'adresse demandée la dépasse, sinon `null`.
 * Ne compte qu'à partir de la page 2 : les autres adresses ne déclenchent aucune requête.
 */
export async function outOfRangeCatalogueRedirect(
  url: URL,
  count: (search: CatalogueSearch) => Promise<number | null> = countCatalogue,
): Promise<string | null> {
  if (url.pathname !== "/vehicules" || !url.searchParams.has("page")) return null;
  const params: Record<string, string | string[]> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key);
    params[key] = values.length === 1 ? values[0]! : values;
  }
  const search = parseCatalogueSearch(params);
  if (search.page <= 1) return null;
  const total = await count(search);
  return total === null ? null : lastPageRedirect(search, total);
}
