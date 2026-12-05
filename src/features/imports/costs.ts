import type { ExpenseCategory } from "./labels";
import { EXPENSE_CATEGORIES } from "./labels";

/**
 * Coût de revient et marge d'un dossier (FA-102, FA-103), dans la devise de référence. Les
 * conversions sont calculées et figées par la base ; un montant sans conversion n'est pas
 * additionné et rend le total incomplet.
 */

export interface CostInput {
  referenceCurrency: string;
  purchase: {
    amountMinor: bigint | number | null;
    currency: string | null;
    convertedMinor: bigint | number | null;
  };
  expenses: {
    category: ExpenseCategory;
    amountMinor: bigint | number;
    currency: string;
    convertedMinor: bigint | number | null;
  }[];
  proposedMinor: bigint | number | null;
}

export interface CostSummary {
  purchaseMinor: bigint | null;
  byCategory: Record<ExpenseCategory, bigint>;
  expensesMinor: bigint;
  totalMinor: bigint;
  /** Montants saisis dans une autre devise sans taux de conversion. */
  unconverted: number;
  complete: boolean;
  marginMinor: bigint | null;
  /** Marge rapportée au prix proposé, en points de base (1 % = 100). */
  marginRateBp: number | null;
}

function inReference(
  amount: bigint | number,
  currency: string,
  converted: bigint | number | null,
  reference: string,
): bigint | null {
  if (currency === reference) return BigInt(amount);
  return converted === null ? null : BigInt(converted);
}

export function computeImportCosts(input: CostInput): CostSummary {
  let unconverted = 0;
  const ref = input.referenceCurrency;

  let purchaseMinor: bigint | null = null;
  if (input.purchase.amountMinor !== null && input.purchase.currency) {
    purchaseMinor = inReference(
      input.purchase.amountMinor,
      input.purchase.currency,
      input.purchase.convertedMinor,
      ref,
    );
    if (purchaseMinor === null) unconverted += 1;
  }

  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0n])) as Record<
    ExpenseCategory,
    bigint
  >;
  for (const e of input.expenses) {
    const value = inReference(e.amountMinor, e.currency, e.convertedMinor, ref);
    if (value === null) unconverted += 1;
    else byCategory[e.category] += value;
  }
  const expensesMinor = Object.values(byCategory).reduce((a, b) => a + b, 0n);
  const totalMinor = (purchaseMinor ?? 0n) + expensesMinor;
  const complete = unconverted === 0 && purchaseMinor !== null;

  const proposed = input.proposedMinor === null ? null : BigInt(input.proposedMinor);
  const marginMinor = proposed === null ? null : proposed - totalMinor;
  const marginRateBp =
    marginMinor === null || proposed === null || proposed === 0n
      ? null
      : Number((marginMinor * 10_000n) / proposed);

  return {
    purchaseMinor,
    byCategory,
    expensesMinor,
    totalMinor,
    unconverted,
    complete,
    marginMinor,
    marginRateBp,
  };
}
