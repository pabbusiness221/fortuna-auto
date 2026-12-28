import { describe, expect, it } from "vitest";

import {
  formatMoney,
  lineTotalMinor,
  minorToDecimalString,
  SALE_CURRENCIES,
  sumMinor,
} from "@/utils/money";
import { formatNumber } from "@/utils/number";

// Espaces insécables produites par Intl : normalisées pour la lisibilité des assertions.
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("minorToDecimalString", () => {
  it.each<[bigint | number, number, string]>([
    [25_000_000, 0, "25000000"],
    [1_234_567, 2, "12345.67"],
    [5, 2, "0.05"],
    [0, 2, "0.00"],
    [-150, 2, "-1.50"],
    [9_007_199_254_740_993n, 2, "90071992547409.93"],
  ])("%s avec %i décimales → %s", (amount, decimals, expected) => {
    expect(minorToDecimalString(amount, decimals)).toBe(expected);
  });

  it("refuse un montant non entier", () => {
    expect(() => minorToDecimalString(12.5, 2)).toThrow();
  });

  it("refuse un nombre de décimales invalide", () => {
    expect(() => minorToDecimalString(100, -1)).toThrow();
  });
});

describe("formatMoney", () => {
  it("formate le franc CFA sans décimale", () => {
    expect(plain(formatMoney(25_000_000, SALE_CURRENCIES.XOF))).toBe("25 000 000 F CFA");
  });

  it("formate l'euro avec deux décimales", () => {
    expect(plain(formatMoney(3_850_050, SALE_CURRENCIES.EUR))).toBe("38 500,50 €");
  });

  it("formate un bigint au-delà de Number.MAX_SAFE_INTEGER sans perte", () => {
    expect(plain(formatMoney(9_007_199_254_740_993n, SALE_CURRENCIES.XOF))).toBe(
      "9 007 199 254 740 993 F CFA",
    );
  });
});

describe("lisibilité des nombres (FA-280)", () => {
  it("sépare les milliers par une espace que la police affiche", () => {
    expect(formatMoney(4_500_000, SALE_CURRENCIES.XOF)).not.toMatch(/\u202f/);
    expect(formatMoney(4_500_000, SALE_CURRENCIES.XOF)).toMatch(/^4\u00a0500\u00a0000/);
    expect(formatNumber(79_000)).toBe("79\u00a0000");
  });
});

describe("sumMinor et lineTotalMinor", () => {
  it("additionne des montants entiers sans flottant", () => {
    expect(sumMinor([10, 20n, 30])).toBe(60n);
    expect(sumMinor([])).toBe(0n);
  });

  it("calcule le montant d'une ligne", () => {
    expect(lineTotalMinor(1_500_000, 2)).toBe(3_000_000n);
  });

  it("refuse une quantité non entière ou négative", () => {
    expect(() => lineTotalMinor(100, 1.5)).toThrow();
    expect(() => lineTotalMinor(100, -1)).toThrow();
  });
});
