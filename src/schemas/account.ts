import { z } from "zod";

import { toE164 } from "@/utils/phone";

/** Espace client (EPIC 18) : connexion par code à usage unique envoyé par e-mail (FA-195). */

const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Adresse e-mail invalide."));

export const requestCodeSchema = z.object({
  email,
  fullName: z
    .string()
    .trim()
    .max(160, "Nom trop long.")
    .transform((v) => (v === "" ? null : v)),
});
export type RequestCodeInput = z.input<typeof requestCodeSchema>;

export const verifyCodeSchema = z.object({
  email,
  // Longueur fixée dans Supabase (6 chiffres par défaut, jusqu'à 10).
  token: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, "Saisissez le code à chiffres reçu par e-mail."),
  next: z.string().max(512).optional(),
});
export type VerifyCodeInput = z.input<typeof verifyCodeSchema>;

const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

export const customerProfileSchema = z.object({
  firstName: z.string().trim().min(1, "Indiquez votre prénom.").max(80, "Prénom trop long."),
  lastName: z.string().trim().min(1, "Indiquez votre nom.").max(80, "Nom trop long."),
  phone: z
    .string()
    .trim()
    .refine((v) => toE164(v) !== null, "Numéro invalide, ex. 78 181 30 43 ou +33…")
    .transform((v) => toE164(v) as string),
  address: optional(300, "Adresse trop longue."),
  city: optional(80, "Ville trop longue."),
});
export type CustomerProfileInput = z.input<typeof customerProfileSchema>;
export type CustomerProfileOutput = z.output<typeof customerProfileSchema>;

export const cancelReservationSchema = z.object({
  reservationId: z.uuid(),
  reason: optional(500, "Motif trop long (500 caractères au plus)."),
});
