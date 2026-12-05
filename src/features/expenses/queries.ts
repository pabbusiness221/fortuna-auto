import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ExpenseListFilters } from "@/schemas/expense";

import { monthBounds, type ExpenseAmount } from "./labels";

/** Lectures des dépenses (Super administrateur, Gestionnaire, Comptable : RLS). */

export const EXPENSES_PAGE_SIZE = 30;

export type ExpenseRow = ExpenseAmount & {
  id: string;
  category: string;
  incurred_on: string;
  description: string | null;
  proof_path: string | null;
  cancel_reason: string | null;
  created_at: string;
  vehicle: { id: string; reference: string } | null;
  author: { full_name: string | null } | null;
};

const COLUMNS =
  "id, category, amount_minor, currency_code, converted_amount_minor, converted_currency_code, incurred_on, description, proof_path, cancelled_at, cancel_reason, created_at, vehicle:vehicles(id, reference), author:profiles!expenses_created_by_fkey(full_name)";

export async function listExpenses(filters: ExpenseListFilters): Promise<{
  rows: ExpenseRow[];
  total: number;
  /** Montants de la période filtrée, pour les totaux par devise. */
  amounts: ExpenseAmount[];
}> {
  const supabase = await createSupabaseServerClient();
  const filtered = (columns: string, withCount: boolean) => {
    let q = supabase.from("expenses").select(columns, withCount ? { count: "exact" } : {});
    if (filters.mois) {
      const { from, to } = monthBounds(filters.mois);
      q = q.gte("incurred_on", from).lte("incurred_on", to);
    }
    if (filters.categorie) q = q.eq("category", filters.categorie);
    if (!filters.annulees) q = q.is("cancelled_at", null);
    return q;
  };

  const from = (filters.page - 1) * EXPENSES_PAGE_SIZE;
  const [list, amounts] = await Promise.all([
    filtered(COLUMNS, true)
      .order("incurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + EXPENSES_PAGE_SIZE - 1)
      .returns<ExpenseRow[]>(),
    filtered(
      "amount_minor, currency_code, converted_amount_minor, converted_currency_code, cancelled_at",
      false,
    ).returns<ExpenseAmount[]>(),
  ]);
  return { rows: list.data ?? [], total: list.count ?? 0, amounts: amounts.data ?? [] };
}

/** Catégories déjà utilisées, pour le filtre et les suggestions. */
export async function listExpenseCategories(): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("expenses")
    .select("category")
    .order("category")
    .limit(500)
    .returns<{ category: string }[]>();
  return [...new Set((data ?? []).map((r) => r.category))];
}
