/** Ventes (section 8) : statuts identiques à l'énumération SQL `sale_status`. */
export const SALE_STATUSES = ["draft", "finalized", "cancelled"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const saleStatusLabels: Record<SaleStatus, string> = {
  draft: "En cours",
  finalized: "Finalisée",
  cancelled: "Annulée",
};

/** Statut du paiement d'une vente (FA-118 à FA-120), déduit des montants encaissés. */
export const PAYMENT_STATES = ["unpaid", "partial", "paid", "overpaid"] as const;
export type SalePaymentState = (typeof PAYMENT_STATES)[number];

export const paymentStateLabels: Record<SalePaymentState, string> = {
  unpaid: "Non payée",
  partial: "Partiellement payée",
  paid: "Soldée",
  overpaid: "Trop-perçu à rembourser",
};

/**
 * `paidMinor` : paiements confirmés nets des remboursements, acompte de la réservation compris,
 * dans la devise de la vente (calculé par la base, vue `sales_overview`).
 */
export function salePaymentState(
  priceMinor: bigint | number | string,
  paidMinor: bigint | number | string,
): SalePaymentState {
  const price = BigInt(priceMinor);
  const paid = BigInt(paidMinor);
  if (paid <= 0n) return "unpaid";
  if (paid < price) return "partial";
  return paid === price ? "paid" : "overpaid";
}

/** Reste à payer, jamais négatif (un trop-perçu se traite par remboursement). */
export function remainingMinor(
  priceMinor: bigint | number | string,
  paidMinor: bigint | number | string,
): bigint {
  const left = BigInt(priceMinor) - BigInt(paidMinor);
  return left > 0n ? left : 0n;
}

/** Devises de vente (section IX). */
export const SALE_CURRENCY_CODES = ["XOF", "EUR"] as const;
export type SaleCurrency = (typeof SALE_CURRENCY_CODES)[number];
