import {
  activeFilterCount,
  type CatalogueSearch,
  catalogueHref,
  CONDITION_PARAMS,
  pageCount,
} from "@/features/catalogue/filters";

/**
 * Indexation du catalogue (FA-212, FA-222).
 * - Sans filtre, chaque page de résultats a sa propre adresse canonique (/vehicules, /vehicules?page=2…).
 * - Le seul filtre « état » (neuf ou occasion), avec ou sans page, forme une page à part entière :
 *   /vehicules?etat=neuf et /vehicules?etat=occasion, indexables tant qu'elles listent un véhicule.
 * - Toute autre recherche (filtres combinés, tri) n'est pas indexée : elle renvoie vers /vehicules,
 *   en laissant suivre ses liens vers les fiches.
 * Les adresses restent en paramètres de requête : une route /vehicules/occasion entrerait en
 * conflit avec les fiches /vehicules/[slug].
 */

export const CATALOGUE_TITLE = "Voitures neuves et d'occasion au Sénégal";

/** 155 caractères au plus (FA-229). */
export const CATALOGUE_DESCRIPTION =
  "Voitures neuves et d'occasion à vendre au Sénégal chez FORTUNA AUTO, disponibles ou en cours d'importation. Recherche par marque, prix, année et carburant.";

const CATALOGUE_INTRO =
  "Disponibles au point de vente ou en cours d'importation. Affinez votre recherche, puis contactez-nous sur WhatsApp ou par téléphone.";

type ConditionParam = keyof typeof CONDITION_PARAMS;

/** Contenu des pages « voitures neuves » et « voitures d'occasion » (textes génériques). */
export const CONDITION_PAGES = {
  neuf: {
    label: "Neuf",
    heading: "Voitures neuves",
    title: "Voitures neuves au Sénégal",
    description:
      "Voitures neuves à vendre au Sénégal chez FORTUNA AUTO : modèles disponibles au point de vente ou en cours d'importation, avec prix et fiche détaillée.",
    intro:
      "Toutes nos voitures neuves publiées, disponibles au point de vente ou en cours d'importation. Affinez par marque, prix ou carburant, puis contactez-nous sur WhatsApp ou par téléphone.",
  },
  occasion: {
    label: "Occasion",
    heading: "Voitures d'occasion",
    title: "Voitures d'occasion au Sénégal",
    description:
      "Voitures d'occasion à vendre au Sénégal chez FORTUNA AUTO : modèles disponibles au point de vente ou en cours d'importation, avec prix et fiche détaillée.",
    intro:
      "Toutes nos voitures d'occasion publiées, disponibles au point de vente ou en cours d'importation. Affinez par marque, prix ou année, puis contactez-nous sur WhatsApp ou par téléphone.",
  },
} as const satisfies Record<
  ConditionParam,
  { label: string; heading: string; title: string; description: string; intro: string }
>;

export interface CatalogueSeo {
  title: string;
  description: string;
  canonical: string;
  indexable: boolean;
  /** Titre H1 et introduction affichés en tête de page. */
  heading: string;
  intro: string;
  /** Fil d'Ariane après « Accueil ». */
  breadcrumb: { name: string; path: string }[];
}

const withPage = (title: string, page: number) => (page > 1 ? `${title} – page ${page}` : title);

/** Page « neuf » ou « occasion » : le filtre état seul, sans tri ni autre filtre. */
export function conditionPageOf(search: CatalogueSearch): ConditionParam | null {
  return search.etat !== undefined && activeFilterCount(search) === 1 && search.tri === undefined
    ? search.etat
    : null;
}

/**
 * Métadonnées et en-tête d'une page du catalogue. `total` (nombre de véhicules trouvés, s'il est
 * connu) sert aux pages par état, non indexées quand elles sont vides, et aux pages au-delà de la
 * dernière, jamais indexées (FA-230).
 */
export function catalogueSeo(search: CatalogueSearch, total?: number | null): CatalogueSeo {
  const root = { name: "Véhicules", path: "/vehicules" };
  const condition = conditionPageOf(search);
  // Page au-delà de la dernière (FA-230) : le proxy la redirige en 308 ; si elle est tout de même
  // rendue (base injoignable pour le proxy, cache plus ancien), elle n'est pas indexée.
  const beyondLast = total != null && search.page > pageCount(total);
  if (condition) {
    const page = CONDITION_PAGES[condition];
    return {
      title: withPage(page.title, search.page),
      description: page.description,
      canonical: catalogueHref({ etat: condition, page: search.page }),
      indexable: total !== 0 && !beyondLast,
      heading: page.heading,
      intro: page.intro,
      breadcrumb: [root, { name: page.label, path: catalogueHref({ etat: condition }) }],
    };
  }

  const filtered = activeFilterCount(search) > 0 || search.tri !== undefined;
  return {
    title: filtered ? "Recherche de voitures" : withPage(CATALOGUE_TITLE, search.page),
    description: CATALOGUE_DESCRIPTION,
    canonical: filtered ? "/vehicules" : catalogueHref({ page: search.page }),
    indexable: !filtered && !beyondLast,
    heading: "Voitures neuves et d'occasion",
    intro: CATALOGUE_INTRO,
    breadcrumb: [root],
  };
}
