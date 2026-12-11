import { z } from "zod";

import {
  PART_FULFILMENTS,
  PART_RESERVATION_STATUSES,
  deadlineFromDay,
} from "@/features/parts/reservation-labels";
import { toE164 } from "@/utils/phone";

/**
 * Réservation de pièces détachées (FA-256). Mêmes limites que les fonctions SQL, qui les
 * revérifient en base.
 */

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

/** Quantité maximale par réservation (limite technique, revérifiée en base). */
export const MAX_PART_QUANTITY = 10;

/** Formulaire public : pièce, quantité, retrait ou livraison, identité et contact. */
export const partReservationRequestSchema = z
  .object({
    partId: z.uuid("Pièce invalide."),
    quantity: z.coerce
      .number("Quantité invalide.")
      .int("Quantité invalide.")
      .min(1, "Quantité invalide.")
      .max(MAX_PART_QUANTITY, `${MAX_PART_QUANTITY} pièces au plus par réservation.`),
    fulfilment: z.enum(PART_FULFILMENTS, "Choisissez le retrait ou la livraison."),
    deliveryAddress: z.string().trim().max(300, "Adresse trop longue (300 caractères au plus)."),
    deliveryCity: z.string().trim().max(80, "Ville : 80 caractères au plus."),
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
  })
  .superRefine((v, ctx) => {
    if (v.fulfilment !== "delivery") return;
    if (v.deliveryAddress.length < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["deliveryAddress"],
        message: "Indiquez l'adresse de livraison (quartier, rue, repère).",
      });
    }
    if (v.deliveryCity.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["deliveryCity"],
        message: "Indiquez la ville de livraison.",
      });
    }
  })
  .transform((v) => ({
    ...v,
    // Retrait : l'adresse éventuellement saisie n'est pas transmise.
    deliveryAddress: v.fulfilment === "delivery" ? v.deliveryAddress : null,
    deliveryCity: v.fulfilment === "delivery" ? v.deliveryCity : null,
  }));
export type PartReservationRequestInput = z.input<typeof partReservationRequestSchema>;
export type PartReservationRequestOutput = z.output<typeof partReservationRequestSchema>;

/** Confirmation par l'équipe : prix unitaire, frais de livraison et date limite. */
export const confirmPartReservationSchema = z.object({
  reservationId: z.uuid(),
  unitPrice: z.string().trim().min(1, "Indiquez le prix unitaire."),
  deliveryFee: z.string().trim(),
  deadlineDay: z
    .string()
    .trim()
    .refine((v) => deadlineFromDay(v) !== null, "Indiquez la date limite."),
});
export type ConfirmPartReservationInput = z.input<typeof confirmPartReservationSchema>;

export const partReservationStatusSchema = z
  .object({
    reservationId: z.uuid(),
    status: z.enum(["fulfilled", "cancelled"], "Statut invalide."),
    reason: optionalText(500, "Motif trop long (500 caractères au plus)."),
  })
  .refine((v) => v.status !== "cancelled" || v.reason !== null, {
    message: "Indiquez le motif de l'annulation.",
    path: ["reason"],
  });
export type PartReservationStatusInput = z.input<typeof partReservationStatusSchema>;

/** Filtres de la liste de l'administration. */
export const partReservationListSchema = z.object({
  q: z.string().trim().max(40).optional().catch(undefined),
  statut: z.enum(PART_RESERVATION_STATUSES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type PartReservationListFilters = z.output<typeof partReservationListSchema>;
