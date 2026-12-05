"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { MAX_UPLOAD_BYTES, detectDocumentType } from "@/features/vehicles/media";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  documentMetaSchema,
  expenseSchema,
  financialsSchema,
  importSchema,
  importStatusSchema,
  type ExpenseInput,
  type FinancialsInput,
  type ImportInput,
} from "@/schemas/import";
import { decimalStringToMinor } from "@/utils/money";

import { IMPORT_DOCUMENTS_BUCKET } from "./labels";

/**
 * Dossiers d'importation (section 4.7). Écritures sous la RLS de l'utilisateur ; étapes,
 * conversions au taux figé et règles de clôture sont garanties par la base (triggers et
 * fonctions SQL).
 */

const REFUSED = "Opération refusée.";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? REFUSED;

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function revalidateImport(id?: string) {
  revalidatePath("/admin/importations");
  if (id) revalidatePath(`/admin/importations/${id}`);
  revalidatePath("/compte", "layout");
}

async function currencyDecimals(supabase: Supabase, code: string): Promise<number | null> {
  const { data } = await supabase
    .from("currencies")
    .select("decimals")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle<{ decimals: number }>();
  return data?.decimals ?? null;
}

async function toMinor(supabase: Supabase, amount: string, currency: string) {
  const decimals = await currencyDecimals(supabase, currency);
  if (decimals === null) return null;
  const minor = decimalStringToMinor(amount, decimals);
  return minor !== null && minor > 0n ? minor : null;
}

/** Références saisies → identifiants (client actif ou fiche cible de la fusion, véhicule). */
async function resolveRefs(
  supabase: Supabase,
  refs: { customerReference: string | null; vehicleReference: string | null },
): Promise<
  { ok: true; customerId: string | null; vehicleId: string | null } | { ok: false; error: string }
> {
  let customerId: string | null = null;
  let vehicleId: string | null = null;
  if (refs.customerReference) {
    const { data } = await supabase
      .from("customers")
      .select("id, merged_into_id")
      .eq("reference", refs.customerReference)
      .maybeSingle<{ id: string; merged_into_id: string | null }>();
    if (!data) return { ok: false, error: "Aucune fiche client avec cette référence." };
    customerId = data.merged_into_id ?? data.id;
  }
  if (refs.vehicleReference) {
    const { data } = await supabase
      .from("vehicles")
      .select("id")
      .eq("reference", refs.vehicleReference)
      .maybeSingle<{ id: string }>();
    if (!data) return { ok: false, error: "Aucun véhicule avec cette référence." };
    vehicleId = data.id;
  }
  return { ok: true, customerId, vehicleId };
}

async function importValues(supabase: Supabase, input: ImportInput) {
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const refs = await resolveRefs(supabase, v);
  if (!refs.ok) return refs;
  let budget: string | null = null;
  if (v.budget !== "") {
    const minor = await toMinor(supabase, v.budget, v.budgetCurrency);
    if (minor === null) return { ok: false as const, error: "Budget invalide." };
    budget = minor.toString();
  }
  return {
    ok: true as const,
    values: {
      customer_id: refs.customerId,
      vehicle_id: refs.vehicleId,
      requested_brand: v.brand,
      requested_model: v.model,
      requested_year_min: v.yearMin,
      requested_year_max: v.yearMax,
      requested_budget_minor: budget,
      requested_budget_currency: budget ? v.budgetCurrency : null,
      purchase_country: v.purchaseCountry,
      customer_notes: v.customerNotes,
    },
  };
}

/** FA-096, FA-097 : ouverture d'un dossier (client et fiche véhicule facultatifs). */
export async function createImport(input: ImportInput): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const supabase = await createSupabaseServerClient();
  const prepared = await importValues(supabase, input);
  if (!prepared.ok) return prepared;
  const { data, error } = await supabase
    .from("imports")
    .insert(prepared.values)
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateImport();
  return { ok: true, data: { id: data.id }, message: "Dossier ouvert." };
}

/** Mise à jour des critères, du client et de la fiche véhicule associée. */
export async function updateImport(importId: string, input: ImportInput): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  if (!z.uuid().safeParse(importId).success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  const prepared = await importValues(supabase, input);
  if (!prepared.ok) return prepared;
  const { data, error } = await supabase
    .from("imports")
    .update(prepared.values)
    .eq("id", importId)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  revalidateImport(importId);
  return { ok: true, message: "Dossier enregistré." };
}

