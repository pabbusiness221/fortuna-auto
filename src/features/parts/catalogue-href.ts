import type { PartCatalogueSearch } from "@/schemas/spare-part";

/** Adresse du catalogue des pièces avec ses filtres (ordre stable, page 1 omise). */
export function partCatalogueHref(
  search: Partial<PartCatalogueSearch>,
  hash = "catalogue",
): string {
  const params = new URLSearchParams();
  if (search.q) params.set("q", search.q);
  if (search.categorie) params.set("categorie", search.categorie);
  if (search.marque) params.set("marque", search.marque);
  if (search.page && search.page > 1) params.set("page", String(search.page));
  const query = params.toString();
  return `/pieces-detachees${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}
