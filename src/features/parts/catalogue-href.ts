import { partCatalogueSearchSchema, type PartCatalogueSearch } from "@/schemas/spare-part";

/** Adresse du catalogue des pièces avec ses filtres (ordre stable, page 1 omise). */
export function partCatalogueHref(
  search: Partial<PartCatalogueSearch>,
  hash = "catalogue",
): string {
  const params = new URLSearchParams();
  if (search.q) params.set("q", search.q);
  if (search.categorie) params.set("categorie", search.categorie);
  if (search.marque) params.set("marque", search.marque);
  if (search.etat) params.set("etat", search.etat);
  if (search.disponibilite) params.set("disponibilite", search.disponibilite);
  if (search.prixMin) params.set("prixMin", search.prixMin);
  if (search.prixMax) params.set("prixMax", search.prixMax);
  if (search.devise) params.set("devise", search.devise);
  if (search.tri) params.set("tri", search.tri);
  if (search.page && search.page > 1) params.set("page", String(search.page));
  const query = params.toString();
  return `/pieces-detachees${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

/**
 * Adresse canonique d'une recherche de pièces (FA-278), comme pour les véhicules (FA-231) : le
 * formulaire envoie aussi ses champs vides (`?q=&categorie=…`). `null` si l'adresse est déjà
 * canonique. Le fragment (`#catalogue`) n'est pas transmis au serveur : le navigateur le garde
 * lors de la redirection.
 */
export function partCatalogueRedirect(url: URL): string | null {
  if (url.pathname !== "/pieces-detachees" || !url.search) return null;
  const params = new URLSearchParams(url.search);
  // Paramètre interne de Next, normalement déjà retiré avant le proxy.
  params.delete("_rsc");
  // Une valeur répétée garde la première occurrence, comme pour les véhicules.
  const first = Object.fromEntries([...new Set(params.keys())].map((k) => [k, params.get(k)]));
  const canonical = partCatalogueHref(partCatalogueSearchSchema.parse(first), "");
  const raw = params.toString();
  return `/pieces-detachees${raw ? `?${raw}` : ""}` === canonical ? null : canonical;
}
