import "server-only";

import { netPaidMinor } from "@/features/payments/format";
import type { PaymentMethod, PaymentStatus } from "@/features/payments/labels";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ReservationListFilters } from "@/schemas/reservation";

import type { ReservationStatus } from "./labels";

/** Lectures des réservations (section 4.5) : RLS de l'utilisateur, ou rôle anonyme. */

export const RESERVATIONS_PAGE_SIZE = 20;

export type QuoteStatus = "open" | "unavailable" | "not_configured";

export interface ReservationQuote {
  status: QuoteStatus;
  depositMinor: number | null;
  currency: { code: string; decimals: number };
  validityHours: number | null;
}

/**
 * Acompte et disponibilité d'un véhicule publié (FA-079, FA-081), calculés en base. Jamais mis
 * en cache : la disponibilité change dès qu'une réservation est confirmée.
 */
export async function getReservationQuote(vehicleId: string): Promise<ReservationQuote | null> {
  const { data, error } = await createSupabasePublicClient()
    .rpc("reservation_quote", { target_vehicle: vehicleId })
    .maybeSingle<{
      status: QuoteStatus;
      deposit_minor: number | null;
      currency_code: string;
      currency_decimals: number;
      validity_hours: number | null;
    }>();
  if (error || !data) return null;
  return {
    status: data.status,
    depositMinor: data.deposit_minor,
    currency: { code: data.currency_code, decimals: data.currency_decimals },
    validityHours: data.validity_hours,
  };
}

type CustomerRef = {
  id: string;
  reference: string;
  first_name: string;
  last_name: string;
  phone_e164: string;
  email: string | null;
};

export type ReservationRow = {
  id: string;
  reference: string;
  status: ReservationStatus;
  deposit_amount_minor: number;
  currency_code: string;
  vehicle_id: string;
  vehicle_label: string | null;
  vehicle_reference: string | null;
  created_at: string;
  expires_at: string | null;
  payment_due_at: string | null;
  customer: CustomerRef | null;
};

const LIST_COLUMNS =
  "id, reference, status, deposit_amount_minor, currency_code, vehicle_id, vehicle_label, vehicle_reference, created_at, expires_at, payment_due_at, customer:customers(id, reference, first_name, last_name, phone_e164, email)";

export async function listReservations(
  filters: ReservationListFilters,
): Promise<{ rows: ReservationRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("reservations").select(LIST_COLUMNS, { count: "exact" });
  if (filters.statut) query = query.eq("status", filters.statut);
  if (filters.q) {
    query = filters.q.startsWith("VEH-")
      ? query.eq("vehicle_reference", filters.q)
      : query.ilike("reference", `%${filters.q}%`);
  }
  const from = (filters.page - 1) * RESERVATIONS_PAGE_SIZE;
  const { data, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + RESERVATIONS_PAGE_SIZE - 1)
    .returns<ReservationRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export type ReservationPayment = {
  id: string;
  reference: string;
  amount_minor: number;
  currency_code: string;
  /** Contre-valeur dans la devise de la réservation (paiement en devise étrangère, FA-124). */
  converted_amount_minor: number | null;
  method: PaymentMethod;
  status: PaymentStatus;
  paid_at: string;
  refunds: { amount_minor: number; refunded_at: string }[];
};

export type ReservationHistoryEntry = {
  id: number;
  old_status: ReservationStatus | null;
  new_status: ReservationStatus;
  comment: string | null;
  changed_by: string | null;
  changed_at: string;
};

export type ReservationDetail = ReservationRow & {
  comment: string | null;
  terms_accepted_at: string;
  confirmed_at: string | null;
  payments: ReservationPayment[];
  history: (ReservationHistoryEntry & { author: string | null })[];
};

const PAYMENT_COLUMNS =
  "id, reference, amount_minor, currency_code, converted_amount_minor, method, status, paid_at, refunds(amount_minor, refunded_at)";
const HISTORY_COLUMNS = "id, old_status, new_status, comment, changed_by, changed_at";

/**
 * Détail d'une réservation (FA-087) : paiements liés et historique des statuts. Lu avec la
 * session : un client n'obtient que les siennes (RLS), le personnel toutes.
 */
export async function getReservation(
  id: string,
  options: { withAuthors?: boolean } = {},
): Promise<ReservationDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: reservation } = await supabase
    .from("reservations")
    .select(`${LIST_COLUMNS}, comment, terms_accepted_at, confirmed_at`)
    .eq("id", id)
    .maybeSingle<Omit<ReservationDetail, "payments" | "history">>();
  if (!reservation) return null;

  const [payments, refunds, history] = await Promise.all([
    supabase
      .from("payments")
      .select(PAYMENT_COLUMNS)
      .eq("reservation_id", id)
      .order("paid_at", { ascending: false })
      .returns<ReservationPayment[]>(),
    // FA-285 : la table des remboursements est réservée au personnel (motif, auteur). La fonction
    // donne au client le montant et la date des siens.
    supabase
      .rpc("reservation_refunds", { target_reservation: id })
      .returns<{ payment_id: string; amount_minor: number; refunded_at: string }[]>(),
    supabase
      .from("reservation_history")
      .select(HISTORY_COLUMNS)
      .eq("reservation_id", id)
      .order("changed_at")
      .order("id")
      .returns<ReservationHistoryEntry[]>(),
  ]);

  if (refunds.error) console.error("Remboursements de la réservation :", refunds.error.message);
  const refundRows = Array.isArray(refunds.data) ? refunds.data : null;

  // Auteurs des changements : noms du personnel (lisibles par le personnel seulement).
  const authorIds = [
    ...new Set((history.data ?? []).map((h) => h.changed_by).filter((v): v is string => !!v)),
  ];
  const names = new Map<string, string | null>();
  if (options.withAuthors && authorIds.length > 0) {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", authorIds)
      .returns<{ id: string; full_name: string | null }[]>();
    for (const p of data ?? []) names.set(p.id, p.full_name);
  }

  return {
    ...reservation,
    payments: (payments.data ?? []).map((p) => ({
      ...p,
      refunds: refundRows ? refundRows.filter((r) => r.payment_id === p.id) : p.refunds,
    })),
    history: (history.data ?? []).map((h) => ({
      ...h,
      author: h.changed_by ? (names.get(h.changed_by) ?? null) : null,
    })),
  };
}

