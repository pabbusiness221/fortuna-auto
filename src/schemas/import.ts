import { z } from "zod";

import { EXPENSE_CATEGORIES, IMPORT_STATUSES, WORLD_REGIONS } from "@/features/imports/labels";
import { toE164 } from "@/utils/phone";

import { CUSTOMER_REFERENCE, VEHICLE_REFERENCE } from "./brokerage";

/** Importation (section 4.7, FA-096 à FA-106, FA-189, FA-190). */

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

const optionalReference = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || pattern.test(v), message)
    .transform((v) => (v === "" ? null : v));

const year = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{4}$/.test(v) && Number(v) >= 1950 && Number(v) <= 2100), {
    message: "Année sur 4 chiffres, ex. 2019.",
  })
  .transform((v) => (v === "" ? null : Number(v)));

const country = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "Pays invalide.")
  .transform((v) => (v === "" ? null : v));

const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Devise invalide.");

/** Ouverture et mise à jour d'un dossier (client et véhicule facultatifs). */
export const importSchema = z
  .object({
    customerReference: optionalReference(
      CUSTOMER_REFERENCE,
      "Référence client attendue, ex. CLI-2026-00001.",
    ),
    vehicleReference: optionalReference(
      VEHICLE_REFERENCE,
      "Référence véhicule attendue, ex. VEH-2026-00001.",
    ),
    brand: optionalText(80, "Marque trop longue."),
    model: optionalText(80, "Modèle trop long."),
    yearMin: year,
    yearMax: year,
    budget: z.string().trim().max(20, "Budget invalide."),
    budgetCurrency: z.union([currencyCode, z.literal("")]),
    purchaseCountry: country,
    customerNotes: optionalText(2000, "Texte trop long (2 000 caractères au plus)."),
  })
  .refine((v) => v.yearMin === null || v.yearMax === null || v.yearMax >= v.yearMin, {
    message: "L'année maximale doit suivre l'année minimale.",
    path: ["yearMax"],
  })
  .refine((v) => v.budget === "" || v.budgetCurrency !== "", {
    message: "Choisissez la devise du budget.",
    path: ["budgetCurrency"],
  });
export type ImportInput = z.input<typeof importSchema>;

export const EMPTY_IMPORT: ImportInput = {
  customerReference: "",
  vehicleReference: "",
  brand: "",
  model: "",
  yearMin: "",
  yearMax: "",
  budget: "",
  budgetCurrency: "XOF",
  purchaseCountry: "",
  customerNotes: "",
};

export const importStatusSchema = z
  .object({
    importId: z.uuid(),
    status: z.enum(IMPORT_STATUSES, "Étape invalide."),
    comment: optionalText(500, "Commentaire trop long (500 caractères au plus)."),
  })
  .refine((v) => v.status !== "request_received", { message: "Étape invalide.", path: ["status"] })
  .refine((v) => v.status !== "cancelled" || v.comment !== null, {
    message: "Indiquez le motif.",
    path: ["comment"],
  });

/** Données d'achat (Super administrateur, Comptable) ; montants en saisie décimale. */
export const financialsSchema = z
  .object({
    importId: z.uuid(),
    supplierId: z.union([z.uuid(), z.literal("")]).transform((v) => (v === "" ? null : v)),
    referenceCurrency: z.enum(["XOF", "EUR"], "Devise de référence : XOF ou EUR."),
    purchaseAmount: z.string().trim().max(20, "Prix d'achat invalide."),
    purchaseCurrency: z.union([currencyCode, z.literal("")]),
    purchaseRateId: z.union([z.uuid(), z.literal("")]).transform((v) => (v === "" ? null : v)),
    proposedAmount: z.string().trim().max(20, "Prix proposé invalide."),
  })
  .refine((v) => v.purchaseAmount === "" || v.purchaseCurrency !== "", {
    message: "Choisissez la devise d'achat.",
    path: ["purchaseCurrency"],
  });
export type FinancialsInput = z.input<typeof financialsSchema>;

