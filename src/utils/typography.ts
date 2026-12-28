/**
 * Ponctuation française : l'espace placée avant « : ; ? ! » et à l'intérieur des guillemets ne doit
 * pas permettre un retour à la ligne, sinon une ligne commence par le signe seul (FA-280).
 */
export function frenchSpaces(text: string): string {
  return text.replace(/ (?=[:;?!»])/g, "\u00a0").replace(/« /g, "«\u00a0");
}
