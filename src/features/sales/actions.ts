"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  billingSettingsSchema,
  cancelSaleSchema,
  saleSchema,
  updateSaleSchema,
  type BillingSettingsInput,
  type SaleInput,
  type UpdateSaleInput,
} from "@/schemas/sale";
import { SALE_CURRENCIES, decimalStringToMinor } from "@/utils/money";

/**
 * Ventes (section 8). Création : Commercial, Comptable, Super administrateur ; correction,
 * finalisation et annulation : Comptable et Super administrateur. Les écritures passent par
 * les fonctions SQL (véhicule, réservation, encaissement contrôlés par la base).
 */

const REFUSED = "Opération refusée.";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? REFUSED;

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function revalidateSale(id?: string) {
  revalidatePath("/admin/ventes");
  if (id) revalidatePath(`/admin/ventes/${id}`);
  revalidatePath("/admin/vehicules", "layout");
  revalidatePath("/compte", "layout");
}

function toMinor(amount: string, currency: keyof typeof SALE_CURRENCIES): bigint | null {
  const minor = decimalStringToMinor(amount, SALE_CURRENCIES[currency].decimals);
  return minor !== null && minor > 0n ? minor : null;
}

async function idByReference(
  supabase: Supabase,
  table: "customers" | "vehicles" | "reservations" | "imports" | "brokerage_requests",
  reference: string,
): Promise<string | null> {
  if (table === "customers") {
    // Fiche fusionnée : la vente est rattachée à la fiche principale.
    const { data } = await supabase
      .from("customers")
      .select("id, merged_into_id")
      .eq("reference", reference)
      .maybeSingle<{ id: string; merged_into_id: string | null }>();
    return data ? (data.merged_into_id ?? data.id) : null;
  }
  const { data } = await supabase
    .from(table)
    .select("id")
    .eq("reference", reference)
    .maybeSingle<{ id: string }>();
  return data?.id ?? null;
}

/** FA-115 à FA-117 : nouvelle vente « En cours ». */
export async function createSale(input: SaleInput): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("sales", "create");
  if (!auth.ok) return auth;
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const price = toMinor(v.price, v.currency);
  if (price === null) return { ok: false, error: "Prix de vente invalide." };

  const supabase = await createSupabaseServerClient();
  const customerId = await idByReference(supabase, "customers", v.customerReference);
  if (!customerId) return { ok: false, error: "Aucune fiche client avec cette référence." };
  const vehicleId = await idByReference(supabase, "vehicles", v.vehicleReference);
  if (!vehicleId) return { ok: false, error: "Aucun véhicule avec cette référence." };

  const origins: Record<string, string | null> = {};
  for (const [key, table, ref, label] of [
    ["reservation", "reservations", v.reservationReference, "réservation"],
    ["import", "imports", v.importReference, "dossier d'importation"],
    ["brokerage", "brokerage_requests", v.brokerageReference, "demande de courtage"],
  ] as const) {
    if (ref === null) {
      origins[key] = null;
      continue;
    }
    const id = await idByReference(supabase, table, ref);
    if (!id) return { ok: false, error: `Aucun(e) ${label} avec la référence ${ref}.` };
    origins[key] = id;
  }

  const { data, error } = await supabase.rpc("create_sale", {
    target_customer: customerId,
    target_vehicle: vehicleId,
    // Chaîne : un bigint ne transite jamais par un nombre flottant.
    price_minor: price.toString(),
    currency: v.currency,
    sale_day: v.saleDate,
    target_reservation: origins.reservation,
    target_import: origins.import,
    target_brokerage: origins.brokerage,
    responsible: v.responsibleId,
    sale_notes: v.notes,
  });
  if (error || typeof data !== "string") {
    return {
      ok: false,
      error:
        error?.code === "23505"
          ? "Une vente est déjà en cours pour ce véhicule."
          : dbMessage(error),
    };
  }
  revalidateSale();
  return { ok: true, data: { id: data }, message: "Vente créée." };
}

/** Correction d'une vente en cours : prix, devise, date, responsable, notes. */
export async function updateSale(input: UpdateSaleInput): Promise<ActionResult> {
  const auth = await authorizeAction("sales", "full");
  if (!auth.ok) return auth;
  const parsed = updateSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const price = toMinor(v.price, v.currency);
  if (price === null) return { ok: false, error: "Prix de vente invalide." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_sale", {
    target: v.saleId,
    price_minor: price.toString(),
    currency: v.currency,
    sale_day: v.saleDate,
    responsible: v.responsibleId,
    sale_notes: v.notes,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidateSale(v.saleId);
  return { ok: true, message: "Vente enregistrée." };
}

/** Section 8 : finalisation, le véhicule passe à « Vendu ». */
export async function finalizeSale(input: { saleId: string }): Promise<ActionResult> {
  const auth = await authorizeAction("sales", "full");
  if (!auth.ok) return auth;
  const id = z.uuid().safeParse(input.saleId);
  if (!id.success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("finalize_sale", { target: id.data });
  if (error) return { ok: false, error: dbMessage(error) };
  updateTag(CACHE_TAGS.catalogue);
  revalidateSale(id.data);
  return { ok: true, message: "Vente finalisée : le véhicule est marqué vendu." };
}

/** Annulation motivée d'une vente en cours (jamais de suppression). */
export async function cancelSale(input: { saleId: string; reason: string }): Promise<ActionResult> {
  const auth = await authorizeAction("sales", "full");
  if (!auth.ok) return auth;
  const parsed = cancelSaleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_sale", {
    target: parsed.data.saleId,
    reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidateSale(parsed.data.saleId);
  return { ok: true, message: "Vente annulée." };
}

/** FA-207, FA-208 : mentions légales et mention fiscale des documents (Super administrateur). */
export async function saveBillingSettings(input: BillingSettingsInput): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const parsed = billingSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("business_settings")
    .update({
      legal_name: v.legalName,
      legal_form: v.legalForm,
      ninea: v.ninea,
      rccm: v.rccm,
      address: v.address,
      invoice_tax_mention: v.invoiceTaxMention,
      sale_requires_full_payment: v.requireFullPayment,
    })
    .eq("id", true)
    .select("id")
    .returns<{ id: boolean }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  updateTag(CACHE_TAGS.settings);
  revalidatePath("/admin/ventes/parametres");
  revalidatePath("/mentions-legales");
  return { ok: true, message: "Paramètres de facturation enregistrés." };
}
