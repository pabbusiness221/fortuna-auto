import { z } from "zod";

/**
 * Données de l'entreprise utiles au référencement (FA-209) : ville, coordonnées GPS, horaires
 * structurés et réseaux sociaux. Toutes facultatives : une donnée absente est omise, jamais
 * remplacée par une valeur inventée.
 */

/** Jours de la semaine, dans l'ordre et au format schema.org (`dayOfWeek`). */
export const WEEK_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export const WEEK_DAY_LABELS: Record<WeekDay, string> = {
  Monday: "Lundi",
  Tuesday: "Mardi",
  Wednesday: "Mercredi",
  Thursday: "Jeudi",
  Friday: "Vendredi",
  Saturday: "Samedi",
  Sunday: "Dimanche",
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Une plage d'ouverture d'un jour, heures au format 24 h (« 08:30 »). */
export const openingSlotSchema = z
  .object({
    day: z.enum(WEEK_DAYS),
    opens: z.string().regex(TIME, "Heure d'ouverture invalide (ex. 08:30)."),
    closes: z.string().regex(TIME, "Heure de fermeture invalide (ex. 18:00)."),
  })
  .refine((s) => s.opens < s.closes, {
    message: "L'heure de fermeture doit suivre l'heure d'ouverture.",
  });
export type OpeningSlot = z.infer<typeof openingSlotSchema>;

/** Horaires de la semaine : au plus une plage par jour, triés du lundi au dimanche. */
export const openingHoursSpecSchema = z
  .array(openingSlotSchema)
  .max(WEEK_DAYS.length)
  .refine((slots) => new Set(slots.map((s) => s.day)).size === slots.length, {
    message: "Un jour ne peut avoir qu'une seule plage horaire.",
  })
  .transform((slots) =>
    [...slots].sort((a, b) => WEEK_DAYS.indexOf(a.day) - WEEK_DAYS.indexOf(b.day)),
  );

/** Lit les horaires stockés en base (jsonb) ; une valeur illisible ou vide vaut `null`. */
export function parseOpeningHoursSpec(value: unknown): OpeningSlot[] | null {
  const parsed = openingHoursSpecSchema.safeParse(value);
  return parsed.success && parsed.data.length > 0 ? parsed.data : null;
}

/** Réseaux sociaux affichables, dans l'ordre du pied de page. */
export const SOCIAL_NETWORKS = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "youtube", label: "YouTube" },
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]["key"];
export type SocialLinks = Record<SocialNetwork, string | null>;

/** Liens renseignés seulement, dans l'ordre d'affichage. */
export function filledSocialLinks(
  links: SocialLinks,
): { key: SocialNetwork; label: string; url: string }[] {
  return SOCIAL_NETWORKS.flatMap((n) => {
    const url = links[n.key];
    return url ? [{ key: n.key, label: n.label, url }] : [];
  });
}

/** Lit une coordonnée numérique venue de la base (numeric rendu en texte ou en nombre). */
export function toCoordinate(value: number | string | null): number | null {
  if (value === null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}
