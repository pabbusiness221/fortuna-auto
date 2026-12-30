import { PURCHASE_CURRENCIES, formatMoney } from "@/utils/money";

/** Montant d'un paiement dans sa devise d'origine (décimales de la table `currencies`). */
export function formatPaymentAmount(amountMinor: number | bigint, currency: string): string {
  const format = PURCHASE_CURRENCIES[currency as keyof typeof PURCHASE_CURRENCIES];
  return formatMoney(amountMinor, format ?? { code: currency, decimals: 0 });
}

export type RefundablePayment = {
  amount_minor: number | string;
  status: string;
  refunds: { amount_minor: number | string }[];
};

/** Total déjà remboursé, dans la devise du paiement. */
export function refundedMinor(payment: Pick<RefundablePayment, "refunds">): bigint {
  return payment.refunds.reduce((sum, r) => sum + BigInt(r.amount_minor), 0n);
}

/** Montant encore remboursable (le contrôle définitif est fait par la base, FA-121). */
export function refundableMinor(payment: RefundablePayment): bigint {
  if (payment.status !== "confirmed") return 0n;
  const left = BigInt(payment.amount_minor) - refundedMinor(payment);
  return left > 0n ? left : 0n;
}

/** FA-283 : un paiement remboursé reste « Confirmé » en base ; cette mention le signale. */
export function refundState(payment: RefundablePayment): "partial" | "full" | null {
  if (payment.status !== "confirmed" || refundedMinor(payment) <= 0n) return null;
  return refundableMinor(payment) > 0n ? "partial" : "full";
}

/**
 * Encaissé, net des remboursements, dans la devise de l'opération : même calcul et même arrondi
 * que `private.payment_net_minor` (remboursements convertis au taux figé du paiement).
 */
export function netPaidMinor(
  payment: RefundablePayment & { converted_amount_minor: number | string | null },
): bigint {
  if (payment.status !== "confirmed") return 0n;
  const amount = BigInt(payment.amount_minor);
  const converted = BigInt(payment.converted_amount_minor ?? payment.amount_minor);
  const refunded = (2n * refundedMinor(payment) * converted + amount) / (2n * amount);
  return converted - refunded;
}
