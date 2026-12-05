import { MAX_AGE_RULE } from "./labels";

/** Règles d'importation paramétrées et datées (FA-190) : jamais codées en dur. */

export interface ImportRule {
  id: string;
  code: string;
  label: string;
  value: unknown;
  valid_from: string;
  valid_to: string | null;
  source: string;
  verified_on: string | null;
  notes: string | null;
}

/** Règles en vigueur à la date donnée (AAAA-MM-JJ) : la plus récente par code. */
export function rulesInForce(rules: ImportRule[], day: string): ImportRule[] {
  const current = new Map<string, ImportRule>();
  for (const rule of rules) {
    if (rule.valid_from > day || (rule.valid_to !== null && rule.valid_to < day)) continue;
    const kept = current.get(rule.code);
    if (!kept || rule.valid_from > kept.valid_from) current.set(rule.code, rule);
  }
  return [...current.values()].sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

/** Valeur lisible d'une règle (texte, nombre ou liste). */
export function ruleValueLabel(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Saisie libre → valeur JSON : nombre si la saisie est numérique, sinon texte. */
export function parseRuleValue(input: string): number | string {
  const trimmed = input.trim();
  return /^-?\d+([.,]\d+)?$/.test(trimmed) ? Number(trimmed.replace(",", ".")) : trimmed;
}

/**
 * Avertissement d'âge (FA-190) : l'année minimale recherchée dépasse l'âge maximal en vigueur.
 * Renvoie l'âge maximal dépassé, ou null.
 */
export function ageLimitExceeded(
  rules: ImportRule[],
  day: string,
  yearMin: number | null,
): number | null {
  if (yearMin === null) return null;
  const rule = rulesInForce(rules, day).find((r) => r.code === MAX_AGE_RULE);
  const max = typeof rule?.value === "number" ? rule.value : Number(rule?.value);
  if (!rule || !Number.isFinite(max)) return null;
  const year = Number(day.slice(0, 4));
  return year - yearMin > max ? max : null;
}
