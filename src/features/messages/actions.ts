"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Traitement des demandes du site (FA-111) : marquer traitée, rattacher à une fiche client. */

const REFUSED = "Opération refusée.";

export async function setMessageHandled(input: {
  messageId: string;
  handled: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("customers", "full");
  if (!auth.ok) return auth;
  const parsed = z.object({ messageId: z.uuid(), handled: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("messages")
    .update({ handled_at: parsed.data.handled ? new Date().toISOString() : null })
    .eq("id", parsed.data.messageId)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: REFUSED };
  revalidatePath("/admin/demandes");
  return {
    ok: true,
    message: parsed.data.handled ? "Demande traitée." : "Demande remise à traiter.",
  };
}

/** Rattache la demande à une fiche existante (référence CLI-AAAA-00000). */
export async function linkMessageToCustomer(input: {
  messageId: string;
  customerReference: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("customers", "full");
  if (!auth.ok) return auth;
  const parsed = z
    .object({
      messageId: z.uuid(),
      customerReference: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^CLI-\d{4}-\d{5}$/, "Référence client attendue, ex. CLI-2026-00001."),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data: customer } = await supabase
    .from("customers")
    .select("id, merged_into_id")
    .eq("reference", parsed.data.customerReference)
    .maybeSingle<{ id: string; merged_into_id: string | null }>();
  if (!customer) return { ok: false, error: "Aucune fiche client avec cette référence." };

  const { data, error } = await supabase
    .from("messages")
    .update({ customer_id: customer.merged_into_id ?? customer.id })
    .eq("id", parsed.data.messageId)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: REFUSED };
  revalidatePath("/admin/demandes");
  revalidatePath(`/admin/clients/${customer.merged_into_id ?? customer.id}`);
  return { ok: true, message: "Demande rattachée à la fiche client." };
}
