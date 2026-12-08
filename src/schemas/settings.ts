import { z } from "zod";

import { openingHoursSpecSchema } from "@/features/site/business-profile";
import { toE164 } from "@/utils/phone";

/** Paramètres généraux de l'entreprise (FA-134, section 1.1) : coordonnées affichées sur le site. */

const optional = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères au maximum.`)
    .transform((v) => (v === "" ? null : v));

/** Lien vers un réseau social : adresse https complète, vide = non renseigné. */
const socialUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(300, `${label} : adresse trop longue.`)
    .refine((v) => {
      if (v === "") return true;
      try {
        const url = new URL(v);
        return url.protocol === "https:" && url.hostname.includes(".");
      } catch {
        return false;
      }
    }, `${label} : indiquez une adresse complète commençant par https://.`)
    .transform((v) => (v === "" ? null : v));

/** Coordonnée GPS décimale (virgule ou point), vide = non renseignée. */
const coordinate = (label: string, max: number) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = Number(v.replace(",", "."));
      if (!Number.isFinite(n) || Math.abs(n) > max) {
        ctx.addIssue({ code: "custom", message: `${label} invalide (nombre décimal).` });
        return z.NEVER;
      }
      return Math.round(n * 1e6) / 1e6;
    });

export const generalSettingsSchema = z
  .object({
    companyName: z
      .string()
      .trim()
      .min(2, "Indiquez le nom commercial.")
      .max(80, "Nom commercial trop long."),
    slogan: z.string().trim().min(2, "Indiquez le slogan.").max(120, "Slogan trop long."),
    phone: z.string().transform((v, ctx) => {
      const e164 = toE164(v);
      if (!e164) {
        ctx.addIssue({
          code: "custom",
          message: "Numéro de téléphone invalide (ex. 78 181 30 43).",
        });
        return z.NEVER;
      }
      return e164;
    }),
    // FA-247 : second numéro facultatif (WhatsApp reste sur le numéro principal).
    phoneSecondary: z.string().transform((v, ctx) => {
      if (v.trim() === "") return null;
      const e164 = toE164(v);
      if (!e164) {
        ctx.addIssue({
          code: "custom",
          message: "Second numéro invalide (ex. 77 513 42 72).",
        });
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
    // Référencement (FA-209) : tous facultatifs, jamais remplacés par une valeur inventée.
    city: optional(80, "Ville"),
    latitude: coordinate("Latitude", 90),
    longitude: coordinate("Longitude", 180),
    openingHoursSpec: openingHoursSpecSchema,
    facebookUrl: socialUrl("Facebook"),
    instagramUrl: socialUrl("Instagram"),
    tiktokUrl: socialUrl("TikTok"),
    youtubeUrl: socialUrl("YouTube"),
  })
  .refine((v) => v.phoneSecondary === null || v.phoneSecondary !== v.phone, {
    message: "Le second numéro doit être différent du numéro principal.",
    path: ["phoneSecondary"],
  })
  .refine((v) => (v.latitude === null) === (v.longitude === null), {
    message: "Indiquez la latitude et la longitude ensemble, ou aucune des deux.",
    path: ["latitude"],
  });
export type GeneralSettingsInput = z.input<typeof generalSettingsSchema>;
