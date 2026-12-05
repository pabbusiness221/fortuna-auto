"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  customerNoteSchema,
  customerSchema,
  mergeCustomersSchema,
  type CustomerInput,
  type CustomerOutput,
} from "@/schemas/customer";

import { findDuplicates, type DuplicateMatch } from "./queries";

/**
 * Fiches clients (FA-107 à FA-114, FA-191). Double contrôle : permission vérifiée ici, puis
 * RLS et triggers en base (fiche fusionnée figée, fusion par fonction dédiée).
 */

const REFUSED = "Opération refusée.";

const toRow = (c: CustomerOutput) => ({
  first_name: c.firstName,
  last_name: c.lastName,
  phone_e164: c.phone,
  email: c.email,
  address: c.address,
  city: c.city,
  country: c.country,
  source: c.source,
});

function dbMessage(message: string | undefined): string {
  if (message?.includes("fusionnée"))
    return "Cette fiche a été fusionnée : modifiez la fiche principale.";
  if (message?.includes("row-level security"))
    return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  return "Enregistrement impossible. Réessayez.";
}

export type CreateCustomerResult =
  { ok: true; id: string } | { ok: false; error: string; duplicates?: DuplicateMatch[] };

/**
 * FA-107, FA-110 : création, avec alerte si une fiche partage le téléphone ou l'e-mail.
 * `allowDuplicate` : l'utilisateur a vu les doublons possibles et confirme la création.
 * `messageId` : demande du site à rattacher à la nouvelle fiche.
 */
export async function createCustomer(
  input: CustomerInput,
  options: { allowDuplicate?: boolean; messageId?: string } = {},
): Promise<CreateCustomerResult> {
  const auth = await authorizeAction("customers", "full");
  if (!auth.ok) return auth;
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  if (!options.allowDuplicate) {
    const duplicates = await findDuplicates({ phone: parsed.data.phone, email: parsed.data.email });
    if (duplicates.length > 0) {
      return { ok: false, error: "Une fiche existe peut-être déjà pour ce client.", duplicates };
    }
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .insert(toRow(parsed.data))
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { ok: false, error: dbMessage(error?.message) };

  const messageId = z.uuid().safeParse(options.messageId);
  if (messageId.success) {
    await supabase
      .from("messages")
      .update({ customer_id: data.id })
      .eq("id", messageId.data)
      .is("customer_id", null);
    revalidatePath("/admin/demandes");
  }
  revalidatePath("/admin/clients");
  return { ok: true, id: data.id };
}

/** FA-108 : modification des coordonnées. */
export async function updateCustomer(id: string, input: CustomerInput): Promise<ActionResult> {
  const auth = await authorizeAction("customers", "full");
  if (!auth.ok) return auth;
  if (!z.uuid().safeParse(id).success) return { ok: false, error: REFUSED };
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .update(toRow(parsed.data))
    .eq("id", id)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };

  revalidatePath(`/admin/clients/${id}`);
  revalidatePath("/admin/clients");
  return { ok: true, message: "Coordonnées enregistrées." };
}

/** FA-114 : note interne, non modifiable une fois enregistrée. */
export async function addCustomerNote(input: {
  customerId: string;
  body: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("customers", "full");
  if (!auth.ok) return auth;
  const parsed = customerNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("customer_notes")
    .insert({ customer_id: parsed.data.customerId, body: parsed.data.body });
  if (error) return { ok: false, error: dbMessage(error.message) };

  revalidatePath(`/admin/clients/${parsed.data.customerId}`);
  return { ok: true, message: "Note ajoutée." };
}

/** FA-191 : fusion d'un doublon dans la fiche principale (fonction SQL dédiée). */
export async function mergeCustomers(input: {
  sourceId: string;
  targetId: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("customers", "full");
  if (!auth.ok) return auth;
  const parsed = mergeCustomersSchema.safeParse(input);
  if (!parsed.success || parsed.data.sourceId === parsed.data.targetId) {
    return { ok: false, error: "Choisissez deux fiches différentes." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("merge_customers", {
    source_id: parsed.data.sourceId,
    target_id: parsed.data.targetId,
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "23514" || error.code === "22023" ? `${error.message}.` : REFUSED,
    };
  }

  revalidatePath(`/admin/clients/${parsed.data.sourceId}`);
  revalidatePath(`/admin/clients/${parsed.data.targetId}`);
  revalidatePath("/admin/clients");
  return {
    ok: true,
    message: "Fiches fusionnées : l'historique est regroupé sur la fiche principale.",
  };
}
