import { z } from "zod";

import { contactSchema } from "./contact";

/**
 * Demande de pièce détachée (FA-254). Mêmes limites que la fonction SQL `submit_parts_request`,
 * qui les vérifie à nouveau en base. Coordonnées et protections anti-spam : comme le formulaire
 * de contact.
 */
export const partsRequestSchema = contactSchema
  .pick({
    name: true,
    phone: true,
    email: true,
    website: true,
    elapsedMs: true,
    captchaToken: true,
  })
  .extend({
    vehicle: z
      .string()
      .trim()
      .min(2, "Indiquez le véhicule concerné (marque, modèle, année).")
      .max(150, "Véhicule : 150 caractères au plus."),
    part: z
      .string()
      .trim()
      .min(2, "Indiquez la pièce recherchée.")
      .max(150, "Pièce : 150 caractères au plus."),
    details: z
      .string()
      .trim()
      .max(2000, "Précisions trop longues (2 000 caractères au plus).")
      .transform((v) => (v === "" ? null : v)),
    /** Pièce du catalogue visée (FA-255), vide pour une recherche libre. */
    partId: z
      .string()
      .trim()
      .refine((v) => v === "" || z.uuid().safeParse(v).success, "Pièce invalide.")
      .transform((v) => (v === "" ? null : v)),
  });

export type PartsRequestInput = z.input<typeof partsRequestSchema>;
export type PartsRequestOutput = z.output<typeof partsRequestSchema>;
