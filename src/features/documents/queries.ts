import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

import { DOCUMENT_KINDS, parseSnapshot, type DocumentKind, type DocumentSnapshot } from "./labels";

/** Lectures des documents commerciaux, soumises à la RLS (le client lit les siens). */

export const DOCUMENTS_PAGE_SIZE = 30;

export type DocumentRow = {
  id: string;
  kind: DocumentKind;
  number: string;
  currency_code: string;
  total_minor: number;
  issued_at: string;
  reservation_id: string | null;
  payment_id: string | null;
  sale_id: string | null;
};

const ROW =
  "id, kind, number, currency_code, total_minor, issued_at, reservation_id, payment_id, sale_id";

export async function listDocuments(filters: {
  kind?: DocumentKind;
  page: number;
}): Promise<{ rows: DocumentRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("commercial_documents").select(ROW, { count: "exact" });
  if (filters.kind) query = query.eq("kind", filters.kind);
  const from = (filters.page - 1) * DOCUMENTS_PAGE_SIZE;
  const { data, count } = await query
    .order("issued_at", { ascending: false })
    .order("number", { ascending: false })
    .range(from, from + DOCUMENTS_PAGE_SIZE - 1)
    .returns<DocumentRow[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

/** Documents du client connecté (FA-200). */
export async function listMyDocuments(): Promise<DocumentRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("commercial_documents")
    .select(ROW)
    .order("issued_at", { ascending: false })
    .limit(100)
    .returns<DocumentRow[]>();
  return data ?? [];
}

export type DocumentDetail = DocumentRow & { snapshot: DocumentSnapshot };

export async function getDocument(id: string): Promise<DocumentDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("commercial_documents")
    .select(`${ROW}, snapshot`)
    .eq("id", id)
    .maybeSingle<DocumentRow & { snapshot: unknown }>();
  if (!data) return null;
  const snapshot = parseSnapshot(data.snapshot);
  return snapshot ? { ...data, snapshot } : null;
}

/** Document déjà émis pour une opération (réservation, paiement ou vente). */
export async function findDocumentFor(
  column: "reservation_id" | "payment_id" | "sale_id",
  id: string,
): Promise<{ id: string; number: string } | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("commercial_documents")
    .select("id, number")
    .eq(column, id)
    .maybeSingle<{ id: string; number: string }>();
  return data;
}

export function isDocumentKind(value: unknown): value is DocumentKind {
  return typeof value === "string" && (DOCUMENT_KINDS as readonly string[]).includes(value);
}
