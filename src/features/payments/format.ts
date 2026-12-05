import { PURCHASE_CURRENCIES, formatMoney } from "@/utils/money";

/** Montant d'un paiement dans sa devise d'origine (décimales de la table `currencies`). */
export function formatPaymentAmount(amountMinor: number | bigint, currency: string): string {
  const format = PURCHASE_CURRENCIES[currency as keyof typeof PURCHASE_CURRENCIES];
  return formatMoney(amountMinor, format ?? { code: currency, decimals: 0 });
}

/** Montant encore remboursable (le contrôle définitif est fait par la base, FA-121). */
export function refundableMinor(payment: {
  amount_minor: number | string;
  status: string;
  refunds: { amount_minor: number | string }[];
}): bigint {
  if (payment.status !== "confirmed") return 0n;
  const refunded = payment.refunds.reduce((sum, r) => sum + BigInt(r.amount_minor), 0n);
  const left = BigInt(payment.amount_minor) - refunded;
  return left > 0n ? left : 0n;
}
