import { z } from "zod";

import { VEHICLE_DOCUMENT_TYPES } from "@/features/vehicles/documents";
import {
  COMMERCIAL_ORIGINS,
  COMMERCIAL_STATUSES,
  FUEL_TYPES,
  PUBLICATION_STATUSES,
  TRANSMISSIONS,
  VEHICLE_CONDITIONS,
} from "@/features/vehicles/status";
import { PURCHASE_CURRENCIES, SALE_CURRENCIES, decimalStringToMinor } from "@/utils/money";

/**
 * Schémas des formulaires véhicules (FA-054, FA-055, FA-062). Les champs arrivent du
 * formulaire sous forme de texte ; la sortie est prête pour la base (montants en `bigint`
 * dans la plus petite unité, transmis sous forme de chaîne pour ne jamais passer par un float).
 */

/** Année la plus récente acceptée, lue à la validation (jamais au chargement du module :
 * Next interdit l'heure courante pendant le prérendu). */
const maxModelYear = () => new Date().getFullYear() + 1;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === "" ? null : v));

const optionalInt = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d+$/.test(v.replace(/\s/g, "")),
      `${label} : nombre entier attendu.`,
    )
    .transform((v) => (v === "" ? null : Number(v.replace(/\s/g, ""))))
    .refine((v) => v === null || (v >= min && v <= max), `${label} : entre ${min} et ${max}.`);

const saleCurrency = z.enum(["XOF", "EUR"], "Devise invalide.");

export const vehicleSchema = z
  .object({
    brandId: z.uuid("Choisissez une marque."),
    modelId: z.uuid("Choisissez un modèle."),
    version: optionalText(120),
    year: z
      .string()
      .trim()
      .regex(/^\d{4}$/, "Année sur quatre chiffres.")
      .transform(Number)
      .refine((y) => y >= 1950 && y <= maxModelYear(), {
        error: () => `Entre 1950 et ${maxModelYear()}.`,
      }),
    condition: z.enum(VEHICLE_CONDITIONS, "Précisez neuf ou occasion."),
    categoryId: z.union([z.uuid(), z.literal("")]).transform((v) => (v === "" ? null : v)),
    mileageKm: optionalInt("Kilométrage", 0, 2_000_000),
    fuel: z.enum(FUEL_TYPES, "Choisissez un carburant."),
    transmission: z.enum(TRANSMISSIONS, "Choisissez une transmission."),
    engineDisplacementCc: optionalInt("Cylindrée", 1, 20_000),
    powerHp: optionalInt("Puissance", 1, 2_000),
    color: optionalText(60),
    seats: optionalInt("Places", 1, 60),
    doors: optionalInt("Portes", 0, 10),
    originCountry: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "Pays invalide.")
      .transform((v) => (v === "" ? null : v)),
    price: z.string().trim().min(1, "Indiquez le prix."),
    currency: saleCurrency,
    depositOverride: z.string().trim(),
    description: optionalText(5000),
    videoUrl: z
      .string()
      .trim()
      .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Lien https:// attendu.")
      .transform((v) => (v === "" ? null : v)),
  })
  .superRefine((v, ctx) => {
    if (v.condition === "used" && v.mileageKm === null) {
      ctx.addIssue({
        code: "custom",
        path: ["mileageKm"],
        message: "Kilométrage obligatoire pour une occasion.",
      });
    }
    const decimals = SALE_CURRENCIES[v.currency].decimals;
    const price = decimalStringToMinor(v.price, decimals);
    if (price === null || price <= 0n) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message:
          decimals === 0
            ? "Montant entier attendu (ex. 32 500 000)."
            : "Montant invalide (ex. 89 500,00).",
      });
    }
    if (v.depositOverride !== "") {
      const deposit = decimalStringToMinor(v.depositOverride, decimals);
      if (deposit === null || deposit <= 0n) {
        ctx.addIssue({ code: "custom", path: ["depositOverride"], message: "Montant invalide." });
      } else if (price !== null && deposit > price) {
        ctx.addIssue({
          code: "custom",
          path: ["depositOverride"],
          message: "L'acompte dépasse le prix.",
        });
      }
    }
  })
  .transform((v) => {
    const decimals = SALE_CURRENCIES[v.currency].decimals;
    const { price, depositOverride, ...rest } = v;
    return {
      ...rest,
      priceMinor: decimalStringToMinor(price, decimals)!.toString(),
      depositOverrideMinor:
        depositOverride === "" ? null : decimalStringToMinor(depositOverride, decimals)!.toString(),
    };
  });

