"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { MAX_UPLOAD_BYTES, detectDocumentType } from "@/features/vehicles/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PAYMENT_PROOFS_BUCKET } from "@/features/payments/labels";
import { recordPaymentSchema, refundSchema, rejectPaymentSchema } from "@/schemas/payment";
import { PURCHASE_CURRENCIES, decimalStringToMinor } from "@/utils/money";

/**
 * Paiements manuels (section 9) :
 * - FA-192 : enregistrement (« En attente ») par le Commercial, le Comptable ou le Super
 *   administrateur ; confirmation ou rejet par le Comptable ou le Super administrateur ;
 * - section 14.2 : confirmation seulement avec un justificatif ou une référence de transaction ;
 * - FA-121 : remboursement lié au paiement d'origine, plafonné, dans sa devise.
 * Chaque règle est revérifiée en base (RLS, triggers) ; les notifications partent par la file
 * d'attente des e-mails.
 */

const REFUSED = "Opération refusée.";

function revalidatePayments(id?: string) {
  revalidatePath("/admin/paiements");
  if (id) revalidatePath(`/admin/paiements/${id}`);
}

function dbMessage(message: string | undefined): string {
  if (!message) return REFUSED;
  if (message.includes("row-level security"))
    return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  // Messages métier des triggers, déjà rédigés pour l'utilisateur.
  if (/justificatif|remboursement|Remboursement|devise|taux|Taux|Vente annulée|Seul/.test(message))
    return `${message}.`;
  return REFUSED;
}

type Operation = { id: string; currency_code: string; kind: "reservation" | "sale" };

async function findOperation(reference: string): Promise<Operation | null> {
  const supabase = await createSupabaseServerClient();
  const table = reference.startsWith("RES-") ? "reservations" : "sales";
  const { data } = await supabase
    .from(table)
    .select("id, currency_code")
    .eq("reference", reference)
    .maybeSingle<{ id: string; currency_code: string }>();
  return data ? { ...data, kind: table === "reservations" ? "reservation" : "sale" } : null;
}

function toMinor(amount: string, currency: string): bigint | null {
  const format = PURCHASE_CURRENCIES[currency as keyof typeof PURCHASE_CURRENCIES];
  if (!format) return null;
  const minor = decimalStringToMinor(amount, format.decimals);
  return minor !== null && minor > 0n ? minor : null;
}

/** Enregistre un paiement « En attente », avec justificatif facultatif (PDF, JPEG, PNG). */
export async function recordPayment(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("payments_record", "create");
  if (!auth.ok) return auth;

  const parsed = recordPaymentSchema.safeParse({
    operationReference: formData.get("operationReference") ?? "",
    amount: formData.get("amount") ?? "",
    method: formData.get("method") ?? "",
    currency: formData.get("currency") ?? "",
    rateId: formData.get("rateId") ?? "",
    paidAt: formData.get("paidAt") ?? "",
    externalReference: formData.get("externalReference") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };
  const v = parsed.data;

  const operation = await findOperation(v.operationReference);
  if (!operation) return { ok: false, error: "Aucune réservation ni vente avec cette référence." };
  // FA-124 : dans une autre devise, le taux figé est obligatoire ; la base calcule la
  // contre-valeur dans la devise de l'opération.
  const currency = v.currency ?? operation.currency_code;
  const foreign = currency !== operation.currency_code;
  if (foreign && !v.rateId) {
    return {
      ok: false,
      error: "Choisissez le taux de change pour un paiement dans une autre devise.",
    };
  }
  const amountMinor = toMinor(v.amount, currency);
  if (amountMinor === null) return { ok: false, error: "Montant invalide." };

  const supabase = await createSupabaseServerClient();
  const id = randomUUID();
  let proofPath: string | null = null;
  const file = formData.get("proof");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES)
      return { ok: false, error: "Justificatif trop lourd (4 Mo au maximum)." };
    const bytes = await file.arrayBuffer();
    const kind = detectDocumentType(bytes);
    if (!kind) return { ok: false, error: "Justificatif accepté : PDF, JPEG ou PNG." };
    proofPath = `${id}/${randomUUID()}.${kind.ext}`;
    const upload = await supabase.storage
      .from(PAYMENT_PROOFS_BUCKET)
      .upload(proofPath, bytes, { contentType: kind.mime });
    if (upload.error) return { ok: false, error: "Envoi du justificatif refusé." };
  }

  const { error } = await supabase.from("payments").insert({
    id,
    reservation_id: operation.kind === "reservation" ? operation.id : null,
    sale_id: operation.kind === "sale" ? operation.id : null,
    // Chaîne : un bigint ne transite jamais par un nombre flottant.
    amount_minor: amountMinor.toString(),
    currency_code: currency,
    exchange_rate_id: foreign ? v.rateId : null,
    method: v.method,
    paid_at: new Date(`${v.paidAt}T12:00:00Z`).toISOString(),
    external_reference: v.externalReference,
    notes: v.notes,
    proof_path: proofPath,
  });
  if (error) {
    if (proofPath) await supabase.storage.from(PAYMENT_PROOFS_BUCKET).remove([proofPath]);
    return { ok: false, error: dbMessage(error.message) };
  }

  dispatchEmailsAfterResponse();
  revalidatePayments();
  return { ok: true, data: { id }, message: "Paiement enregistré, en attente de confirmation." };
}

