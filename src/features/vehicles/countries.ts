/**
 * Pays de provenance proposés dans les formulaires (code ISO 3166-1 alpha-2, domaine
 * `country_code`). Liste courte des origines fréquentes ; libellés produits par Intl.
 */
export const ORIGIN_COUNTRIES = [
  "SN",
  "FR",
  "BE",
  "DE",
  "ES",
  "IT",
  "NL",
  "PT",
  "GB",
  "CH",
  "US",
  "CA",
  "AE",
  "SA",
  "QA",
  "JP",
  "KR",
  "CN",
  "MA",
  "CI",
  "GM",
  "ML",
  "MR",
  "GN",
] as const;

const names = new Intl.DisplayNames(["fr"], { type: "region" });

export function countryLabel(code: string): string {
  return names.of(code) ?? code;
}
