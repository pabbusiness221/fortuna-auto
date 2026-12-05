import { z } from "zod";

import type {
  CommercialStatus,
  FuelType,
  Transmission,
  VehicleCondition,
} from "@/features/vehicles/status";
import { decimalStringToMinor, SALE_CURRENCIES } from "@/utils/money";

/**
 * Recherche du catalogue (section 4.3, FA-070 à FA-076) : paramètres d'URL en français, lisibles
 * et partageables (FA-146), traduits en conditions sur la vue `vehicles_public`.
 * Logique pure : aucun accès aux données, testée unitairement.
 */

export const CATALOGUE_PAGE_SIZE = 12;

/** Valeurs d'URL → valeurs en base. */
export const CONDITION_PARAMS = { neuf: "new", occasion: "used" } as const satisfies Record<
  string,
  VehicleCondition
>;
export const FUEL_PARAMS = {
  essence: "petrol",
  diesel: "diesel",
  hybride: "hybrid",
  "hybride-rechargeable": "plug_in_hybrid",
  electrique: "electric",
  autre: "other",
} as const satisfies Record<string, FuelType>;
export const TRANSMISSION_PARAMS = {
  automatique: "automatic",
  manuelle: "manual",
} as const satisfies Record<string, Transmission>;
/** Disponibilité (section 4.3) : un véhicule vendu reste visible tant qu'il est publié. */
export const AVAILABILITY_PARAMS = {
  disponible: "available",
  "en-importation": "in_import",
  reserve: "reserved",
} as const satisfies Record<string, CommercialStatus>;

export const SORTS = {
  recommandes: "Véhicules recommandés",
  nouveautes: "Nouveautés",
  "prix-croissant": "Prix croissant",
  "prix-decroissant": "Prix décroissant",
  annee: "Année (plus récents)",
} as const;
export type Sort = keyof typeof SORTS;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_YEAR = 2100;

/** Une valeur d'URL invalide est ignorée (jamais d'erreur affichée au visiteur). */
const optionalEnum = <T extends string>(values: readonly T[]) =>
  z
    .string()
    .optional()
    .transform((v) => (v && (values as readonly string[]).includes(v) ? (v as T) : undefined));

const optionalSlug = z
  .string()
  .optional()
  .transform((v) => (v && v.length <= 80 && SLUG.test(v) ? v : undefined));

const optionalYear = z
  .string()
  .optional()
  .transform((v) => {
    const n = v && /^\d{4}$/.test(v) ? Number(v) : undefined;
    return n && n >= 1950 && n <= MAX_YEAR ? n : undefined;
  });

/** Montant saisi en unités principales (« 15 000 000 ») : conservé tel quel, converti plus tard. */
const optionalAmount = z
  .string()
  .optional()
  .transform((v) => {
    const trimmed = v?.replace(/\s/g, "");
    return trimmed && /^\d{1,12}$/.test(trimmed) ? trimmed : undefined;
  });

const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];

export const catalogueSearchSchema = z.object({
  marque: optionalSlug,
  modele: optionalSlug,
  categorie: optionalSlug,
  etat: optionalEnum(keys(CONDITION_PARAMS)),
  carburant: optionalEnum(keys(FUEL_PARAMS)),
  transmission: optionalEnum(keys(TRANSMISSION_PARAMS)),
  disponibilite: optionalEnum(keys(AVAILABILITY_PARAMS)),
  origine: z
    .string()
    .optional()
    .transform((v) => (v && /^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : undefined)),
  anneeMin: optionalYear,
  anneeMax: optionalYear,
  prixMin: optionalAmount,
  prixMax: optionalAmount,
  devise: optionalEnum(["XOF", "EUR"] as const),
  tri: optionalEnum(keys(SORTS)),
  page: z
    .string()
    .optional()
    .transform((v) => {
      const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
      return n >= 1 ? n : 1;
    }),
});

export type CatalogueSearch = z.output<typeof catalogueSearchSchema>;

/** Lit les paramètres d'URL (une valeur répétée garde la première occurrence). */
export function parseCatalogueSearch(
  params: Record<string, string | string[] | undefined>,
): CatalogueSearch {
  const flat = Object.fromEntries(
    Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  );
  return catalogueSearchSchema.parse(flat);
}

