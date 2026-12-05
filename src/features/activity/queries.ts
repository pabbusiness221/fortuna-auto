import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActivityListFilters } from "@/schemas/activity";

/** Lecture du journal d'activité (FA-135) : la RLS le réserve au Super administrateur. */

export const ACTIVITY_PAGE_SIZE = 30;

export interface ActivityRow {
  id: number;
  occurred_at: string;
  actor_id: string | null;
  actor_role: string | null;
  db_role: string;
  action: "INSERT" | "UPDATE" | "DELETE";
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
}

export async function listActivity(filters: ActivityListFilters): Promise<{
  rows: ActivityRow[];
  total: number;
  actors: Map<string, string>;
}> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("activity_logs")
    .select(
      "id, occurred_at, actor_id, actor_role, db_role, action, table_name, record_id, old_data, new_data",
      { count: "exact" },
    );
  if (filters.table) query = query.eq("table_name", filters.table);
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.ligne) query = query.eq("record_id", filters.ligne);
  if (filters.du) query = query.gte("occurred_at", `${filters.du}T00:00:00Z`);
  if (filters.au) query = query.lte("occurred_at", `${filters.au}T23:59:59.999Z`);
  const from = (filters.page - 1) * ACTIVITY_PAGE_SIZE;
  const { data, count } = await query
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + ACTIVITY_PAGE_SIZE - 1)
    .returns<ActivityRow[]>();
  const rows = data ?? [];

  const ids = [...new Set(rows.map((r) => r.actor_id).filter((id): id is string => !!id))];
  const actors = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", ids)
      .returns<{ id: string; full_name: string | null }[]>();
    for (const p of profiles ?? []) actors.set(p.id, p.full_name ?? "Sans nom");
  }
  return { rows, total: count ?? 0, actors };
}
