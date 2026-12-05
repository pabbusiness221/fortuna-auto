import { z } from "zod";

import { SALE_CURRENCY_CODES, SALE_STATUSES } from "@/features/sales/labels";

import { CUSTOMER_REFERENCE, VEHICLE_REFERENCE } from "./brokerage";

/**
 * Ventes (section 8, FA-115 à FA-120). Les montants sont saisis en unités principales et
 * convertis en entiers côté serveur, selon les décimales de la devise.
 */

const reference = (pattern: RegExp, message: string) =>
  z.string().trim().toUpperCase().regex(pattern, message);

const optionalReference = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || pattern.test(v), message)
    .transform((v) => (v === "" ? null : v));

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

const price = z.string().trim().min(1, "Indiquez le prix de vente.").max(20, "Prix invalide.");
const currency = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(SALE_CURRENCY_CODES, "Devise de vente : XOF ou EUR."));
const saleDate = z.iso.date("Date invalide.");
const responsible = z
  .string()
  .trim()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Responsable invalide.")
  .transform((v) => (v === "" ? null : v));

export const RESERVATION_REFERENCE = /^RES-\d{4}-\d{5}$/;
export const IMPORT_REFERENCE = /^IMP-\d{4}-\d{5}$/;
export const BROKERAGE_REFERENCE = /^CRT-\d{4}-\d{5}$/;

/** FA-115, FA-116 : vente liée au client et au véhicule ; origines facultatives. */
export const saleSchema = z.object({
  customerReference: reference(
    CUSTOMER_REFERENCE,
    "Référence client attendue, ex. CLI-2026-00001.",
  ),
  vehicleReference: reference(
    VEHICLE_REFERENCE,
    "Référence véhicule attendue, ex. VEH-2026-00001.",
  ),
  price,
  currency,
  saleDate,
  reservationReference: optionalReference(
    RESERVATION_REFERENCE,
    "Référence de réservation attendue, ex. RES-2026-00001.",
  ),
  importReference: optionalReference(
    IMPORT_REFERENCE,
    "Référence de dossier attendue, ex. IMP-2026-00001.",
  ),
  brokerageReference: optionalReference(
    BROKERAGE_REFERENCE,
    "Référence de demande attendue, ex. CRT-2026-00001.",
  ),
  responsibleId: responsible,
  notes: optionalText(1000, "Note trop longue."),
});
export type SaleInput = z.input<typeof saleSchema>;

/** Correction d'une vente en cours (Comptable, Super administrateur). */
export const updateSaleSchema = z.object({
  saleId: z.uuid(),
  price,
  currency,
  saleDate,
  responsibleId: responsible,
  notes: optionalText(1000, "Note trop longue."),
});
export type UpdateSaleInput = z.input<typeof updateSaleSchema>;

export const cancelSaleSchema = z.object({
  saleId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(3, "Indiquez le motif de l'annulation.")
    .max(500, "Motif trop long."),
});

export const saleListSchema = z.object({
  statut: z
    .string()
    .optional()
    .transform((v) =>
      (SALE_STATUSES as readonly string[]).includes(v ?? "")
        ? (v as (typeof SALE_STATUSES)[number])
        : undefined,
    ),
  q: z
    .string()
    .optional()
    .transform((v) => {
      const t = v?.trim().toUpperCase();
      return t && /^[A-Z0-9-]{3,20}$/.test(t) ? t : undefined;
    }),
  page: z
    .string()
    .optional()
    .transform((v) => {
      const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
      return n >= 1 ? n : 1;
    }),
});
export type SaleListFilters = z.output<typeof saleListSchema>;

/** FA-207, FA-208 : paramètres de facturation (Super administrateur). */
export const billingSettingsSchema = z.object({
  legalName: optionalText(200, "Raison sociale trop longue."),
  legalForm: optionalText(80, "Forme juridique trop longue."),
  ninea: optionalText(40, "NINEA trop long."),
  rccm: optionalText(60, "RCCM trop long."),
  address: optionalText(300, "Adresse trop longue."),
  invoiceTaxMention: optionalText(1000, "Mention trop longue."),
  requireFullPayment: z.boolean(),
});
export type BillingSettingsInput = z.input<typeof billingSettingsSchema>;
