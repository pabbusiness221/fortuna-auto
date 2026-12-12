import {
  PART_AVAILABILITY_PARAMS,
  PART_CONDITION_PARAMS,
  PART_SORT_PARAMS,
  type PartCatalogueSearch,
} from "@/schemas/spare-part";
import { SALE_CURRENCIES, decimalStringToMinor } from "@/utils/money";

import type { PartAvailability, PartCondition } from "./labels";

/**
 * Filtres du catalogue public des pièces (FA-278), sur le modèle de celui des véhicules : mots
 * de l'adresse en français, traduits ici en conditions sur la vue `spare_parts_public`.
 */

export const PART_CONDITIONS: Record<(typeof PART_CONDITION_PARAMS)[number], PartCondition> = {
  neuve: "new",
  occasion: "used",
};

export const PART_AVAILABILITIES_BY_PARAM: Record<
  (typeof PART_AVAILABILITY_PARAMS)[number],
  PartAvailability
> = {
  "en-stock": "in_stock",
  "sur-commande": "on_order",
  epuisee: "out_of_stock",
};

/** Tris proposés ; sans tri choisi, les plus récentes d'abord (ordre d'origine du catalogue). */
export const PART_SORTS: Record<(typeof PART_SORT_PARAMS)[number] | "recentes", string> = {
  recentes: "Plus récentes",
  "prix-croissant": "Prix croissant",
  "prix-decroissant": "Prix décroissant",
  nom: "Nom (A à Z)",
};

export type PartFilterCondition =
  | { op: "eq"; column: string; value: string }
  | { op: "gte" | "lte"; column: string; value: string };

export interface PartQueryPlan {
  conditions: PartFilterCondition[];
  order: { column: string; ascending: boolean; nullsFirst?: boolean }[];
}

/**
 * Conditions et tri d'une recherche. Le prix se filtre dans UNE devise (F CFA par défaut) :
 * aucune conversion entre XOF et EUR ; une pièce « prix sur demande » n'a pas de prix et sort
 * donc d'une recherche par prix. Le texte libre est traité à part (`searchParts`).
 */
export function partQueryPlan(search: PartCatalogueSearch): PartQueryPlan {
  const conditions: PartFilterCondition[] = [];
  const eq = (column: string, value: string | undefined) => {
    if (value !== undefined) conditions.push({ op: "eq", column, value });
  };
  eq("category_slug", search.categorie);
  eq("compatible_brand_slug", search.marque);
  eq("condition", search.etat && PART_CONDITIONS[search.etat]);
  eq("availability", search.disponibilite && PART_AVAILABILITIES_BY_PARAM[search.disponibilite]);

  if (search.prixMin || search.prixMax || search.devise) {
    const currency = SALE_CURRENCIES[search.devise ?? "XOF"];
    eq("currency_code", currency.code);
    let min = search.prixMin ? decimalStringToMinor(search.prixMin, currency.decimals) : null;
    let max = search.prixMax ? decimalStringToMinor(search.prixMax, currency.decimals) : null;
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    // Chaînes : un bigint ne doit jamais transiter par un nombre flottant.
    if (min !== null) conditions.push({ op: "gte", column: "price_minor", value: min.toString() });
    if (max !== null) conditions.push({ op: "lte", column: "price_minor", value: max.toString() });
  }

  const orders: Record<keyof typeof PART_SORTS, PartQueryPlan["order"]> = {
    recentes: [{ column: "published_at", ascending: false }],
    // Les pièces « prix sur demande » en dernier, quel que soit le sens.
    "prix-croissant": [{ column: "price_minor", ascending: true, nullsFirst: false }],
    "prix-decroissant": [{ column: "price_minor", ascending: false, nullsFirst: false }],
    nom: [{ column: "name", ascending: true }],
  };
  // Ordre total et stable : la pagination ne saute ni ne répète aucune pièce.
  return {
    conditions,
    order: [...orders[search.tri ?? "recentes"], { column: "id", ascending: true }],
  };
}

const FILTER_KEYS = ["q", "categorie", "marque", "etat", "disponibilite"] as const;

/** Nombre de filtres actifs (le prix compte pour un, le tri n'est pas un filtre). */
export function activePartFilterCount(search: PartCatalogueSearch): number {
  const price = search.prixMin || search.prixMax || search.devise ? 1 : 0;
  return FILTER_KEYS.filter((key) => search[key]).length + price;
}
