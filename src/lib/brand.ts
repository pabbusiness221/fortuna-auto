/**
 * Palette officielle AXIS AUTO (section 1.2, FA-013), pour les usages hors CSS
 * (manifest, couleur de thème, e-mails, documents générés).
 * Doit rester identique aux tokens `--color-brand-*` de src/app/globals.css.
 */
export const brandColors = {
  black: "#111111",
  gold: "#C99A32",
  champagne: "#D8B66A",
  white: "#FFFFFF",
  grayLight: "#F0F2F3",
  grayDark: "#292929",
  goldDeep: "#7D5F1C",
} as const;

export type BrandColor = keyof typeof brandColors;
