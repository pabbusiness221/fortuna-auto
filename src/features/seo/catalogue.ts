import { activeFilterCount, type CatalogueSearch } from "@/features/catalogue/filters";

/**
 * Indexation du catalogue (FA-212). Sans filtre, chaque page de résultats a sa propre adresse
 * canonique (/vehicules, /vehicules?page=2…). Une recherche filtrée ou triée n'est pas indexée :
 * elle renvoie vers /vehicules, en laissant suivre ses liens vers les fiches.
 */

export const CATALOGUE_TITLE = "Voitures neuves et d'occasion au Sénégal";

export const CATALOGUE_DESCRIPTION =
  "Catalogue FORTUNA AUTO : voitures neuves et d'occasion disponibles au Sénégal ou en cours d'importation. Recherche par marque, prix, année, carburant et provenance.";

export function catalogueSeo(search: CatalogueSearch): {
  title: string;
  canonical: string;
  indexable: boolean;
} {
  if (activeFilterCount(search) > 0 || search.tri !== undefined) {
    return { title: "Recherche de voitures", canonical: "/vehicules", indexable: false };
  }
  return search.page > 1
    ? {
        title: `${CATALOGUE_TITLE} – page ${search.page}`,
        canonical: `/vehicules?page=${search.page}`,
        indexable: true,
      }
    : { title: CATALOGUE_TITLE, canonical: "/vehicules", indexable: true };
}
