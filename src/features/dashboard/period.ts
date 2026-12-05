/**
 * Période des indicateurs (FA-131) : préréglages ou dates libres, toujours bornées et valides.
 * Les dates sont des chaînes AAAA-MM-JJ (jour de Dakar) : aucun calcul ne dépend du fuseau
 * de la machine.
 */

export const PERIOD_PRESETS = ["mois", "30j", "trimestre", "annee", "perso"] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  mois: "Mois en cours",
  "30j": "30 derniers jours",
  trimestre: "Trimestre en cours",
  annee: "Année en cours",
  perso: "Dates choisies",
};

/** Écart maximal accepté entre deux dates (identique à la fonction SQL dashboard_figures). */
export const MAX_PERIOD_DAYS = 3660;

export interface Period {
  preset: PeriodPreset;
  from: string;
  to: string;
  /** Vrai si des dates libres invalides ont été remplacées par le mois en cours. */
  corrected: boolean;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Jour valide au format AAAA-MM-JJ (refuse le 31 février). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  return fromUtc(toUtc(iso) + days * 86_400_000);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function resolvePeriod(
  params: Record<string, string | string[] | undefined>,
  today: string,
): Period {
  const raw = first(params.periode);
  const preset: PeriodPreset = (PERIOD_PRESETS as readonly string[]).includes(raw ?? "")
    ? (raw as PeriodPreset)
    : "mois";
  const year = today.slice(0, 4);
  const month = +today.slice(5, 7);
  const monthStart = `${today.slice(0, 7)}-01`;

  switch (preset) {
    case "30j":
      return { preset, from: addDays(today, -29), to: today, corrected: false };
    case "trimestre": {
      const startMonth = String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, "0");
      return { preset, from: `${year}-${startMonth}-01`, to: today, corrected: false };
    }
    case "annee":
      return { preset, from: `${year}-01-01`, to: today, corrected: false };
    case "perso": {
      const du = first(params.du);
      const au = first(params.au);
      if (isIsoDate(du) && isIsoDate(au) && du <= au && daysBetween(du, au) <= MAX_PERIOD_DAYS) {
        return { preset, from: du, to: au, corrected: false };
      }
      return { preset: "mois", from: monthStart, to: today, corrected: true };
    }
    default:
      return { preset: "mois", from: monthStart, to: today, corrected: false };
  }
}

/** Mois AAAA-MM couverts par la période, dans l'ordre (axe du graphique mensuel). */
export function monthsOf(from: string, to: string): string[] {
  const months: string[] = [];
  let y = +from.slice(0, 4);
  let m = +from.slice(5, 7);
  const endY = +to.slice(0, 4);
  const endM = +to.slice(5, 7);
  while (y < endY || (y === endY && m <= endM)) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m === 13) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

/** Paramètres d'URL de la période (liens d'export, pagination). */
export function periodQuery(period: Period): string {
  return new URLSearchParams({ periode: "perso", du: period.from, au: period.to }).toString();
}