/** Condition élémentaire sur une colonne de `vehicles_public`. */
export type Condition =
  | { op: "eq"; column: string; value: string | number }
  | { op: "gte" | "lte"; column: string; value: number | string };

export interface CatalogueQueryPlan {
  conditions: Condition[];
  order: { column: string; ascending: boolean }[];
  range: { from: number; to: number };
}

/**
 * Traduit une recherche en conditions, tri et pagination. Le prix se filtre dans UNE devise
 * (XOF par défaut) : aucune conversion implicite entre XOF et EUR.
 */
export function catalogueQueryPlan(search: CatalogueSearch): CatalogueQueryPlan {
  const conditions: Condition[] = [];
  const eq = (column: string, value: string | number | undefined) => {
    if (value !== undefined) conditions.push({ op: "eq", column, value });
  };

  eq("brand_slug", search.marque);
  eq("model_slug", search.modele);
  eq("category_slug", search.categorie);
  eq("condition", search.etat && CONDITION_PARAMS[search.etat]);
  eq("fuel", search.carburant && FUEL_PARAMS[search.carburant]);
  eq("transmission", search.transmission && TRANSMISSION_PARAMS[search.transmission]);
  eq("commercial_status", search.disponibilite && AVAILABILITY_PARAMS[search.disponibilite]);
  eq("origin_country", search.origine);

  let [yearMin, yearMax] = [search.anneeMin, search.anneeMax];
  if (yearMin && yearMax && yearMin > yearMax) [yearMin, yearMax] = [yearMax, yearMin];
  if (yearMin) conditions.push({ op: "gte", column: "year", value: yearMin });
  if (yearMax) conditions.push({ op: "lte", column: "year", value: yearMax });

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

  const sortOrders: Record<Sort, CatalogueQueryPlan["order"]> = {
    recommandes: [
      { column: "is_featured", ascending: false },
      { column: "published_at", ascending: false },
    ],
    nouveautes: [{ column: "published_at", ascending: false }],
    "prix-croissant": [{ column: "price_minor", ascending: true }],
    "prix-decroissant": [{ column: "price_minor", ascending: false }],
    annee: [
      { column: "year", ascending: false },
      { column: "published_at", ascending: false },
    ],
  };
  // Ordre total et stable : la pagination ne saute ni ne répète aucun véhicule.
  const order = [...sortOrders[search.tri ?? "recommandes"], { column: "id", ascending: true }];

  const from = (search.page - 1) * CATALOGUE_PAGE_SIZE;
  return { conditions, order, range: { from, to: from + CATALOGUE_PAGE_SIZE - 1 } };
}

/** URL du catalogue pour une recherche (paramètres vides omis, page 1 implicite). */
export function catalogueHref(search: Partial<CatalogueSearch>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined || value === null || value === "") continue;
    if (key === "page" && value === 1) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `/vehicules?${query}` : "/vehicules";
}

/** Nombre de filtres actifs (hors tri et page), pour l'interface. */
export function activeFilterCount(search: CatalogueSearch): number {
  return FILTER_KEYS.filter((key) => search[key] !== undefined).length;
}

const FILTER_KEYS = [
  "marque",
  "modele",
  "categorie",
  "etat",
  "carburant",
  "transmission",
  "disponibilite",
  "origine",
  "anneeMin",
  "anneeMax",
  "prixMin",
  "prixMax",
  "devise",
] as const satisfies readonly (keyof CatalogueSearch)[];

/** Nombre de pages de résultats (au moins 1). */
export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
}

/**
 * Pages affichées dans la pagination (FA-076) : la première, la dernière et les voisines de la
 * page courante ; `null` marque un saut. Exemple (5 sur 10) : 1 … 4 5 6 … 10.
 */
export function paginationItems(current: number, total: number): (number | null)[] {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const items: (number | null)[] = [];
  for (const p of sorted) {
    const previous = items.at(-1);
    if (typeof previous === "number" && p - previous === 2) items.push(previous + 1);
    else if (typeof previous === "number" && p - previous > 2) items.push(null);
    items.push(p);
  }
  return items;
}

/** Adresse demandée, sous la même forme que `catalogueHref`, pour détecter une adresse non canonique. */
export function rawSearchQuery(params: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : [value])
      if (v !== undefined) query.append(key, v);
  }
  const s = query.toString();
  return s ? `/vehicules?${s}` : "/vehicules";
}
