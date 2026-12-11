import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PartReservationListFilters } from "@/schemas/part-reservation";

import type { PartFulfilment, PartReservationStatus } from "./reservation-labels";

/** Lectures des réservations de pièces (FA-256), avec la session (RLS : personnel). */

export const PART_RESERVATIONS_PAGE_SIZE = 20;

type CustomerRef = {
  id: string;
  reference: string;
  first_name: string;
  last_name: string;
  phone_e164: string;
  email: string | null;
};

type PartRef = {
  id: string;
  reference: string;
  name: string;
  stock_quantity: number;
  publication_status: string;
};

export type PartReservationRow = {
  id: string;
  reference: string;
  status: PartReservationStatus;
  quantity: number;
  fulfilment: PartFulfilment;
  unit_price_minor: number | null;
  delivery_fee_minor: number | null;
  currency_code: string;
  expires_at: string | null;
  created_at: string;
  customer: CustomerRef | null;
  part: PartRef | null;
};

export type PartReservationDetail = PartReservationRow & {
  delivery_address: string | null;
  delivery_city: string | null;
  comment: string | null;
  status_reason: string | null;
  stock_deducted: number;
  terms_accepted_at: string;
  confirmed_at: string | null;
  closed_at: string | null;
};

const LIST_COLUMNS =
  "id, reference, status, quantity, fulfilment, unit_price_minor, delivery_fee_minor, currency_code, expires_at, created_at, customer:customers(id, reference, first_name, last_name, phone_e164, email), part:spare_parts(id, reference, name, stock_quantity, publication_status)";

export async function listPartReservations(
  filters: PartReservationListFilters,
): Promise<{ rows: PartReservationRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("part_reservations").select(LIST_COLUMNS, { count: "exact" });
  if (filters.statut) query = query.eq("status", filters.statut);
  if (filters.q) query = query.ilike("reference", `%${filters.q}%`);
  const from = (filters.page - 1) * PART_RESERVATIONS_PAGE_SIZE;
  const { data, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + PART_RESERVATIONS_PAGE_SIZE - 1)
    .returns<PartReservationRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getPartReservation(id: string): Promise<PartReservationDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("part_reservations")
    .select(
      `${LIST_COLUMNS}, delivery_address, delivery_city, comment, status_reason, stock_deducted, terms_accepted_at, confirmed_at, closed_at`,
    )
    .eq("id", id)
    .maybeSingle<PartReservationDetail>();
  return data ?? null;
}

/** Réservations ouvertes d'une pièce (fiche pièce de l'administration). */
export async function listOpenReservationsForPart(
  partId: string,
): Promise<Pick<PartReservationRow, "id" | "reference" | "status" | "quantity">[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("part_reservations")
    .select("id, reference, status, quantity")
    .eq("spare_part_id", partId)
    .in("status", ["pending", "confirmed"])
    .order("created_at")
    .returns<Pick<PartReservationRow, "id" | "reference" | "status" | "quantity">[]>();
  return data ?? [];
}