/** FA-100, FA-105, FA-106 : étape suivante, annulation motivée ou clôture. */
export async function changeImportStatus(input: {
  importId: string;
  status: string;
  comment: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const parsed = importStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_import_status", {
    target: parsed.data.importId,
    new_status: parsed.data.status,
    status_comment: parsed.data.comment,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateImport(parsed.data.importId);
  return { ok: true, message: "Étape mise à jour." };
}

/** FA-098, FA-102, FA-189 : fournisseur, prix d'achat (taux figé) et prix proposé au client. */
export async function saveImportFinancials(input: FinancialsInput): Promise<ActionResult> {
  const auth = await authorizeAction("vehicle_costs", "full");
  if (!auth.ok) return auth;
  const parsed = financialsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();

  let purchase: string | null = null;
  if (v.purchaseAmount !== "") {
    const minor = await toMinor(supabase, v.purchaseAmount, v.purchaseCurrency);
    if (minor === null) return { ok: false, error: "Prix d'achat invalide." };
    purchase = minor.toString();
  }
  let proposed: string | null = null;
  if (v.proposedAmount !== "") {
    const minor = await toMinor(supabase, v.proposedAmount, v.referenceCurrency);
    if (minor === null) return { ok: false, error: "Prix proposé invalide." };
    proposed = minor.toString();
  }

  const { data, error } = await supabase
    .from("import_financials")
    .update({
      supplier_id: v.supplierId,
      reference_currency: v.referenceCurrency,
      purchase_price_minor: purchase,
      purchase_currency_code: purchase ? v.purchaseCurrency : null,
      purchase_exchange_rate_id: purchase ? v.purchaseRateId : null,
      proposed_price_minor: proposed,
      proposed_currency_code: proposed ? v.referenceCurrency : null,
    })
    .eq("import_id", v.importId)
    .select("import_id")
    .returns<{ import_id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  revalidateImport(v.importId);
  return { ok: true, message: "Données d'achat enregistrées." };
}

/** FA-101 : dépense dans sa devise d'origine, convertie au taux figé choisi. */
export async function addImportExpense(input: ExpenseInput): Promise<ActionResult> {
  const auth = await authorizeAction("vehicle_costs", "full");
  if (!auth.ok) return auth;
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const amount = await toMinor(supabase, v.amount, v.currency);
  if (amount === null) return { ok: false, error: "Montant invalide." };
  const { error } = await supabase.from("import_expenses").insert({
    import_id: v.importId,
    category: v.category,
    amount_minor: amount.toString(),
    currency_code: v.currency,
    exchange_rate_id: v.rateId,
    incurred_on: v.incurredOn,
    description: v.description,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidateImport(v.importId);
  return { ok: true, message: "Dépense enregistrée." };
}

/** FA-104 : document justificatif (PDF ou image), visible du client si coché. */
export async function uploadImportDocument(formData: FormData): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const parsed = documentMetaSchema.safeParse({
    importId: formData.get("importId"),
    title: formData.get("title"),
    documentType: formData.get("documentType"),
    visible: formData.get("visible") === "on",
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Choisissez un fichier." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "Fichier trop lourd (4 Mo au maximum)." };
  }
  const bytes = await file.arrayBuffer();
  const kind = detectDocumentType(bytes);
  if (!kind) return { ok: false, error: "Formats acceptés : PDF, JPEG ou PNG." };

  const supabase = await createSupabaseServerClient();
  const v = parsed.data;
  const path = `${v.importId}/${randomUUID()}.${kind.ext}`;
  const upload = await supabase.storage
    .from(IMPORT_DOCUMENTS_BUCKET)
    .upload(path, bytes, { contentType: kind.mime });
  if (upload.error) return { ok: false, error: "Envoi du document refusé." };

  const { error } = await supabase.from("import_documents").insert({
    import_id: v.importId,
    title: v.title,
    document_type: v.documentType,
    storage_path: path,
    is_customer_visible: v.visible,
  });
  if (error) {
    await supabase.storage.from(IMPORT_DOCUMENTS_BUCKET).remove([path]);
    return { ok: false, error: dbMessage(error) };
  }
  revalidateImport(v.importId);
  return { ok: true, message: "Document ajouté." };
}

/** Visibilité d'un document dans l'espace client. */
export async function setImportDocumentVisibility(input: {
  importId: string;
  documentId: string;
  visible: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const ids = z.object({ importId: z.uuid(), documentId: z.uuid() }).safeParse(input);
  if (!ids.success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("import_documents")
    .update({ is_customer_visible: input.visible === true })
    .eq("id", ids.data.documentId)
    .eq("import_id", ids.data.importId)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  revalidateImport(ids.data.importId);
  return {
    ok: true,
    message: input.visible ? "Document visible du client." : "Document masqué au client.",
  };
}
