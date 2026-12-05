import { z } from "zod";

import { toE164 } from "@/utils/phone";

/** Paramètres généraux de l'entreprise (FA-134, section 1.1) : coordonnées affichées sur le site. */

const optional = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères au maximum.`)
    .transform((v) => (v === "" ? null : v));

export const generalSettingsSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Indiquez le nom commercial.")
    .max(80, "Nom commercial trop long."),
  slogan: z.string().trim().min(2, "Indiquez le slogan.").max(120, "Slogan trop long."),
  phone: z.string().transform((v, ctx) => {
    const e164 = toE164(v);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Numéro de téléphone invalide (ex. 78 181 30 43)." });
      return z.NEVER;
    }
    return e164;
  }),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === "" || z.email().safeParse(v).success, "Adresse e-mail invalide.")
    .transform((v) => (v === "" ? null : v)),
  openingHours: optional(300, "Horaires"),
  publicationDirector: optional(120, "Directeur de la publication"),
  waveAccount: optional(60, "Compte Wave"),
  orangeMoneyAccount: optional(60, "Compte Orange Money"),
});
export type GeneralSettingsInput = z.input<typeof generalSettingsSchema>;
