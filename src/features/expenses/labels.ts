/** Compartiment privé des justificatifs de dépense (chemin « <id de la dépense>/<fichier> »). */
export const EXPENSE_PROOFS_BUCKET = "expense-proofs";

export interface ExpenseAmount {
  amount_minor: number | string;
  currency_code: string;
  converted_amount_minor: number | string | null;
  converted_currency_code: string | null;
  cancelled_at: string | null;
}

/**
 * Totaux par devise (section 5 : jamais d'addition de devises différentes). Une dépense
 * convertie compte dans sa devise de conversion ; une dépense annulée ne compte pas.
 */
export function totalsByCurrency(expenses: readonly ExpenseAmount[]): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const e of expenses) {
    if (e.cancelled_at) continue;
    const converted = e.converted_amount_minor !== null && e.converted_currency_code !== null;
    const code = converted ? e.converted_currency_code! : e.currency_code;
    const amount = BigInt(converted ? e.converted_amount_minor! : e.amount_minor);
    totals.set(code, (totals.get(code) ?? 0n) + amount);
  }
  return totals;
}

/** Premier et dernier jour d'un mois « AAAA-MM ». */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}
