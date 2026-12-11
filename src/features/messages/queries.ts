import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Demandes reçues par le site (FA-111) : formulaire de contact et demandes de pièces détachées
 * (FA-254), à traiter par l'équipe.
 */

export const MESSAGES_PAGE_SIZE = 20;

/** Type de message, identique au type SQL `message_kind` (FA-254). */
export type MessageKind = "contact" | "parts";

export type InboxMessage = {
  id: string;
  kind: MessageKind;
  sender_name: string | null;
  sender_phone_e164: string | null;
  sender_email: string | null;
  subject: string | null;
  body: string;
  handled_at: string | null;
  created_at: string;
  customer: { id: string; reference: string; first_name: string; last_name: string } | null;
};

export async function listInbox(options: {
  handled: boolean;
  page: number;
  kind?: MessageKind;
}): Promise<{ rows: InboxMessage[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("messages")
    .select(
      "id, kind, sender_name, sender_phone_e164, sender_email, subject, body, handled_at, created_at, customer:customers(id, reference, first_name, last_name)",
      { count: "exact" },
    )
    .eq("channel", "web_form")
    .eq("direction", "inbound");
  query = options.handled ? query.not("handled_at", "is", null) : query.is("handled_at", null);
  if (options.kind) query = query.eq("kind", options.kind);
  const from = (options.page - 1) * MESSAGES_PAGE_SIZE;
  const { data, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + MESSAGES_PAGE_SIZE - 1)
    .returns<InboxMessage[]>();
  return { rows: data ?? [], total: count ?? 0 };
}

/** Message à rattacher lors de la création d'une fiche (préremplissage). */
export async function getInboxMessage(id: string): Promise<InboxMessage | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("messages")
    .select(
      "id, kind, sender_name, sender_phone_e164, sender_email, subject, body, handled_at, created_at, customer:customers(id, reference, first_name, last_name)",
    )
    .eq("id", id)
    .maybeSingle<InboxMessage>();
  return data;
}
