import { z } from "zod";

/** Témoignages clients (section 4.1 point 12) : saisis depuis l'administration, jamais inventés. */
export const testimonialSchema = z.object({
  id: z
    .string()
    .refine((v) => v === "" || z.uuid().safeParse(v).success, "Témoignage invalide.")
    .transform((v) => (v === "" ? null : v)),
  authorName: z
    .string()
    .trim()
    .min(2, "Indiquez le nom de l'auteur (ex. Awa D.).")
    .max(120, "Nom trop long."),
  authorCity: z
    .string()
    .trim()
    .max(80, "Ville trop longue.")
    .transform((v) => (v === "" ? null : v)),
  body: z
    .string()
    .trim()
    .min(10, "Le témoignage est trop court.")
    .max(1000, "Témoignage trop long."),
  rating: z
    .string()
    .refine((v) => v === "" || /^[1-5]$/.test(v), "Note de 1 à 5.")
    .transform((v) => (v === "" ? null : Number(v))),
  position: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{1,4}$/.test(v), "Ordre : nombre entier de 0 à 9999.")
    .transform((v) => (v === "" ? 0 : Number(v))),
  published: z.boolean(),
});
export type TestimonialInput = z.input<typeof testimonialSchema>;

export const testimonialIdSchema = z.uuid();