export type VehicleFormInput = z.input<typeof vehicleSchema>;
export type VehicleFormOutput = z.output<typeof vehicleSchema>;

/** Données internes (vehicle_private). Le prix d'achat accepte toute devise d'achat. */
export const vehiclePrivateSchema = z
  .object({
    commercialOrigin: z.enum(COMMERCIAL_ORIGINS, "Origine invalide."),
    internalNotes: optionalText(5000),
    supplierName: optionalText(200),
    purchasePrice: z.string().trim(),
    purchaseCurrency: z.union([z.enum(["XOF", "EUR", "USD", "AED"]), z.literal("")]),
  })
  .superRefine((v, ctx) => {
    if ((v.purchasePrice === "") !== (v.purchaseCurrency === "")) {
      ctx.addIssue({
        code: "custom",
        path: ["purchasePrice"],
        message: "Prix et devise vont ensemble.",
      });
      return;
    }
    if (v.purchaseCurrency !== "") {
      const minor = decimalStringToMinor(
        v.purchasePrice,
        PURCHASE_CURRENCIES[v.purchaseCurrency].decimals,
      );
      if (minor === null || minor <= 0n) {
        ctx.addIssue({ code: "custom", path: ["purchasePrice"], message: "Montant invalide." });
      }
    }
  })
  .transform(({ purchasePrice, purchaseCurrency, ...rest }) => ({
    ...rest,
    purchaseCurrency: purchaseCurrency === "" ? null : purchaseCurrency,
    purchasePriceMinor:
      purchaseCurrency === ""
        ? null
        : decimalStringToMinor(
            purchasePrice,
            PURCHASE_CURRENCIES[purchaseCurrency].decimals,
          )!.toString(),
  }));
export type VehiclePrivateInput = z.input<typeof vehiclePrivateSchema>;
export type VehiclePrivateOutput = z.output<typeof vehiclePrivateSchema>;

export const publicationChangeSchema = z.object({
  vehicleId: z.uuid(),
  status: z.enum(PUBLICATION_STATUSES),
});

export const commercialChangeSchema = z.object({
  vehicleId: z.uuid(),
  status: z.enum(COMMERCIAL_STATUSES),
});

export const vehicleDocumentMetaSchema = z.object({
  vehicleId: z.uuid(),
  title: z.string().trim().min(2, "Titre trop court.").max(120, "Titre trop long."),
  documentType: z.enum(VEHICLE_DOCUMENT_TYPES, "Type invalide."),
  isPublic: z.boolean(),
});

export const brandSchema = z.object({
  name: z.string().trim().min(1, "Nom obligatoire.").max(60, "Nom trop long."),
});
export const modelSchema = z.object({
  brandId: z.uuid(),
  name: z.string().trim().min(1, "Nom obligatoire.").max(80, "Nom trop long."),
});
export const categorySchema = z.object({
  name: z.string().trim().min(2, "Nom trop court.").max(60, "Nom trop long."),
});

export const vehicleListFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  publication: z.enum(PUBLICATION_STATUSES).optional().catch(undefined),
  commercial: z.enum(COMMERCIAL_STATUSES).optional().catch(undefined),
  brand: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type VehicleListFilters = z.output<typeof vehicleListFiltersSchema>;
