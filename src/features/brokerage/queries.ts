import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BrokerageListFilters } from "@/schemas/brokerage";

import type {
  BrokerageKind,
  BrokerageStatus,
  CommissionType,
  ExchangeChannel,
  ExchangeDirection,
  ProposalStatus,
} from "./labels";

/** Lectures du courtage (section 4.6) : RLS de l'utilisateur (personnel ou client). */

export const BROKERAGE_PAGE_SIZE = 20;

type CustomerRef = {
  id: string;
  reference: string;
  first_name: string;
  last_name: string;
  phone_e164: string;
  email: string | null;
};

export type BrokerageRow = {
  id: string;
  reference: string;
  kind: BrokerageKind;
  status: BrokerageStatus;
  brand: string | null;
  model: string | null;
  year_min: number | null;
  year_max: number | null;
  budget_minor: number | null;
  budget_currency: string | null;
  assigned_to: string | null;
  created_at: string;
  customer: CustomerRef | null;
};

const LIST_COLUMNS =
  "id, reference, kind, status, brand, model, year_min, year_max, budget_minor, budget_currency, assigned_to, created_at, customer:customers(id, reference, first_name, last_name, phone_e164, email)";

export async function listBrokerageRequests(
  filters: BrokerageListFilters,
  currentUserId: string,
): Promise<{ rows: BrokerageRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("brokerage_requests").select(LIST_COLUMNS, { count: "exact" });
  if (filters.statut) query = query.eq("status", filters.statut);
  if (filters.type) query = query.eq("kind", filters.type);
  if (filters.q) query = query.ilike("reference", `%${filters.q}%`);
  if (filters.moi) query = query.eq("assigned_to", currentUserId);
  const from = (filters.page - 1) * BROKERAGE_PAGE_SIZE;
  const { data, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + BROKERAGE_PAGE_SIZE - 1)
    .returns<BrokerageRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export type BrokerageProposal = {
  id: string;
  description: string;
  price_minor: number | null;
  currency_code: string | null;
  status: ProposalStatus;
  created_at: string;
  vehicle: { id: string; reference: string } | null;
};

export type BrokerageHistoryEntry = {
  id: number;
  old_status: BrokerageStatus | null;
  new_status: BrokerageStatus;
  comment: string | null;
  changed_by: string | null;
  changed_at: string;
  author: string | null;
};

export type BrokerageCommission = {
  commission_type: CommissionType;
  fixed_minor: number | null;
  percent_bp: number | null;
  currency_code: "XOF" | "EUR";
};

export type BrokerageExchange = {
  id: string;
  channel: ExchangeChannel | "web_form";
  direction: ExchangeDirection;
  body: string;
  created_at: string;
  author: string | null;
};

export type BrokerageDetail = BrokerageRow & {
  condition: string | null;
  fuel: string | null;
  transmission: string | null;
  desired_origin_country: string | null;
  comments: string | null;
  converted_import: { id: string; reference: string } | null;
  converted_reservation: { id: string; reference: string } | null;
  proposals: BrokerageProposal[];
  history: BrokerageHistoryEntry[];
  /** Personnel uniquement (null pour le client, ou sans commission). */
  commission: BrokerageCommission | null;
  exchanges: BrokerageExchange[];
  assigneeName: string | null;
};

/**
 * Détail d'une demande (FA-092 à FA-094). Avec `staff`, ajoute la commission, les échanges et
 * le nom des auteurs (lisibles par le personnel seulement : la RLS les refuse au client).
 */
export async function getBrokerageRequest(
  id: string,
  options: { staff?: boolean } = {},
): Promise<BrokerageDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: request } = await supabase
    .from("brokerage_requests")
    .select(
      `${LIST_COLUMNS}, condition, fuel, transmission, desired_origin_country, comments, converted_import:imports!brokerage_requests_converted_import_id_fkey(id, reference), converted_reservation:reservations!brokerage_requests_converted_reservation_id_fkey(id, reference)`,
    )
    .eq("id", id)
    .maybeSingle<
      Omit<BrokerageDetail, "proposals" | "history" | "commission" | "exchanges" | "assigneeName">
    >();
  if (!request) return null;

  const [proposals, history, commission, exchanges] = await Promise.all([
    supabase
      .from("brokerage_proposals")
      .select(
        "id, description, price_minor, currency_code, status, created_at, vehicle:vehicles(id, reference)",
      )
      .eq("request_id", id)
      .order("created_at", { ascending: false })
      .returns<BrokerageProposal[]>(),
    supabase
      .from("brokerage_status_history")
      .select("id, old_status, new_status, comment, changed_by, changed_at")
      .eq("request_id", id)
      .order("changed_at")
      .order("id")
      .returns<Omit<BrokerageHistoryEntry, "author">[]>(),
    options.staff
      ? supabase
          .from("brokerage_commissions")
          .select("commission_type, fixed_minor, percent_bp, currency_code")
          .eq("request_id", id)
          .maybeSingle<BrokerageCommission>()
      : Promise.resolve({ data: null }),
    options.staff
      ? supabase
          .from("messages")
          .select("id, channel, direction, body, created_at, created_by")
          .eq("brokerage_request_id", id)
          .order("created_at", { ascending: false })
          .returns<(Omit<BrokerageExchange, "author"> & { created_by: string | null })[]>()
      : Promise.resolve({ data: [] }),
  ]);

  const names = new Map<string, string | null>();
  if (options.staff) {
    const ids = [
      ...new Set(
        [
          request.assigned_to,
          ...(history.data ?? []).map((h) => h.changed_by),
          ...(exchanges.data ?? []).map((e) => e.created_by),
        ].filter((v): v is string => !!v),
      ),
    ];
    if (ids.length > 0) {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ids)
        .returns<{ id: string; full_name: string | null }[]>();
      for (const p of data ?? []) names.set(p.id, p.full_name);
    }
  }
  const nameOf = (uid: string | null) => (uid ? (names.get(uid) ?? null) : null);

  return {
    ...request,
    proposals: proposals.data ?? [],
    history: (history.data ?? []).map((h) => ({ ...h, author: nameOf(h.changed_by) })),
    commission: commission.data ?? null,
    exchanges: (exchanges.data ?? []).map(({ created_by, ...e }) => ({
      ...e,
      author: nameOf(created_by),
    })),
    assigneeName: nameOf(request.assigned_to),
  };
}

export type Assignee = { id: string; full_name: string | null; role: string };

/** Personnes à qui confier une demande (FA-091) : commerciaux et super administrateurs actifs. */
export async function listBrokerageAssignees(): Promise<Assignee[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("is_active", true)
    .in("role", ["sales", "super_admin"])
    .order("full_name")
    .returns<Assignee[]>();
  return data ?? [];
}
