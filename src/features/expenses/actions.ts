"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { MAX_UPLOAD_BYTES, detectDocumentType } from "@/features/vehicles/media";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cancelExpenseSchema, expenseFormSchema } from "@/schemas/expense";
import { decimalStringToMinor } from "@/utils/money";

import { EXPENSE_PROOFS_BUCKET } from "./labels";

/**
 * Dépenses générales (FA-181, section 14.2) : saisie par le Comptable ou le Super
 * administrateur, justificatif privé, conversion au taux figé calculée par la base ; une
 * dépense ne se modifie ni ne se supprime : elle s'annule avec un motif.
 */

const REFUSED = "Opération refusée.";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? REFUSED;
const PATH = "/admin/depenses";

export async function addExpense(formData: FormData): Promise<ActionResult> {
  const auth = await authorizeAction("expenses", "full");
  if (!auth.ok) return auth;
  const field = (key: string) => String(formData.get(key) ?? "");
  const parsed = expenseFormSchema.safeParse({
    category: field("category"),
    amount: field("amount"),
    currency: field("currency"),
    convertTo: field("convertTo"),
    rateId: field("rateId"),
    incurredOn: field("incurredOn"),
    vehicleReference: field("vehicleReference"),
    description: field("description"),
  });
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: currency } = await supabase
    .from("currencies")
    .select("decimals")
    .eq("code", v.currency)
    .eq("is_active", true)
    .maybeSingle<{ decimals: number }>();
  if (!currency) return { ok: false, error: "Devise inconnue ou désactivée." };
  const amount = decimalStringToMinor(v.amount, currency.decimals);
  if (amount === null || amount <= 0n) return { ok: false, error: "Montant invalide." };

  let vehicleId: string | null = null;
  if (v.vehicleReference) {
    const { data } = await supabase
      .from("vehicles")
      .select("id")
      .eq("reference", v.vehicleReference)
      .maybeSingle<{ id: string }>();
    if (!data) return { ok: false, error: "Aucun véhicule avec cette référence." };
    vehicleId = data.id;
  }

  const id = randomUUID();
  let proofPath: string | null = null;
  const file = formData.get("proof");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return { ok: false, error: "Justificatif trop lourd (4 Mo au maximum)." };
    }
    const bytes = await file.arrayBuffer();
    const kind = detectDocumentType(bytes);
    if (!kind) return { ok: false, error: "Justificatif accepté : PDF, JPEG ou PNG." };
    proofPath = `${id}/${randomUUID()}.${kind.ext}`;
    const upload = await supabase.storage
      .from(EXPENSE_PROOFS_BUCKET)
      .upload(proofPath, bytes, { contentType: kind.mime });
    if (upload.error) return { ok: false, error: "Envoi du justificatif refusé." };
  }

  const convert = v.convertTo !== null && v.convertTo !== v.currency;
  const { error } = await supabase.from("expenses").insert({
    id,
    category: v.category,
    // Chaîne : un bigint ne transite jamais par un nombre flottant.
    amount_minor: amount.toString(),
    currency_code: v.currency,
    exchange_rate_id: convert ? v.rateId : null,
    converted_currency_code: convert ? v.convertTo : null,
    incurred_on: v.incurredOn,
    vehicle_id: vehicleId,
    description: v.description,
    proof_path: proofPath,
  });
  if (error) {
    if (proofPath) await supabase.storage.from(EXPENSE_PROOFS_BUCKET).remove([proofPath]);
    return { ok: false, error: dbMessage(error) };
  }
  revalidatePath(PATH);
  return { ok: true, message: "Dépense enregistrée." };
}

export async function cancelExpense(input: {
  expenseId: string;
  reason: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("expenses", "full");
  if (!auth.ok) return auth;
  const parsed = cancelExpenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_expense", {
    target: parsed.data.expenseId,
    reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidatePath(PATH);
  return { ok: true, message: "Dépense annulée." };
}
