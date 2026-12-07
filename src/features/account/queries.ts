import "server-only";

import type { BrokerageKind, BrokerageStatus } from "@/features/brokerage/labels";
import type { ImportStatus } from "@/features/imports/labels";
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
