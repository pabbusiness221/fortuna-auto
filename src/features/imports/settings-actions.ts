"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  currencySchema,
  exchangeRateSchema,
  importRuleSchema,
  originCountrySchema,
  supplierSchema,
  type CurrencyInput,
  type ExchangeRateInput,
  type ImportRuleInput,
  type SupplierInput,
} from "@/schemas/import";

import { parseRuleValue } from "./rules";

/** Référentiels de l'importation : fournisseurs, taux, règles, devises, pays d'origine. */

const REFUSED = "Opération refusée.";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? REFUSED;
const SETTINGS_PATH = "/admin/importations/parametres";
const SUPPLIERS_PATH = "/admin/importations/fournisseurs";

/** Fournisseurs : personnel ayant les coûts en écriture (SA, Comptable) ou les dossiers (Gestionnaire). */
async function authorizeSuppliers() {
  const costs = await authorizeAction("vehicle_costs", "full");
  return costs.ok ? costs : authorizeAction("imports", "full");
}

/** FA-098 : création ou modification d'un fournisseur. */
export async function saveSupplier(
  supplierId: string | null,
  input: SupplierInput,
): Promise<ActionResult> {
  const auth = await authorizeSuppliers();
  if (!auth.ok) return auth;
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const values = {
    name: v.name,
    country_code: v.countryCode,
    contact_name: v.contactName,
    phone_e164: v.phone,
    email: v.email,
    notes: v.notes,
  };
  const supabase = await createSupabaseServerClient();
  if (supplierId) {
    if (!z.uuid().safeParse(supplierId).success) return { ok: false, error: REFUSED };
    const { data, error } = await supabase
      .from("suppliers")
      .update(values)
      .eq("id", supplierId)
      .select("id")
      .returns<{ id: string }[]>();
    if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  } else {
    const { error } = await supabase.from("suppliers").insert(values);
    if (error) return { ok: false, error: dbMessage(error) };
  }
  revalidatePath(SUPPLIERS_PATH);
  return { ok: true, message: supplierId ? "Fournisseur enregistré." : "Fournisseur ajouté." };
}

/** Archivage (jamais de suppression : les dossiers passés gardent leur fournisseur). */
export async function setSupplierActive(input: {
  supplierId: string;
  active: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeSuppliers();
  if (!auth.ok) return auth;
  if (!z.uuid().safeParse(input.supplierId).success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("suppliers")
    .update({ is_active: input.active === true })
    .eq("id", input.supplierId)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  revalidatePath(SUPPLIERS_PATH);
  return { ok: true, message: input.active ? "Fournisseur réactivé." : "Fournisseur archivé." };
}

/** FA-189 : taux de change daté et sourcé, immuable une fois saisi (SA, Comptable). */
export async function addExchangeRate(input: ExchangeRateInput): Promise<ActionResult> {
  const auth = await authorizeAction("vehicle_costs", "full");
  if (!auth.ok) return auth;
  const parsed = exchangeRateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("exchange_rates").insert({
    base_currency: v.base,
    quote_currency: v.quote,
    rate: v.rate,
    rate_date: v.rateDate,
    source: v.source,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidatePath(SETTINGS_PATH);
  revalidatePath("/admin/importations", "layout");
  return { ok: true, message: "Taux enregistré." };
}

/** FA-190 : règle datée (âge maximal, documents, taxes), vérifiée auprès des autorités. */
export async function addImportRule(input: ImportRuleInput): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const parsed = importRuleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("import_rules").insert({
    code: v.code,
    label: v.label,
    value: parseRuleValue(v.value),
    valid_from: v.validFrom,
    source: v.source,
    verified_on: v.verifiedOn,
    notes: v.notes,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Règle enregistrée." };
}

/** Fin de validité d'une règle : la version suivante prend le relais. */
export async function endImportRule(input: {
  ruleId: string;
  validTo: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const parsed = z.object({ ruleId: z.uuid(), validTo: z.iso.date() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Date de fin invalide." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("import_rules")
    .update({ valid_to: parsed.data.validTo })
    .eq("id", parsed.data.ruleId)
    .is("valid_to", null)
    .select("id")
    .returns<{ id: string }[]>();
  if (error) {
    return {
      ok: false,
      error: error.code === "23514" ? "La fin doit suivre le début de validité." : dbMessage(error),
    };
  }
  if (!data?.length) return { ok: false, error: "Règle introuvable ou déjà terminée." };
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Fin de validité enregistrée." };
}

/** FA-189 : devise d'achat supplémentaire (USD, AED, JPY...) : jamais devise de vente. */
export async function addCurrency(input: CurrencyInput): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const parsed = currencySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("currencies").insert({
    code: parsed.data.code,
    name: parsed.data.name,
    decimals: parsed.data.decimals,
    is_sale_currency: false,
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "23505" ? "Cette devise existe déjà." : dbMessage(error),
    };
  }
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Devise ajoutée." };
}

export async function setCurrencyActive(input: {
  code: string;
  active: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const code = z
    .string()
    .regex(/^[A-Z]{3}$/)
    .safeParse(input.code);
  if (!code.success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  // Les devises de vente (XOF, EUR) restent toujours actives.
  const { data, error } = await supabase
    .from("currencies")
    .update({ is_active: input.active === true })
    .eq("code", code.data)
    .eq("is_sale_currency", false)
    .select("code")
    .returns<{ code: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: input.active ? "Devise réactivée." : "Devise désactivée." };
}

/** FA-099 : pays d'origine proposés, par zone. */
export async function addOriginCountry(input: {
  code: string;
  region: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const parsed = originCountrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("origin_countries")
    .upsert(
      { code: parsed.data.code, region: parsed.data.region, is_active: true },
      { onConflict: "code" },
    );
  if (error) return { ok: false, error: dbMessage(error) };
  updateTag(CACHE_TAGS.origins);
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Pays enregistré." };
}

export async function setOriginCountryActive(input: {
  code: string;
  active: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("imports", "full");
  if (!auth.ok) return auth;
  const code = z
    .string()
    .regex(/^[A-Z]{2}$/)
    .safeParse(input.code);
  if (!code.success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("origin_countries")
    .update({ is_active: input.active === true })
    .eq("code", code.data)
    .select("code")
    .returns<{ code: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  updateTag(CACHE_TAGS.origins);
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: input.active ? "Pays réactivé." : "Pays retiré des formulaires." };
}
