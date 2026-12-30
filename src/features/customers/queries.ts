import "server-only";

import type { PaymentMethod, PaymentStatus } from "@/features/payments/labels";
import type { ReservationStatus } from "@/features/reservations/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CustomerListFilters, CustomerSource } from "@/schemas/customer";

import { customerSearchPlan, duplicateReasons, wordFilter } from "./search";

/**
 * Lectures des fiches clients (FA-107 à FA-114), avec le client de l'utilisateur : la RLS
 * limite la lecture au personnel (et au client pour sa propre fiche).
 */

export const CUSTOMERS_PAGE_SIZE = 20;

export type CustomerRow = {
  id: string;
  reference: string;
  first_name: string;
  last_name: string;
  phone_e164: string;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string;
  source: CustomerSource;
  profile_id: string | null;
  merged_into_id: string | null;
  merged_at: string | null;
  created_at: string;
};

const COLUMNS =
  "id, reference, first_name, last_name, phone_e164, email, address, city, country, source, profile_id, merged_into_id, merged_at, created_at";

export async function listCustomers(
  filters: CustomerListFilters,
): Promise<{ rows: CustomerRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("customers")
    .select(COLUMNS, { count: "exact" })
    .is("merged_into_id", null);

  const plan = customerSearchPlan(filters.q);
  if (plan?.kind === "phone") query = query.eq("phone_e164", plan.value);
  else if (plan?.kind === "reference") query = query.eq("reference", plan.value);
  else if (plan?.kind === "words") for (const w of plan.words) query = query.or(wordFilter(w));

  const from = (filters.page - 1) * CUSTOMERS_PAGE_SIZE;
  const { data, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + CUSTOMERS_PAGE_SIZE - 1)
    .returns<CustomerRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export interface DuplicateMatch {
  id: string;
  reference: string;
  name: string;
  reasons: ("téléphone" | "e-mail")[];
}

/** Fiches actives partageant le téléphone ou l'e-mail (FA-110). */
export async function findDuplicates(
  candidate: { phone: string; email: string | null },
  excludeIds: string[] = [],
): Promise<DuplicateMatch[]> {
  const supabase = await createSupabaseServerClient();
  const filters = [`phone_e164.eq.${candidate.phone}`];
  // L'e-mail est validé (aucune virgule ni parenthèse) : sûr dans le filtre `or`.
  if (candidate.email) filters.push(`email.ilike.${candidate.email}`);
  const { data } = await supabase
    .from("customers")
    .select("id, reference, first_name, last_name, phone_e164, email")
    .is("merged_into_id", null)
    .or(filters.join(","))
    .limit(10)
    .returns<
      Pick<CustomerRow, "id" | "reference" | "first_name" | "last_name" | "phone_e164" | "email">[]
    >();

  return (data ?? [])
    .filter((c) => !excludeIds.includes(c.id))
    .map((c) => ({
      id: c.id,
      reference: c.reference,
      name: `${c.first_name} ${c.last_name}`,
      reasons: duplicateReasons(candidate, c),
    }))
    .filter((d) => d.reasons.length > 0);
}

export type CustomerReservation = {
  id: string;
  reference: string;
  status: ReservationStatus;
  deposit_amount_minor: number;
  currency_code: "XOF" | "EUR";
  created_at: string;
  vehicle: VehicleLabel | null;
};
export type CustomerSale = {
  id: string;
  reference: string;
  status: string;
  sale_price_minor: number;
  currency_code: "XOF" | "EUR";
  sale_date: string;
  vehicle: VehicleLabel | null;
};
export type CustomerPayment = {
  id: string;
  reference: string;
  amount_minor: number;
  currency_code: string;
  method: PaymentMethod;
  status: PaymentStatus;
  paid_at: string;
  refunds: { amount_minor: number }[];
};
export type CustomerMessage = {
  id: string;
  channel: string;
  direction: string;
  subject: string | null;
  body: string;
  handled_at: string | null;
  created_at: string;
};
export type CustomerNote = {
  id: string;
  body: string;
  created_at: string;
  author: { full_name: string | null } | null;
};
type VehicleLabel = {
  reference: string;
  version: string | null;
  year: number;
  brand: { name: string } | null;
  model: { name: string } | null;
};

export interface CustomerFile {
  customer: CustomerRow;
  /** Fiche principale si celle-ci a été fusionnée. */
  mergedInto: Pick<CustomerRow, "id" | "reference" | "first_name" | "last_name"> | null;
  /** Fiches absorbées par celle-ci (leur historique est regroupé ici). */
  absorbed: Pick<CustomerRow, "id" | "reference" | "merged_at">[];
  reservations: CustomerReservation[];
  sales: CustomerSale[];
  payments: CustomerPayment[];
  messages: CustomerMessage[];
  notes: CustomerNote[];
}

const VEHICLE_EMBED =
  "vehicle:vehicles(reference, version, year, brand:brands(name), model:vehicle_models(name))";

/** Fiche complète (FA-111 à FA-114), historique des fiches fusionnées compris (FA-191). */
export async function getCustomerFile(id: string): Promise<CustomerFile | null> {
  const supabase = await createSupabaseServerClient();
  const { data: customer } = await supabase
    .from("customers")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle<CustomerRow>();
  if (!customer) return null;

  const [mergedInto, absorbed] = await Promise.all([
    customer.merged_into_id
      ? supabase
          .from("customers")
          .select("id, reference, first_name, last_name")
          .eq("id", customer.merged_into_id)
          .maybeSingle<CustomerFile["mergedInto"]>()
      : Promise.resolve({ data: null }),
    supabase
      .from("customers")
      .select("id, reference, merged_at")
      .eq("merged_into_id", id)
      .order("merged_at")
      .returns<CustomerFile["absorbed"]>(),
  ]);
  const ids = [id, ...(absorbed.data ?? []).map((c) => c.id)];

  const [reservations, sales, messages, notes] = await Promise.all([
    supabase
      .from("reservations")
      .select(
        `id, reference, status, deposit_amount_minor, currency_code, created_at, ${VEHICLE_EMBED}`,
      )
      .in("customer_id", ids)
      .order("created_at", { ascending: false })
      .returns<CustomerReservation[]>(),
    supabase
      .from("sales")
      .select(`id, reference, status, sale_price_minor, currency_code, sale_date, ${VEHICLE_EMBED}`)
      .in("customer_id", ids)
      .order("sale_date", { ascending: false })
      .returns<CustomerSale[]>(),
    supabase
      .from("messages")
      .select("id, channel, direction, subject, body, handled_at, created_at")
      .in("customer_id", ids)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<CustomerMessage[]>(),
    supabase
      .from("customer_notes")
      .select("id, body, created_at, author:profiles(full_name)")
      .in("customer_id", ids)
      .order("created_at", { ascending: false })
      .returns<CustomerNote[]>(),
  ]);

  const reservationIds = (reservations.data ?? []).map((r) => r.id);
  const saleIds = (sales.data ?? []).map((s) => s.id);
  const operations = [
    ...(reservationIds.length ? [`reservation_id.in.(${reservationIds.join(",")})`] : []),
    ...(saleIds.length ? [`sale_id.in.(${saleIds.join(",")})`] : []),
  ];
  const payments = operations.length
    ? await supabase
        .from("payments")
        .select(
          "id, reference, amount_minor, currency_code, method, status, paid_at, refunds(amount_minor)",
        )
        .or(operations.join(","))
        .order("paid_at", { ascending: false })
        .returns<CustomerPayment[]>()
    : { data: [] };

  return {
    customer,
    mergedInto: mergedInto.data ?? null,
    absorbed: absorbed.data ?? [],
    reservations: reservations.data ?? [],
    sales: sales.data ?? [],
    payments: payments.data ?? [],
    messages: messages.data ?? [],
    notes: notes.data ?? [],
  };
}

export function vehicleLabel(v: VehicleLabel | null): string {
  if (!v) return "Véhicule";
  return [v.brand?.name, v.model?.name, v.version, v.year].filter(Boolean).join(" ");
}
