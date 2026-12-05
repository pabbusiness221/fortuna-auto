import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ImportListFilters } from "@/schemas/import";

import type { ExpenseCategory, ImportStatus } from "./labels";

/**
 * Lectures des dossiers d'importation (section 4.7). Les coûts internes (import_financials,
 * import_expenses) ne sont lus que si l'appelant en a le droit ; la RLS les refuse sinon.
 */

export const IMPORTS_PAGE_SIZE = 20;

type CustomerRef = {
  id: string;
  reference: string;
  first_name: string;
  last_name: string;
  phone_e164: string;
  email: string | null;
};

export type ImportRow = {
  id: string;
  reference: string;
  status: ImportStatus;
  requested_brand: string | null;
  requested_model: string | null;
  requested_year_min: number | null;
  requested_year_max: number | null;
  purchase_country: string | null;
  created_at: string;
  updated_at: string;
  customer: CustomerRef | null;
  vehicle: { id: string; reference: string } | null;
};

const LIST_COLUMNS =
  "id, reference, status, requested_brand, requested_model, requested_year_min, requested_year_max, purchase_country, created_at, updated_at, customer:customers(id, reference, first_name, last_name, phone_e164, email), vehicle:vehicles(id, reference)";

export async function listImports(
  filters: ImportListFilters,
): Promise<{ rows: ImportRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("imports").select(LIST_COLUMNS, { count: "exact" });
  if (filters.statut) query = query.eq("status", filters.statut);
  else if (filters.ouverts) query = query.not("status", "in", "(closed,cancelled)");
  if (filters.q) query = query.ilike("reference", `%${filters.q}%`);
  const from = (filters.page - 1) * IMPORTS_PAGE_SIZE;
  const { data, count } = await query
    .order("updated_at", { ascending: false })
    .order("id")
    .range(from, from + IMPORTS_PAGE_SIZE - 1)
    .returns<ImportRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

export type ImportHistoryEntry = {
  id: number;
  old_status: ImportStatus | null;
  new_status: ImportStatus;
  comment: string | null;
  changed_by: string | null;
  changed_at: string;
  author: string | null;
};

export type ImportDocument = {
  id: string;
  title: string;
  document_type: string;
  is_customer_visible: boolean;
  created_at: string;
};

export type ImportFinancials = {
  supplier_id: string | null;
  reference_currency: "XOF" | "EUR";
  purchase_price_minor: number | null;
  purchase_currency_code: string | null;
  purchase_exchange_rate_id: string | null;
  purchase_converted_minor: number | null;
  proposed_price_minor: number | null;
  supplier: { id: string; name: string } | null;
  rate: { rate: string; base_currency: string; quote_currency: string; rate_date: string } | null;
};

export type ImportExpense = {
  id: string;
  category: ExpenseCategory;
  amount_minor: number;
  currency_code: string;
  converted_amount_minor: number | null;
  converted_currency_code: string | null;
  incurred_on: string;
  description: string | null;
  rate: { rate: string; base_currency: string; quote_currency: string; rate_date: string } | null;
};

export type ImportDetail = ImportRow & {
  requested_budget_minor: number | null;
  requested_budget_currency: string | null;
  customer_notes: string | null;
  closed_at: string | null;
  history: ImportHistoryEntry[];
  documents: ImportDocument[];
  brokerage: { id: string; reference: string } | null;
  /** Avec `costs` uniquement. */
  financials: ImportFinancials | null;
  expenses: ImportExpense[];
};

const RATE = "rate:exchange_rates(rate, base_currency, quote_currency, rate_date)";

/**
 * Détail d'un dossier (FA-100 à FA-105). `staff` : noms des auteurs et origine courtage ;
 * `costs` : données d'achat et dépenses (Super administrateur, Gestionnaire, Comptable).
 */
export async function getImport(
  id: string,
  options: { staff?: boolean; costs?: boolean } = {},
): Promise<ImportDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data: row } = await supabase
    .from("imports")
    .select(
      `${LIST_COLUMNS}, requested_budget_minor, requested_budget_currency, customer_notes, closed_at`,
    )
    .eq("id", id)
    .maybeSingle<
      Omit<ImportDetail, "history" | "documents" | "brokerage" | "financials" | "expenses">
    >();
  if (!row) return null;

  const [history, documents, brokerage, financials, expenses] = await Promise.all([
    supabase
      .from("import_status_history")
      .select("id, old_status, new_status, comment, changed_by, changed_at")
      .eq("import_id", id)
      .order("changed_at")
      .order("id")
      .returns<Omit<ImportHistoryEntry, "author">[]>(),
    supabase
      .from("import_documents")
      .select("id, title, document_type, is_customer_visible, created_at")
      .eq("import_id", id)
      .order("created_at", { ascending: false })
      .returns<ImportDocument[]>(),
    options.staff
      ? supabase
          .from("brokerage_requests")
          .select("id, reference")
          .eq("converted_import_id", id)
          .maybeSingle<{ id: string; reference: string }>()
      : Promise.resolve({ data: null }),
    options.costs
      ? supabase
          .from("import_financials")
          .select(
            `supplier_id, reference_currency, purchase_price_minor, purchase_currency_code, purchase_exchange_rate_id, purchase_converted_minor, proposed_price_minor, supplier:suppliers(id, name), ${RATE}`,
          )
          .eq("import_id", id)
          .maybeSingle<ImportFinancials>()
      : Promise.resolve({ data: null }),
    options.costs
      ? supabase
          .from("import_expenses")
          .select(
            `id, category, amount_minor, currency_code, converted_amount_minor, converted_currency_code, incurred_on, description, ${RATE}`,
          )
          .eq("import_id", id)
          .order("incurred_on", { ascending: false })
          .returns<ImportExpense[]>()
      : Promise.resolve({ data: [] }),
  ]);

  const names = new Map<string, string | null>();
  if (options.staff) {
    const ids = [
      ...new Set((history.data ?? []).map((h) => h.changed_by).filter((v): v is string => !!v)),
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

  return {
    ...row,
    history: (history.data ?? []).map((h) => ({
      ...h,
      author: h.changed_by ? (names.get(h.changed_by) ?? null) : null,
    })),
    documents: documents.data ?? [],
    brokerage: brokerage.data ?? null,
    financials: financials.data ?? null,
    expenses: expenses.data ?? [],
  };
}
