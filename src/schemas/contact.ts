import { z } from "zod";

import { toE164 } from "@/utils/phone";

/**
 * Formulaire de contact (FA-026). Mêmes limites que la fonction SQL `submit_contact_message`,
 * qui les vérifie à nouveau en base.
 */

/** Délai minimum de remplissage : en dessous, l'envoi est attribué à un robot (FA-188). */
export const MIN_FILL_MS = 3000;

export const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Indiquez votre nom.")
    .max(120, "Nom trop long (120 caractères au plus)."),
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
    .transform((v) => (v === "" ? null : v)),
  subject: z
    .string()
    .trim()
    .max(150, "Objet trop long (150 caractères au plus).")
    .transform((v) => (v === "" ? null : v)),
  message: z
    .string()
    .trim()
    .min(10, "Votre message doit contenir au moins 10 caractères.")
    .max(3000, "Message trop long (3 000 caractères au plus)."),
  /** Champ piège invisible : un humain le laisse vide. */
  website: z.string().max(200),
  /** Temps passé sur le formulaire, mesuré dans le navigateur. */
  elapsedMs: z.number().int().nonnegative(),
  /** Jeton Cloudflare Turnstile, lorsque la vérification anti-robot est activée. */
  captchaToken: z.string().max(2048),
});

export type ContactInput = z.input<typeof contactSchema>;
export type ContactOutput = z.output<typeof contactSchema>;

/** Objet prérempli depuis une fiche véhicule (`/contact?vehicule=VEH-2026-00004`). */
export function subjectForVehicle(reference: string | undefined): string {
  return reference && /^VEH-\d{4}-\d{5}$/.test(reference)
    ? `Réservation du véhicule ${reference}`
    : "";
}

/** Envoi trop rapide ou champ piège rempli : comportement de robot. */
export function looksAutomated(input: Pick<ContactOutput, "website" | "elapsedMs">): boolean {
  return input.website !== "" || input.elapsedMs < MIN_FILL_MS;
}