/**
 * Acompte encaissé : paiements confirmés, nets des remboursements, dans la devise de la
 * réservation (contre-valeur au taux figé pour un paiement en devise étrangère). Le contrôle
 * définitif est fait par la base.
 */
export function confirmedPaidMinor(payments: Parameters<typeof netPaidMinor>[0][]) {
  return payments.reduce((sum, p) => sum + netPaidMinor(p), 0n);
}

/** Part remboursée des paiements confirmés, dans la devise de la réservation (FA-285). */
export function confirmedRefundedMinor(payments: Parameters<typeof confirmedPaidMinor>[0]) {
  const received = payments
    .filter((p) => p.status === "confirmed")
    .reduce((sum, p) => sum + BigInt(p.converted_amount_minor ?? p.amount_minor), 0n);
  return received - confirmedPaidMinor(payments);
}

export interface ReservationSettings {
  depositDefaultXofMinor: number | null;
  depositDefaultEurMinor: number | null;
  validityHours: number | null;
  paymentDelayHours: number | null;
  cancellationTerms: string | null;
  refundTerms: string | null;
  tiers: {
    id: string;
    currency_code: "XOF" | "EUR";
    min_price_minor: number;
    deposit_minor: number;
  }[];
}

/** Paramètres des réservations (FA-079, FA-080), lus par le personnel. */
export async function getReservationSettings(): Promise<ReservationSettings | null> {
  const supabase = await createSupabaseServerClient();
  const [settings, tiers] = await Promise.all([
    supabase
      .from("business_settings")
      .select(
        "deposit_default_xof_minor, deposit_default_eur_minor, reservation_validity_hours, payment_delay_hours, cancellation_terms, refund_terms",
      )
      .maybeSingle<{
        deposit_default_xof_minor: number | null;
        deposit_default_eur_minor: number | null;
        reservation_validity_hours: number | null;
        payment_delay_hours: number | null;
        cancellation_terms: string | null;
        refund_terms: string | null;
      }>(),
    supabase
      .from("deposit_tiers")
      .select("id, currency_code, min_price_minor, deposit_minor")
      .order("currency_code")
      .order("min_price_minor")
      .returns<ReservationSettings["tiers"]>(),
  ]);
  if (!settings.data) return null;
  const s = settings.data;
  return {
    depositDefaultXofMinor: s.deposit_default_xof_minor,
    depositDefaultEurMinor: s.deposit_default_eur_minor,
    validityHours: s.reservation_validity_hours,
    paymentDelayHours: s.payment_delay_hours,
    cancellationTerms: s.cancellation_terms,
    refundTerms: s.refund_terms,
    tiers: tiers.data ?? [],
  };
}