export const expenseSchema = z.object({
  importId: z.uuid(),
  category: z.enum(EXPENSE_CATEGORIES, "Catégorie invalide."),
  amount: z.string().trim().min(1, "Indiquez le montant.").max(20, "Montant invalide."),
  currency: currencyCode,
  rateId: z.union([z.uuid(), z.literal("")]).transform((v) => (v === "" ? null : v)),
  incurredOn: z.iso.date("Date invalide."),
  description: optionalText(500, "Description trop longue."),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

export const documentMetaSchema = z.object({
  importId: z.uuid(),
  title: z.string().trim().min(1, "Donnez un titre.").max(120, "Titre trop long."),
  documentType: z.string().trim().min(1, "Choisissez un type.").max(60, "Type trop long."),
  visible: z.boolean(),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Indiquez le nom.").max(120, "Nom trop long."),
  countryCode: country,
  contactName: optionalText(120, "Nom trop long."),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || toE164(v) !== null, "Numéro invalide.")
    .transform((v) => (v === "" ? null : (toE164(v) as string))),
  email: z
    .string()
    .trim()
    .max(254, "Adresse e-mail trop longue.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse e-mail invalide.")
    .transform((v) => (v === "" ? null : v.toLowerCase())),
  notes: optionalText(2000, "Notes trop longues."),
});
export type SupplierInput = z.input<typeof supplierSchema>;

/** Taux saisi en unités principales : 1 unité de base = taux unités de cotation. */
export const exchangeRateSchema = z
  .object({
    base: currencyCode,
    quote: currencyCode,
    rate: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s/g, "").replace(",", "."))
      .refine((v) => /^\d{1,12}(\.\d{1,12})?$/.test(v) && Number(v) > 0, "Taux invalide."),
    rateDate: z.iso.date("Date invalide."),
    source: z.string().trim().min(2, "Indiquez la source du taux.").max(120, "Source trop longue."),
  })
  .refine((v) => v.base !== v.quote, {
    message: "Choisissez deux devises différentes.",
    path: ["quote"],
  });
export type ExchangeRateInput = z.input<typeof exchangeRateSchema>;

export const importRuleSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{2,60}$/, "Code en minuscules, chiffres et _ (ex. max_vehicle_age_years)."),
  label: z.string().trim().min(2, "Indiquez le libellé.").max(120, "Libellé trop long."),
  value: z.string().trim().min(1, "Indiquez la valeur.").max(1000, "Valeur trop longue."),
  validFrom: z.iso.date("Date invalide."),
  source: z
    .string()
    .trim()
    .min(2, "Indiquez la source officielle.")
    .max(300, "Source trop longue."),
  verifiedOn: z
    .string()
    .trim()
    .refine((v) => v === "" || z.iso.date().safeParse(v).success, "Date invalide.")
    .transform((v) => (v === "" ? null : v)),
  notes: optionalText(1000, "Notes trop longues."),
});
export type ImportRuleInput = z.input<typeof importRuleSchema>;

export const currencySchema = z.object({
  code: currencyCode,
  name: z.string().trim().min(2, "Indiquez le nom.").max(60, "Nom trop long."),
  decimals: z.coerce.number().int().min(0, "0 à 4 décimales.").max(4, "0 à 4 décimales."),
});
export type CurrencyInput = z.input<typeof currencySchema>;

export const originCountrySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Code pays ISO à 2 lettres."),
  region: z.enum(WORLD_REGIONS, "Zone invalide."),
});

export const importListSchema = z.object({
  statut: z
    .string()
    .optional()
    .transform((v) =>
      (IMPORT_STATUSES as readonly string[]).includes(v ?? "")
        ? (v as (typeof IMPORT_STATUSES)[number])
        : undefined,
    ),
  q: z
    .string()
    .optional()
    .transform((v) => {
      const t = v?.trim().toUpperCase();
      return t && /^[A-Z0-9-]{3,20}$/.test(t) ? t : undefined;
    }),
  ouverts: z
    .string()
    .optional()
    .transform((v) => v !== "0"),
  page: z
    .string()
    .optional()
    .transform((v) => {
      const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
      return n >= 1 ? n : 1;
    }),
});
export type ImportListFilters = z.output<typeof importListSchema>;
