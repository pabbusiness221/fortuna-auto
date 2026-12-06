/**
 * Pages marques (FA-212) : seules les marques ayant au moins un véhicule publié ont une page
 * indexable. Logique pure, sans accès aux données.
 */

/** Marque ayant au moins un véhicule publié (FA-212). */
export interface ActiveBrand {
  slug: string;
  name: string;
  vehicleCount: number;
  /** Dernière mise à jour d'une de ses fiches (date réelle, pour le plan du site). */
  lastModified: string | null;
}

/** Regroupe les fiches publiées par marque, par ordre alphabétique. */
export function groupActiveBrands(
  rows: {
    brand_slug: string;
    brand_name: string;
    published_at: string | null;
    updated_at: string | null;
  }[],
): ActiveBrand[] {
  const brands = new Map<string, ActiveBrand>();
  for (const r of rows) {
    const modified = r.updated_at ?? r.published_at;
    const brand = brands.get(r.brand_slug) ?? {
      slug: r.brand_slug,
      name: r.brand_name,
      vehicleCount: 0,
      lastModified: null,
    };
    brand.vehicleCount += 1;
    if (modified && (!brand.lastModified || modified > brand.lastModified)) {
      brand.lastModified = modified;
    }
    brands.set(r.brand_slug, brand);
  }
  return [...brands.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Titre principal d'une page marque. */
export function brandHeading(name: string): string {
  return `Voitures ${name} neuves et d'occasion au Sénégal`;
}

export function brandPath(slug: string): string {
  return `/marques/${slug}`;
}
