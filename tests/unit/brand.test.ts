import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { brandColors, type BrandColor } from "@/lib/brand";

// Règles de contraste de la charte (FA-013, docs/charte-graphique.md) : WCAG 2.2.
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: BrandColor, b: BrandColor): number {
  const [hi, lo] = [luminance(brandColors[a]), luminance(brandColors[b])].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("palette de marque", () => {
  it("est identique aux tokens CSS", () => {
    const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();
    const tokens: Record<BrandColor, string> = {
      black: "black",
      gold: "gold",
      champagne: "champagne",
      white: "white",
      grayLight: "gray-light",
      grayDark: "gray-dark",
      goldDeep: "gold-deep",
    };
    for (const [key, token] of Object.entries(tokens)) {
      expect(css).toContain(
        `--color-brand-${token}: ${brandColors[key as BrandColor].toLowerCase()};`,
      );
    }
  });

  // Combinaisons autorisées pour du texte courant (AA : 4,5:1).
  it.each<[BrandColor, BrandColor]>([
    ["grayDark", "white"],
    ["grayDark", "grayLight"],
    ["white", "black"],
    ["gold", "black"],
    ["champagne", "black"],
    ["black", "champagne"],
    ["goldDeep", "white"],
    ["goldDeep", "grayLight"],
  ])("texte %s sur fond %s : contraste AA", (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it("interdit l'or principal en texte sur fond blanc", () => {
    expect(contrast("gold", "white")).toBeLessThan(4.5);
  });
});
