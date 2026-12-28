/**
 * Affichage des nombres en français (Sénégal).
 *
 * Intl sépare les milliers par une espace fine insécable (U+202F). Archivo, la police du site, la
 * dessine presque invisible : « 4 500 000 » se lisait « 4500000 ». Elle est remplacée par l'espace
 * insécable normale (U+00A0), qui empêche aussi le nombre de se couper en fin de ligne (FA-280).
 */
export function widenSpaces(text: string): string {
  return text.replace(/\u202f/g, "\u00a0");
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return widenSpaces(new Intl.NumberFormat("fr-SN", options).format(value));
}
