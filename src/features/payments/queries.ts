import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PaymentListFilters } from "@/schemas/payment";

import type { PaymentMethod, PaymentStatus } from "./labels";

/** Lectures des paiements et remboursements (section 9), soumises à la RLS. */

export const PAYMENTS_PAGE_SIZE = 20;

type CustomerRef = { id: string; reference: string; first_name: string; last_name: string };
type Operation = {
  id: string;
  reference: string;
  currency_code: string;
  customer: CustomerRef | null;
};

export type PaymentRow = {
  id: string;
  reference: string;
  amount_minor: number;
  currency_code: string;
  converted_amount_minor: number | null;
  method: PaymentMethod;
  status: PaymentStatus;
  paid_at: string;
  recorded_at: string;
  external_reference: string | null;
  reservation: Operation | null;
  sale: Operation | null;
  refunds: { amount_minor: number }[];
};

const OPERATION =
  "id, reference, currency_code, customer:customers(id, reference, first_name, last_name)";
const LIST_COLUMNS = `id, reference, amount_minor, currency_code, converted_amount_minor, method, status, paid_at, recorded_at, external_reference, reservation:reservations(${OPERATION}), sale:sales(${OPERATION})`;

export async function listPayments(
  filters: PaymentListFilters,
): Promise<{ rows: PaymentRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("payments")
    .select(`${LIST_COLUMNS}, refunds(amount_minor)`, { count: "exact" });
  if (filters.statut) query = query.eq("status", filters.statut);
  if (filters.q) query = query.ilike("reference", `%${filters.q}%`);
  const from = (filters.page - 1) * PAYMENTS_PAGE_SIZE;
  const { data, count } = await query
    .order("recorded_at", { ascending: false })
    .order("id")
    .range(from, from + PAYMENTS_PAGE_SIZE - 1)
    .returns<PaymentRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export type RefundRow = {
  id: string;
  reference: string;
  amount_minor: number;
  currency_code: string;
  reason: string;
  method: PaymentMethod;
  refunded_at: string;
  validator: { full_name: string | null } | null;
};

export type PaymentDetail = Omit<PaymentRow, "refunds"> & {
  proof_path: string | null;
  notes: string | null;
  rejected_reason: string | null;
  confirmed_at: string | null;
  recorder: { full_name: string | null } | null;
  confirmer: { full_name: string | null } | null;
  refunds: RefundRow[];
};

export async function getPayment(id: string): Promise<PaymentDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("payments")
    .select(
      `${LIST_COLUMNS}, proof_path, notes, rejected_reason, confirmed_at,
       recorder:profiles!payments_recorded_by_fkey(full_name),
       confirmer:profiles!payments_confirmed_by_fkey(full_name),
       refunds(id, reference, amount_minor, currency_code, reason, method, refunded_at, validator:profiles(full_name))`,
    )
    .eq("id", id)
    .maybeSingle<PaymentDetail>();
  return data;
}
