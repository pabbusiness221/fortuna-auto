/**
 * Affichage des montants (sections 13 et 5, règle « jamais de float »).
 *
 * Les montants sont stockés en ENTIERS dans la plus petite unité de la devise ;
 * le nombre de décimales vient de la table `currencies` (0 pour le XOF, 2 pour l'EUR).
 * La conversion en texte se fait sur des chaînes, sans passer par un nombre flottant.
 */

import { widenSpaces } from "./number";

export interface CurrencyFormat {
  /** Code ISO 4217 (XOF, EUR, USD, AED...). */
  code: string;
  /** Nombre de décimales de la plus petite unité (0 pour XOF, 2 pour EUR). */
  decimals: number;
}

/** Devises de vente retenues (section IX) : XOF et EUR. */
export const SALE_CURRENCIES = {
  XOF: { code: "XOF", decimals: 0 },
  EUR: { code: "EUR", decimals: 2 },
} as const satisfies Record<string, CurrencyFormat>;

/** Devises d'achat (importations, prix d'achat) : identiques à la table `currencies` (⚠ n° 2). */
export const PURCHASE_CURRENCIES = {
  XOF: { code: "XOF", decimals: 0 },
  EUR: { code: "EUR", decimals: 2 },
  USD: { code: "USD", decimals: 2 },
  AED: { code: "AED", decimals: 2 },
} as const satisfies Record<string, CurrencyFormat>;
export type PurchaseCurrency = keyof typeof PURCHASE_CURRENCIES;

/** Convertit un montant entier en chaîne décimale exacte : 1234567n, 2 → "12345.67". */
export function minorToDecimalString(amountMinor: bigint | number, decimals: number): string {
  if (typeof amountMinor === "number" && !Number.isSafeInteger(amountMinor)) {
    throw new Error(`Montant non entier ou hors limites : ${amountMinor}`);
  }
  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new Error(`Nombre de décimales invalide : ${decimals}`);
  }

  const value = BigInt(amountMinor);
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = decimals > 0 ? `.${digits.slice(-decimals)}` : "";
  return `${negative ? "-" : ""}${whole}${fraction}`;
}

/**
 * Formate un montant pour l'affichage en français (Sénégal).
 * Exemple : formatMoney(25_000_000, SALE_CURRENCIES.XOF) → « 25 000 000 F CFA ».
 */
export function formatMoney(amountMinor: bigint | number, currency: CurrencyFormat): string {
  const formatter = new Intl.NumberFormat("fr-SN", {
    style: "currency",
    currency: currency.code,
    minimumFractionDigits: currency.decimals,
    maximumFractionDigits: currency.decimals,
  });
  // Intl accepte une chaîne décimale exacte : aucune perte de précision.
  return widenSpaces(
    formatter.format(
      minorToDecimalString(amountMinor, currency.decimals) as Intl.StringNumericLiteral,
    ),
  );
}

/** Additionne des montants entiers d'une MÊME devise (le contrôle de devise incombe à l'appelant). */
export function sumMinor(amounts: ReadonlyArray<bigint | number>): bigint {
  return amounts.reduce<bigint>((total, amount) => total + BigInt(amount), 0n);
}

/** Montant d'une ligne : prix unitaire entier × quantité entière. */
export function lineTotalMinor(unitMinor: bigint | number, quantity: number): bigint {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error(`Quantité invalide : ${quantity}`);
  }
  return BigInt(unitMinor) * BigInt(quantity);
}

/**
 * Convertit une saisie décimale (« 32 500 000 », « 89 500,50 ») en montant entier dans la plus
 * petite unité, sans passer par un flottant. Retourne `null` si la saisie est invalide, négative
 * ou comporte plus de décimales que la devise n'en admet.
 */
export function decimalStringToMinor(input: string, decimals: number): bigint | null {
  if (!Number.isInteger(decimals) || decimals < 0) return null;
  // \s couvre aussi les espaces insécables (U+00A0, U+202F) produits par Intl.
  const normalized = input.replace(/\s/g, "").replace(",", ".");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(normalized);
  if (!match) return null;
  const [, whole, fraction = ""] = match;
  if (fraction.length > decimals) return null;
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}
