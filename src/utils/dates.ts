/**
 * Dates affichées dans l'administration, toujours à l'heure de Dakar : le rendu serveur ne
 * dépend pas du fuseau de la machine qui l'exécute.
 */

const TIME_ZONE = "Africa/Dakar";

const dateFormat = new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeZone: TIME_ZONE });
const dateTimeFormat = new Intl.DateTimeFormat("fr-SN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: TIME_ZONE,
});

export function formatDate(value: string | Date): string {
  return dateFormat.format(typeof value === "string" ? new Date(value) : value);
}

export function formatDateTime(value: string | Date): string {
  return dateTimeFormat.format(typeof value === "string" ? new Date(value) : value);
}

/** Date du jour à Dakar, au format AAAA-MM-JJ (valeur par défaut des champs date). */
export function todayInDakar(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}
