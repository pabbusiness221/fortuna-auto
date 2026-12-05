/**
 * Marge estimée d'une vente (FA-123), dans la devise de la vente. Règle de la section 5 : des
 * montants de devises différentes ne s'additionnent jamais sans un taux enregistré. Un coût
 * non convertible est écarté et rend la marge « incomplète ».
 */

export type CostKind = "purchase" | "import" | "expense";

export interface SaleCost {
  kind: CostKind;
  label: string;
  /** Montant dans `currency` (déjà converti au taux figé quand une conversion existe). */
  amountMinor: bigint | number | string;
  currency: string;
  /** Faux si la source elle-même est incomplète (dossier d'importation sans tous ses taux). */
  complete?: boolean;
}

export interface SaleMargin {
  costMinor: bigint;
  marginMinor: bigint;
  /** Marge rapportée au prix de vente, en points de base (1 % = 100). */
  marginRateBp: number | null;
  /** Coûts écartés faute de conversion vers la devise de la vente. */
  unconverted: number;
  /** Faux sans prix d'achat connu, ou si un coût n'a pas pu être converti. */
  complete: boolean;
}

export function computeSaleMargin(
  sale: { priceMinor: bigint | number | string; currency: string },
  costs: readonly SaleCost[],
): SaleMargin {
  let costMinor = 0n;
  let unconverted = 0;
  let sourcesComplete = true;
  for (const c of costs) {
    if (c.currency !== sale.currency) {
      unconverted += 1;
      continue;
    }
    costMinor += BigInt(c.amountMinor);
    if (c.complete === false) sourcesComplete = false;
  }
  const hasPurchase = costs.some((c) => c.kind === "purchase" || c.kind === "import");
  const price = BigInt(sale.priceMinor);
  const marginMinor = price - costMinor;
  return {
    costMinor,
    marginMinor,
    marginRateBp: price === 0n ? null : Number((marginMinor * 10_000n) / price),
    unconverted,
    complete: hasPurchase && unconverted === 0 && sourcesComplete,
  };
}

/**
 * Conversion exacte avec un taux décimal enregistré (« 655.957 »), arrondie à l'unité mineure
 * la plus proche, sans flottant. `inverse` : le montant est dans la devise de cotation.
 */
export function convertWithRate(
  amountMinor: bigint | number | string,
  rate: string,
  fromDecimals: number,
  toDecimals: number,
  inverse = false,
): bigint | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(rate.trim());
  if (!match) return null;
  const [, whole, fraction = ""] = match;
  const rateNum = BigInt(whole + fraction);
  const rateDen = 10n ** BigInt(fraction.length);
  if (rateNum === 0n) return null;
  let num = BigInt(amountMinor) * (inverse ? rateDen : rateNum);
  let den = inverse ? rateNum : rateDen;
  const shift = toDecimals - fromDecimals;
  if (shift >= 0) num *= 10n ** BigInt(shift);
  else den *= 10n ** BigInt(-shift);
  return (num * 2n + den) / (den * 2n);
}
