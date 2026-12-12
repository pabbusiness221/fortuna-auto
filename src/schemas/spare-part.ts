import { z } from "zod";

import { SALE_CURRENCIES, decimalStringToMinor } from "@/utils/money";

/**
 * Fiche pièce détachée de l'administration (FA-255). Tout arrive en texte (formulaire) ; mêmes
 * limites que la table `spare_parts`, qui les vérifie à nouveau.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === "" ? null : v));

const optionalId = z
  .string()
  .trim()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Choix invalide.")
  .transform((v) => (v === "" ? null : v));

export const sparePartSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Indiquez le nom de la pièce.")
      .max(150, "150 caractères au maximum."),
    categoryId: optionalId,
    compatibleBrandId: optionalId,
    compatibility: optionalText(500),
    manufacturer: optionalText(80),
    partNumber: optionalText(80),
    condition: z.enum(["new", "used"], "Choisissez l'état."),
    description: optionalText(5000),
    price: z.string().trim(),
    currency: z.enum(["XOF", "EUR"], "Devise invalide."),
    stockQuantity: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v.replace(/\s/g, "")), "Quantité : nombre entier attendu.")
      .transform((v) => Number(v.replace(/\s/g, "")))
      .refine((n) => n <= 1_000_000, "Quantité trop élevée."),
    orderableWhenOutOfStock: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.price === "") return;
    const decimals = SALE_CURRENCIES[v.currency].decimals;
    const price = decimalStringToMinor(v.price, decimals);
    if (price === null || price <= 0n) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message:
          decimals === 0 ? "Montant entier attendu (ex. 25 000)." : "Montant invalide (ex. 39,90).",
      });
    }
  })
  .transform(({ price, currency, ...rest }) => ({
    ...rest,
    currency,
    priceMinor:
      price === ""
        ? null
        : decimalStringToMinor(price, SALE_CURRENCIES[currency].decimals)!.toString(),
  }));

export type SparePartFormInput = z.input<typeof sparePartSchema>;
export type SparePartFormOutput = z.output<typeof sparePartSchema>;

export const EMPTY_SPARE_PART_FORM: SparePartFormInput = {
  name: "",
  categoryId: "",
  compatibleBrandId: "",
  compatibility: "",
  manufacturer: "",
  partNumber: "",
  condition: "new",
  description: "",
  price: "",
  currency: "XOF",
  stockQuantity: "0",
  orderableWhenOutOfStock: true,
};

/** Filtres de la liste de l'administration. */
export const sparePartListFiltersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  publication: z
    .enum(["draft", "published", "unpublished", "archived"])
    .optional()
    .catch(undefined),
  category: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type SparePartListFilters = z.output<typeof sparePartListFiltersSchema>;

/** Filtres du catalogue public (paramètres d'URL lisibles). */
/** Filtres du catalogue public (FA-278), en français dans l'adresse comme pour les véhicules. */
export const PART_CONDITION_PARAMS = ["neuve", "occasion"] as const;
export const PART_AVAILABILITY_PARAMS = ["en-stock", "sur-commande", "epuisee"] as const;
export const PART_SORT_PARAMS = ["prix-croissant", "prix-decroissant", "nom"] as const;

/** Montant saisi en unités principales (« 15 000 ») : chiffres seuls, converti plus tard. */
const optionalAmount = z
  .string()
  .transform((v) => {
    const digits = v.replace(/\s/g, "");
    return /^\d{1,12}$/.test(digits) ? digits : undefined;
  })
  .optional()
  .catch(undefined);

export const partCatalogueSearchSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  categorie: z
    .string()
    .regex(/^[a-z0-9-]{1,60}$/)
    .optional()
    .catch(undefined),
  marque: z
    .string()
    .regex(/^[a-z0-9-]{1,60}$/)
    .optional()
    .catch(undefined),
  etat: z.enum(PART_CONDITION_PARAMS).optional().catch(undefined),
  disponibilite: z.enum(PART_AVAILABILITY_PARAMS).optional().catch(undefined),
  prixMin: optionalAmount,
  prixMax: optionalAmount,
  devise: z.enum(["XOF", "EUR"]).optional().catch(undefined),
  tri: z.enum(PART_SORT_PARAMS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).catch(1),
});
export type PartCatalogueSearch = z.output<typeof partCatalogueSearchSchema>;