async function updatePending(
  id: string,
  values: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("payments")
    .update(values)
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .returns<{ id: string }[]>();
  if (error) return { ok: false, error: dbMessage(error.message) };
  if (!data?.length) return { ok: false, error: "Paiement introuvable ou déjà traité." };
  return { ok: true };
}

/** Confirmation (Comptable, Super administrateur), après vérification de la preuve. */
export async function confirmPayment(input: { paymentId: string }): Promise<ActionResult> {
  const auth = await authorizeAction("payments_confirm", "full");
  if (!auth.ok) return auth;
  const id = z.uuid().safeParse(input.paymentId);
  if (!id.success) return { ok: false, error: REFUSED };

  const res = await updatePending(id.data, { status: "confirmed" });
  if (!res.ok) return res;
  dispatchEmailsAfterResponse();
  revalidatePayments(id.data);
  return { ok: true, message: "Paiement confirmé." };
}

/** Rejet motivé : le paiement reste visible, jamais supprimé (section 14.2). */
export async function rejectPayment(input: {
  paymentId: string;
  reason: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("payments_confirm", "full");
  if (!auth.ok) return auth;
  const parsed = rejectPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const res = await updatePending(parsed.data.paymentId, {
    status: "rejected",
    rejected_reason: parsed.data.reason,
  });
  if (!res.ok) return res;
  revalidatePayments(parsed.data.paymentId);
  return { ok: true, message: "Paiement rejeté." };
}

/** FA-121 : remboursement total ou partiel d'un paiement confirmé. */
export async function refundPayment(input: {
  paymentId: string;
  amount: string;
  method: string;
  reason: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("payments_confirm", "full");
  if (!auth.ok) return auth;
  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data: payment } = await supabase
    .from("payments")
    .select("currency_code")
    .eq("id", parsed.data.paymentId)
    .maybeSingle<{ currency_code: string }>();
  if (!payment) return { ok: false, error: "Paiement introuvable." };
  const amountMinor = toMinor(parsed.data.amount, payment.currency_code);
  if (amountMinor === null) return { ok: false, error: "Montant invalide." };

  const { error } = await supabase.from("refunds").insert({
    payment_id: parsed.data.paymentId,
    amount_minor: amountMinor.toString(),
    currency_code: payment.currency_code,
    method: parsed.data.method,
    reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: dbMessage(error.message) };

  dispatchEmailsAfterResponse();
  revalidatePayments(parsed.data.paymentId);
  return { ok: true, message: "Remboursement enregistré." };
}
