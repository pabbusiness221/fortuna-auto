import { z } from "zod";

import {
  BROKERAGE_KINDS,
  BROKERAGE_STATUSES,
  MESSAGE_CHANNELS,
  MESSAGE_DIRECTIONS,
} from "@/features/brokerage/labels";
import { FUEL_TYPES, TRANSMISSIONS, VEHICLE_CONDITIONS } from "@/features/vehicles/status";
import { toE164 } from "@/utils/phone";

/** Courtage (section 4.6, FA-089 à FA-095) : mêmes limites que les fonctions SQL. */

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (values as readonly string[]).includes(v), message)
    .transform((v) => (v === "" ? null : (v as T[number])));

const year = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{4}$/.test(v) && Number(v) >= 1950 && Number(v) <= 2100), {
    message: "Année sur 4 chiffres, ex. 2019.",
  })
  .transform((v) => (v === "" ? null : Number(v)));

/** Critères de recherche (formulaire public et saisie de l'équipe). */
export const brokerageCriteriaSchema = z
  .object({
    kind: z.enum(BROKERAGE_KINDS, "Type de demande invalide."),
    brand: optionalText(80, "Marque trop longue."),
    model: optionalText(80, "Modèle trop long."),
    yearMin: year,
    yearMax: year,
    budget: z.string().trim().max(20, "Budget invalide."),
    budgetCurrency: z.enum(["XOF", "EUR"], "Devise invalide."),
    condition: optionalEnum(VEHICLE_CONDITIONS, "État invalide."),
    fuel: optionalEnum(FUEL_TYPES, "Carburant invalide."),
    transmission: optionalEnum(TRANSMISSIONS, "Transmission invalide."),
    originCountry: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "Pays invalide.")
      .transform((v) => (v === "" ? null : v)),
    comments: optionalText(2000, "Commentaire trop long (2 000 caractères au plus)."),
  })
  .refine((v) => v.brand !== null || v.comments !== null, {
    message: "Indiquez au moins la marque souhaitée ou décrivez votre recherche.",
    path: ["brand"],
  })
  .refine((v) => v.yearMin === null || v.yearMax === null || v.yearMax >= v.yearMin, {
    message: "L'année maximale doit suivre l'année minimale.",
    path: ["yearMax"],
  });
export type BrokerageCriteriaInput = z.input<typeof brokerageCriteriaSchema>;
export type BrokerageCriteria = z.output<typeof brokerageCriteriaSchema>;

export const EMPTY_CRITERIA: BrokerageCriteriaInput = {
  kind: "search",
  brand: "",
  model: "",
  yearMin: "",
  yearMax: "",
  budget: "",
  budgetCurrency: "XOF",
  condition: "",
  fuel: "",
  transmission: "",
  originCountry: "",
  comments: "",
};

/** Formulaire public (FA-089) : identité, contact, critères et anti-spam. */
export const brokerageRequestSchema = z.object({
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
  criteria: brokerageCriteriaSchema,
  website: z.string().max(200),
  elapsedMs: z.number().int().nonnegative(),
  captchaToken: z.string().max(2048),
});
export type BrokerageRequestInput = z.input<typeof brokerageRequestSchema>;

export const CUSTOMER_REFERENCE = /^CLI-\d{4}-\d{5}$/;
export const VEHICLE_REFERENCE = /^VEH-\d{4}-\d{5}$/;

const reference = (pattern: RegExp, message: string) =>
  z.string().trim().toUpperCase().regex(pattern, message);

export const staffBrokerageSchema = z.object({
  customerReference: reference(
    CUSTOMER_REFERENCE,
    "Référence client attendue, ex. CLI-2026-00001.",
  ),
  criteria: brokerageCriteriaSchema,
});
export type StaffBrokerageInput = z.input<typeof staffBrokerageSchema>;

export const brokerageStatusSchema = z
  .object({
    requestId: z.uuid(),
    status: z.enum(
      ["in_progress", "proposal_sent", "negotiating", "accepted", "refused", "cancelled"],
      "Statut invalide.",
    ),
    comment: optionalText(500, "Commentaire trop long (500 caractères au plus)."),
  })
  .refine((v) => !["refused", "cancelled"].includes(v.status) || v.comment !== null, {
    message: "Indiquez le motif.",
    path: ["comment"],
  });

export const assignSchema = z.object({
  requestId: z.uuid(),
  assigneeId: z.union([z.uuid(), z.literal("")]).transform((v) => (v === "" ? null : v)),
});

export const commissionSchema = z
  .object({
    requestId: z.uuid(),
    type: z.enum(["", "fixed", "percent"], "Type de commission invalide."),
    amount: z.string().trim().max(20, "Montant invalide."),
    percent: z.string().trim().max(8, "Pourcentage invalide."),
    currency: z.enum(["XOF", "EUR"], "Devise invalide."),
  })
  .refine((v) => v.type !== "fixed" || v.amount !== "", {
    message: "Indiquez le montant.",
    path: ["amount"],
  })
  .refine((v) => v.type !== "percent" || v.percent !== "", {
    message: "Indiquez le pourcentage.",
    path: ["percent"],
  });
export type CommissionInput = z.input<typeof commissionSchema>;

export const proposalSchema = z.object({
  requestId: z.uuid(),
  description: z
    .string()
    .trim()
    .min(3, "Décrivez la proposition.")
    .max(2000, "Description trop longue."),
  price: z.string().trim().max(20, "Prix invalide."),
  currency: z.enum(["XOF", "EUR"], "Devise invalide."),
  vehicleReference: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (v) => v === "" || VEHICLE_REFERENCE.test(v),
      "Référence véhicule attendue, ex. VEH-2026-00001.",
    )
    .transform((v) => (v === "" ? null : v)),
});
export type ProposalInput = z.input<typeof proposalSchema>;

export const answerProposalSchema = z.object({ proposalId: z.uuid(), accepted: z.boolean() });

export const exchangeSchema = z.object({
  requestId: z.uuid(),
  channel: z.enum(MESSAGE_CHANNELS, "Canal invalide."),
  direction: z.enum(MESSAGE_DIRECTIONS, "Sens invalide."),
  body: z.string().trim().min(1, "Résumez l'échange.").max(4000, "Texte trop long."),
});
export type ExchangeInput = z.input<typeof exchangeSchema>;

export const convertReservationSchema = z.object({
  requestId: z.uuid(),
  vehicleReference: reference(
    VEHICLE_REFERENCE,
    "Référence véhicule attendue, ex. VEH-2026-00001.",
  ),
});

export const brokerageListSchema = z.object({
  statut: z
    .string()
    .optional()
    .transform((v) =>
      (BROKERAGE_STATUSES as readonly string[]).includes(v ?? "")
        ? (v as (typeof BROKERAGE_STATUSES)[number])
        : undefined,
    ),
  q: z
    .string()
    .optional()
    .transform((v) => {
      const t = v?.trim().toUpperCase();
      return t && /^[A-Z0-9-]{3,20}$/.test(t) ? t : undefined;
    }),
  type: z
    .string()
    .optional()
    .transform((v) =>
      (BROKERAGE_KINDS as readonly string[]).includes(v ?? "")
        ? (v as (typeof BROKERAGE_KINDS)[number])
        : undefined,
    ),
  moi: z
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
export type BrokerageListFilters = z.output<typeof brokerageListSchema>;
