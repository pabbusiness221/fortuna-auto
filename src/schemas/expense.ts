import { z } from "zod";

import { VEHICLE_REFERENCE } from "./brokerage";

/** Dépenses générales (FA-181, section 14.2). */

export const expenseFormSchema = z
  .object({
    category: z.string().trim().min(2, "Indiquez la catégorie.").max(60, "Catégorie trop longue."),
    amount: z.string().trim().min(1, "Indiquez le montant.").max(20, "Montant invalide."),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Devise invalide."),
    // Conversion facultative vers XOF ou EUR, avec un taux enregistré.
    convertTo: z
      .string()
      .trim()
      .transform((v) => (v === "XOF" || v === "EUR" ? v : null)),
    rateId: z
      .string()
      .trim()
      .refine((v) => v === "" || z.uuid().safeParse(v).success, "Taux invalide.")
      .transform((v) => (v === "" ? null : v)),
    incurredOn: z.iso.date("Date invalide."),
    vehicleReference: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        (v) => v === "" || VEHICLE_REFERENCE.test(v),
        "Référence véhicule attendue, ex. VEH-2026-00001.",
      )
      .transform((v) => (v === "" ? null : v)),
    description: z
      .string()
      .trim()
      .max(500, "Description trop longue.")
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((v) => v.convertTo === null || v.convertTo === v.currency || v.rateId !== null, {
    message: "Choisissez le taux de change pour convertir la dépense.",
    path: ["rateId"],
  });

export const cancelExpenseSchema = z.object({
  expenseId: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(3, "Indiquez le motif de l'annulation.")
    .max(500, "Motif trop long."),
});

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const expenseListSchema = z.object({
  mois: z
    .string()
    .optional()
    .transform((v) => (v && MONTH.test(v) ? v : undefined)),
  categorie: z
    .string()
    .optional()
    .transform((v) => {
      const t = v?.trim();
      return t && t.length <= 60 ? t : undefined;
    }),
  annulees: z
    .string()
    .optional()
    .transform((v) => v === "1"),
  page: z
    .string()
    .optional()
    .transform((v) => {
      const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
      return n >= 1 ? n : 1;
    }),
});
export type ExpenseListFilters = z.output<typeof expenseListSchema>;

/** Catégories proposées (saisie libre possible) – ⚠ liste à valider avec le comptable. */
export const EXPENSE_SUGGESTIONS = [
  "Loyer",
  "Salaires",
  "Électricité et eau",
  "Télécommunications",
  "Carburant",
  "Entretien et réparation",
  "Préparation de véhicule",
  "Publicité",
  "Frais bancaires",
  "Impôts et taxes",
  "Fournitures",
  "Autres",
] as const;
