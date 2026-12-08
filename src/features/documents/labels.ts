import type { PaymentMethod } from "@/features/payments/labels";

/** Documents commerciaux (section 4.11) : types identiques à l'énumération SQL `document_kind`. */
export const DOCUMENT_KINDS = [
  "reservation_confirmation",
  "payment_receipt",
  "sales_invoice",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const documentKindLabels: Record<DocumentKind, string> = {
  reservation_confirmation: "Confirmation de réservation",
  payment_receipt: "Reçu de paiement",
  sales_invoice: "Facture",
};

/**
 * Contenu figé à l'émission par `issue_commercial_document` (montants en chaînes : jamais de
 * flottant). Le document s'affiche toujours à partir de ce contenu, jamais des fiches vivantes.
 */
export interface DocumentSnapshot {
  company: {
    name: string;
    slogan: string;
    legal_name: string;
    legal_form: string | null;
    ninea: string;
    rccm: string;
    address: string;
    phone_e164: string;
    /** FA-249 : absent des documents émis avant l'ajout du second numéro. */
    phone_secondary_e164?: string | null;
    email: string | null;
  };
  customer: {
    reference: string;
    name: string;
    phone_e164: string | null;
    email: string | null;
    address: string | null;
  };
  currency: { code: string; decimals: number };
  operation_reference: string;
  lines: { label: string; quantity: number; unit_minor: string }[];
  paid_minor?: string;
  payment_method?: PaymentMethod;
  paid_at?: string;
  external_reference?: string | null;
  converted?: { amount_minor: string; currency_code: string } | null;
  sale_date?: string;
  tax_mention?: string;
  notes?: string | null;
}

/** Lecture défensive d'un contenu JSON : renvoie null s'il manque l'essentiel. */
export function parseSnapshot(value: unknown): DocumentSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const s = value as Partial<DocumentSnapshot>;
  if (!s.company || !s.customer || !s.currency || !Array.isArray(s.lines)) return null;
  if (s.lines.some((l) => !/^\d+$/.test(String(l?.unit_minor ?? "")))) return null;
  return s as DocumentSnapshot;
}
