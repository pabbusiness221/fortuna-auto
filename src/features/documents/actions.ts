"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { DOCUMENT_KINDS, type DocumentKind } from "./labels";

/**
 * FA-122, FA-206 : émission d'un document numéroté. La base attribue le numéro (continu par
 * type et par année), fige le contenu et vérifie les droits et les conditions (paiement
 * confirmé, vente finalisée, mentions légales et fiscale renseignées).
 */

const issueSchema = z.object({ kind: z.enum(DOCUMENT_KINDS), targetId: z.uuid() });

const PERMISSION: Record<DocumentKind, Parameters<typeof authorizeAction>> = {
  reservation_confirmation: ["reservations", "read"],
  payment_receipt: ["payments_confirm", "full"],
  sales_invoice: ["sales", "full"],
};

export async function issueDocument(input: {
  kind: DocumentKind;
  targetId: string;
}): Promise<ActionResult<{ id: string }>> {
  const parsed = issueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Opération refusée." };
  const auth = await authorizeAction(...PERMISSION[parsed.data.kind]);
  if (!auth.ok) return auth;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("issue_commercial_document", {
    doc_kind: parsed.data.kind,
    target: parsed.data.targetId,
  });
  if (error || typeof data !== "string") return { ok: false, error: dbMessage(error) };
  revalidatePath("/admin/documents");
  revalidatePath("/admin/ventes", "layout");
  revalidatePath("/admin/paiements", "layout");
  revalidatePath("/admin/reservations", "layout");
  revalidatePath("/compte", "layout");
  return { ok: true, data: { id: data }, message: "Document émis." };
}
