import { z } from "zod";

import { RESERVATION_STATUSES } from "@/features/reservations/labels";
import { toE164 } from "@/utils/phone";

/**
 * Réservations (section 4.5, FA-078 à FA-088). Mêmes limites que les fonctions SQL, qui les
 * revérifient en base.
 */

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

/** Formulaire public (FA-078) : identité, contact, commentaire, conditions acceptées. */
export const reservationRequestSchema = z.object({
  vehicleId: z.uuid("Véhicule invalide."),
  firstName: z.string().trim().min(1, "Indiquez votre prénom.").max(80, "Prénom trop long."),
  lastName: z.string().trim().min(1, "Indiquez votre nom.").max(80, "Nom trop long."),
  phone: z
    .string()
    .trim()
    .refine((v) => toE164(v) !== null, "Numéro invalide, ex. 78 181 30 43 ou +33…")
    .transform((v) => toE164(v) as string),
  email: z
    .string()
    .trim()
    .max(254, "Adresse e-mail trop longue.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse e-mail invalide.")
    .transform((v) => (v === "" ? null : v.toLowerCase())),
  comment: optionalText(1000, "Commentaire trop long (1 000 caractères au plus)."),
  termsAccepted: z.literal(true, "Acceptez les conditions de réservation pour continuer."),
  /** Champ piège invisible : un humain le laisse vide. */
  website: z.string().max(200),
  /** Temps passé sur le formulaire, mesuré dans le navigateur. */
  elapsedMs: z.number().int().nonnegative(),
  captchaToken: z.string().max(2048),
});
export type ReservationRequestInput = z.input<typeof reservationRequestSchema>;
export type ReservationRequestOutput = z.output<typeof reservationRequestSchema>;

/** Statuts que l'équipe choisit (« En attente » et « Expirée » sont automatiques). */
export const MANUAL_STATUSES = [
  "under_review",
  "awaiting_payment",
  "confirmed",
  "refused",
  "cancelled",
  "completed",
] as const;
export type ManualStatus = (typeof MANUAL_STATUSES)[number];

export const statusChangeSchema = z
  .object({
    reservationId: z.uuid(),
    status: z.enum(MANUAL_STATUSES, "Statut invalide."),
    comment: optionalText(500, "Commentaire trop long (500 caractères au plus)."),
  })
  .refine((v) => !["refused", "cancelled"].includes(v.status) || v.comment !== null, {
    message: "Indiquez le motif.",
    path: ["comment"],
  });

export const staffReservationSchema = z.object({
  customerReference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^CLI-\d{4}-\d{5}$/, "Référence client attendue, ex. CLI-2026-00001."),
  vehicleReference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^VEH-\d{4}-\d{5}$/, "Référence véhicule attendue, ex. VEH-2026-00001."),
  comment: optionalText(1000, "Commentaire trop long."),
});
export type StaffReservationInput = z.input<typeof staffReservationSchema>;

export const reservationListSchema = z.object({
  statut: z
    .string()
    .optional()
    .transform((v) =>
      (RESERVATION_STATUSES as readonly string[]).includes(v ?? "")
        ? (v as (typeof RESERVATION_STATUSES)[number])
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
export type ReservationListFilters = z.output<typeof reservationListSchema>;

const hours = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    if (!/^\d{1,4}$/.test(v) || Number(v) < 1 || Number(v) > 8760) {
      ctx.addIssue({ code: "custom", message: "Durée en heures, entre 1 et 8 760." });
      return z.NEVER;
    }
    return Number(v);
  });

/**
 * Paramètres des réservations (FA-079, FA-080). Montants saisis en unités principales
 * (convertis en entiers côté serveur) ; champ vide = non configuré.
 */
export const reservationSettingsSchema = z.object({
  depositXof: z.string().trim().max(20, "Montant invalide."),
  depositEur: z.string().trim().max(20, "Montant invalide."),
  validityHours: hours,
  paymentDelayHours: hours,
  cancellationTerms: optionalText(4000, "Texte trop long (4 000 caractères au plus)."),
  refundTerms: optionalText(4000, "Texte trop long (4 000 caractères au plus)."),
});
export type ReservationSettingsInput = z.input<typeof reservationSettingsSchema>;

export const depositTierSchema = z.object({
  currency: z.enum(["XOF", "EUR"], "Devise invalide."),
  minPrice: z.string().trim().min(1, "Indiquez le prix minimum.").max(20, "Montant invalide."),
  deposit: z.string().trim().min(1, "Indiquez l'acompte.").max(20, "Montant invalide."),
});
export type DepositTierInput = z.input<typeof depositTierSchema>;
