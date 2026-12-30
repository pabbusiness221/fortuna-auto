/** Moyens et statuts de paiement (section 9), identiques aux énumérations SQL. */
export const PAYMENT_METHODS = ["cash", "bank_transfer", "wave", "orange_money", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  cash: "Espèces",
  bank_transfer: "Virement bancaire",
  wave: "Wave",
  orange_money: "Orange Money",
  other: "Autre moyen autorisé",
};

export const PAYMENT_STATUSES = ["pending", "confirmed", "rejected"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  rejected: "Rejeté",
};

export const refundStateLabels = { partial: "Remboursé en partie", full: "Remboursé" } as const;

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === "string" && (PAYMENT_METHODS as readonly string[]).includes(value);
}

/** Compartiment privé des justificatifs de paiement (chemin « <id du paiement>/<fichier> »). */
export const PAYMENT_PROOFS_BUCKET = "payment-proofs";
