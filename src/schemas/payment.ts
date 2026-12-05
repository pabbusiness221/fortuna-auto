import { z } from "zod";

import { PAYMENT_METHODS, PAYMENT_STATUSES } from "@/features/payments/labels";

/**
 * Paiements manuels (section 9, FA-192) et remboursements (FA-121). Le montant est saisi en
 * unités principales et converti en entier dans la devise de l'opération, côté serveur.
 */

const amount = z.string().trim().min(1, "Indiquez le montant.").max(20, "Montant invalide.");

export const OPERATION_REFERENCE = /^(RES|VTE)-\d{4}-\d{5}$/;

export const recordPaymentSchema = z.object({
  operationReference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(OPERATION_REFERENCE, "Référence de réservation (RES-…) ou de vente (VTE-…) attendue."),
  amount,
  method: z.enum(PAYMENT_METHODS, "Moyen de paiement invalide."),
  // FA-124 : paiement dans une autre devise, converti au taux figé choisi (facultatif).
  currency: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim().toUpperCase())
    .refine((v) => v === "" || /^[A-Z]{3}$/.test(v), "Devise invalide.")
    .transform((v) => (v === "" ? null : v)),
  rateId: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => v === "" || z.uuid().safeParse(v).success, "Taux invalide.")
    .transform((v) => (v === "" ? null : v)),
  paidAt: z.iso.date("Date invalide."),
  externalReference: z
    .string()
    .trim()
    .max(120, "Référence trop longue.")
    .transform((v) => (v === "" ? null : v)),
  notes: z
    .string()
    .trim()
    .max(1000, "Note trop longue.")
    .transform((v) => (v === "" ? null : v)),
});
export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

export const rejectPaymentSchema = z.object({
  paymentId: z.uuid(),
  reason: z.string().trim().min(3, "Indiquez le motif du rejet.").max(500, "Motif trop long."),
});

export const refundSchema = z.object({
  paymentId: z.uuid(),
  amount,
  method: z.enum(PAYMENT_METHODS, "Moyen de remboursement invalide."),
  reason: z
    .string()
    .trim()
    .min(3, "Indiquez le motif du remboursement.")
    .max(500, "Motif trop long."),
});
export type RefundInput = z.input<typeof refundSchema>;

export const paymentListSchema = z.object({
  statut: z
    .string()
    .optional()
    .transform((v) =>
      (PAYMENT_STATUSES as readonly string[]).includes(v ?? "")
        ? (v as (typeof PAYMENT_STATUSES)[number])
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
export type PaymentListFilters = z.output<typeof paymentListSchema>;
