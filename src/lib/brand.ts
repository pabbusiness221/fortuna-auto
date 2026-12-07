/**
 * Palette officielle FORTUNA AUTO (section 1.2, FA-013), pour les usages hors CSS
 * (manifest, couleur de thème, e-mails, documents générés).
 * Doit rester identique aux tokens `--color-brand-*` de src/app/globals.css.
 */
export const brandColors = {
  black: "#111111",
  gold: "#D3AC41",
  champagne: "#E3C566",
  white: "#FFFFFF",
  grayLight: "#F4F3F0",
  grayDark: "#292929",
  goldDeep: "#8A6000",
} as const;

export type BrandColor = keyof typeof brandColors;
