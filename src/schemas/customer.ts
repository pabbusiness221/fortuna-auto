import { z } from "zod";

import { toE164 } from "@/utils/phone";

/** Fiches clients (section 7, FA-107, FA-108, FA-114). Mêmes contraintes que la table. */

export const CUSTOMER_SOURCES = [
  "walk_in",
  "phone",
  "whatsapp",
  "web_form",
  "referral",
  "other",
] as const;
export type CustomerSource = (typeof CUSTOMER_SOURCES)[number];

export const customerSourceLabels: Record<CustomerSource, string> = {
  walk_in: "Visite au point de vente",
  phone: "Téléphone",
  whatsapp: "WhatsApp",
  web_form: "Formulaire du site",
  referral: "Recommandation",
  other: "Autre",
};

const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

export const customerSchema = z.object({
  firstName: z.string().trim().min(1, "Indiquez le prénom.").max(80, "Prénom trop long."),
  lastName: z.string().trim().min(1, "Indiquez le nom.").max(80, "Nom trop long."),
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
  address: optional(300, "Adresse trop longue."),
  city: optional(80, "Ville trop longue."),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, "Pays invalide.")
    .transform((v) => v.toUpperCase()),
  source: z.enum(CUSTOMER_SOURCES, "Origine invalide."),
});

export type CustomerInput = z.input<typeof customerSchema>;
export type CustomerOutput = z.output<typeof customerSchema>;

export const EMPTY_CUSTOMER: CustomerInput = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  country: "SN",
  source: "walk_in",
};

export const customerNoteSchema = z.object({
  customerId: z.uuid(),
  body: z
    .string()
    .trim()
    .min(1, "La note est vide.")
    .max(2000, "Note trop longue (2 000 caractères)."),
});

export const mergeCustomersSchema = z.object({ sourceId: z.uuid(), targetId: z.uuid() });

export const customerListSchema = z.object({
  q: z
    .string()
    .optional()
    .transform((v) => v?.trim().slice(0, 80) || undefined),
  page: z
    .string()
    .optional()
    .transform((v) => {
      const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
      return n >= 1 ? n : 1;
    }),
});
export type CustomerListFilters = z.output<typeof customerListSchema>;
