import { toE164 } from "@/utils/phone";

/**
 * Recherche et doublons des fiches clients (FA-109, FA-110) : logique pure.
 */

export type CustomerSearchPlan =
  | { kind: "phone"; value: string }
  | { kind: "reference"; value: string }
  | { kind: "words"; words: string[] };

/**
 * Traduit la saisie en recherche : numéro de téléphone (normalisé E.164), référence
 * (CLI-2026-00001) ou mots cherchés dans le nom, le prénom et l'e-mail. Les caractères
 * réservés des filtres PostgREST (virgule, parenthèses, jokers) sont retirés.
 */
export function customerSearchPlan(q: string | undefined): CustomerSearchPlan | null {
  const input = q?.trim();
  if (!input) return null;
  if (/^CLI-\d{4}-\d{5}$/i.test(input)) return { kind: "reference", value: input.toUpperCase() };
  if (/^[+\d][\d\s.-]{6,}$/.test(input)) {
    const phone = toE164(input);
    if (phone) return { kind: "phone", value: phone };
  }
  const words = input
    .replace(/[^\p{L}\p{N}@.'-]+/gu, " ")
    .split(" ")
    .map((w) => w.trim())
    .filter((w) => w.length >= 2)
    .slice(0, 4);
  return words.length > 0 ? { kind: "words", words } : null;
}

/** Filtre `or` PostgREST d'un mot : il doit apparaître dans au moins un champ. */
export function wordFilter(word: string): string {
  const pattern = `*${word}*`;
  return ["first_name", "last_name", "email"].map((c) => `${c}.ilike.${pattern}`).join(",");
}

export interface DuplicateCandidate {
  id: string;
  phone_e164: string;
  email: string | null;
}

/** Motifs de doublon (section 7) : même téléphone normalisé ou même e-mail. */
export function duplicateReasons(
  candidate: { phone: string; email: string | null },
  other: DuplicateCandidate,
): ("téléphone" | "e-mail")[] {
  const reasons: ("téléphone" | "e-mail")[] = [];
  if (other.phone_e164 === candidate.phone) reasons.push("téléphone");
  if (
    candidate.email &&
    other.email &&
    other.email.toLowerCase() === candidate.email.toLowerCase()
  ) {
    reasons.push("e-mail");
  }
  return reasons;
}
