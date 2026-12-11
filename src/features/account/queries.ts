import "server-only";

import type { BrokerageKind, BrokerageStatus } from "@/features/brokerage/labels";
import type { ImportStatus } from "@/features/imports/labels";
import type { PartFulfilment, PartReservationStatus } from "@/features/parts/reservation-labels";
import type { ReservationRow } from "@/features/reservations/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Lectures de l'espace client (FA-199, FA-201). Toujours avec la session du client : la RLS ne
 * lui renvoie que sa fiche et ses dossiers (FA-202).
 */

export type MyCustomer = {
  id: string;
  reference: string;
  first_name: string;
  last_name: string;
  phone_e164: string;
  email: string | null;
  address: string | null;
  city: string | null;
};

export async function getMyCustomer(userId: string): Promise<MyCustomer | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("customers")
    .select("id, reference, first_name, last_name, phone_e164, email, address, city")
    .eq("profile_id", userId)
    .is("merged_into_id", null)
    .maybeSingle<MyCustomer>();
  return data;
}

export type MyReservation = Omit<ReservationRow, "customer">;

export async function listMyReservations(): Promise<MyReservation[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("reservations")
    .select(
      "id, reference, status, deposit_amount_minor, currency_code, vehicle_id, vehicle_label, vehicle_reference, created_at, expires_at, payment_due_at",
    )
    .order("created_at", { ascending: false })
    .returns<MyReservation[]>();
  return data ?? [];
}

export type MyBrokerageRequest = {
  id: string;
  reference: string;
  kind: BrokerageKind;
  status: BrokerageStatus;
  brand: string | null;
  model: string | null;
  created_at: string;
};

/** FA-200 : demandes de courtage du client (RLS : les siennes et celles des fiches fusionnées). */
export async function listMyBrokerageRequests(): Promise<MyBrokerageRequest[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("brokerage_requests")
    .select("id, reference, kind, status, brand, model, created_at")
    .order("created_at", { ascending: false })
    .returns<MyBrokerageRequest[]>();
  return data ?? [];
}

export type MyImport = {
  id: string;
  reference: string;
  status: ImportStatus;
  requested_brand: string | null;
  requested_model: string | null;
  updated_at: string;
};

/** FA-200 : dossiers d'importation du client, sans aucun coût interne. */
export async function listMyImports(): Promise<MyImport[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("imports")
    .select("id, reference, status, requested_brand, requested_model, updated_at")
    .order("updated_at", { ascending: false })
    .returns<MyImport[]>();
  return data ?? [];
}

/**
 * FA-258 : réservations de pièces du client. La pièce est lue dans l'instantané de la
 * réservation (`part_label`) : le client n'a pas accès à la table des pièces.
 */
export type MyPartReservation = {
  id: string;
  reference: string;
  status: PartReservationStatus;
  part_label: string;
  part_reference: string;
  quantity: number;
  fulfilment: PartFulfilment;
  delivery_address: string | null;
  delivery_city: string | null;
  comment: string | null;
  unit_price_minor: number | null;
  delivery_fee_minor: number | null;
  currency_code: string;
  expires_at: string | null;
  status_reason: string | null;
  confirmed_at: string | null;
  closed_at: string | null;
  created_at: string;
};

const MY_PART_RESERVATION_COLUMNS =
  "id, reference, status, part_label, part_reference, quantity, fulfilment, delivery_address, delivery_city, comment, unit_price_minor, delivery_fee_minor, currency_code, expires_at, status_reason, confirmed_at, closed_at, created_at";

export async function listMyPartReservations(): Promise<MyPartReservation[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("part_reservations")
    .select(MY_PART_RESERVATION_COLUMNS)
    .order("created_at", { ascending: false })
    .returns<MyPartReservation[]>();
  return data ?? [];
}

/** RLS : `null` pour la réservation d'un autre client. */
export async function getMyPartReservation(id: string): Promise<MyPartReservation | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("part_reservations")
    .select(MY_PART_RESERVATION_COLUMNS)
    .eq("id", id)
    .maybeSingle<MyPartReservation>();
  return data;
}
