import { formatMoney, type CurrencyFormat } from "@/utils/money";
import { formatNumber } from "@/utils/number";

/** Commission de courtage (FA-093) : montant fixe ou pourcentage en points de base. */
export type Commission =
  | { type: "fixed"; fixedMinor: bigint | number; currency: CurrencyFormat }
  | { type: "percent"; percentBp: number; currency: CurrencyFormat };

/** « 3,5 % » à partir de 350 points de base. */
export function formatPercentBp(bp: number): string {
  return `${formatNumber(bp / 100, { maximumFractionDigits: 2 })} %`;
}

/** Convertit une saisie « 3,5 » (pourcentage) en points de base ; null si invalide. */
export function percentToBp(input: string): number | null {
  const normalized = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const bp = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return bp >= 1 && bp <= 10_000 ? bp : null;
}

export function commissionLabel(c: Commission): string {
  return c.type === "fixed"
    ? formatMoney(c.fixedMinor, c.currency)
    : `${formatPercentBp(c.percentBp)} du prix de l'opération`;
}

/**
 * Montant de la commission pour un prix donné (même devise), arrondi à l'unité mineure la plus
 * proche, en entiers uniquement.
 */
export function commissionAmountMinor(c: Commission, priceMinor: bigint | number): bigint {
  if (c.type === "fixed") return BigInt(c.fixedMinor);
  const raw = BigInt(priceMinor) * BigInt(c.percentBp);
  return (raw + 5_000n) / 10_000n;
}
