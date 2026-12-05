import { z } from "zod";

import { ACTIVITY_ACTIONS, isActivityTable } from "@/features/activity/labels";
import { isIsoDate } from "@/features/dashboard/period";

/** Filtres du journal d'activité (FA-135) : toute valeur inconnue est ignorée. */
export const activityListSchema = z.object({
  table: z
    .string()
    .optional()
    .transform((v) => (v && isActivityTable(v) ? v : undefined)),
  action: z
    .string()
    .optional()
    .transform((v) =>
      (ACTIVITY_ACTIONS as readonly string[]).includes(v ?? "")
        ? (v as (typeof ACTIVITY_ACTIONS)[number])
        : undefined,
    ),
  // Identifiant de la ligne concernée (UUID ou référence technique).
  ligne: z
    .string()
    .optional()
    .transform((v) => {
      const t = v?.trim();
      return t && /^[A-Za-z0-9-]{1,64}$/.test(t) ? t : undefined;
    }),
  du: z
    .string()
    .optional()
    .transform((v) => (isIsoDate(v) ? v : undefined)),
  au: z
    .string()
    .optional()
    .transform((v) => (isIsoDate(v) ? v : undefined)),
  page: z
    .string()
    .optional()
    .transform((v) => {
      const n = v && /^\d{1,4}$/.test(v) ? Number(v) : 1;
      return n >= 1 ? n : 1;
    }),
});
export type ActivityListFilters = z.output<typeof activityListSchema>;
