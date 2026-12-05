import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { CACHE_TAGS, UNAVAILABLE_CACHE_LIFE } from "@/features/catalogue/cache-tags";
import { countryLabel } from "@/features/vehicles/countries";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import type { WorldRegion } from "./labels";
import type { ImportRule } from "./rules";

/** Référentiels de l'importation (FA-098, FA-099, FA-189, FA-190). */

export interface OriginCountry {
  code: string;
  label: string;
  region: WorldRegion;
  isActive: boolean;
}

type CountryRow = { code: string; region: WorldRegion; is_active: boolean; position: number };

/** Pays proposés dans les formulaires (lecture publique, mise en cache). */
export async function listOriginCountries(): Promise<OriginCountry[]> {
  "use cache";
  cacheTag(CACHE_TAGS.origins);
  const { data, error } = await createSupabasePublicClient()
    .from("origin_countries")
    .select("code, region, is_active, position")
    .order("position")
    .returns<CountryRow[]>();
  if (error || !data) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return [];
  }
  cacheLife("days");
  return data.map((c) => ({
    code: c.code,
    label: countryLabel(c.code),
    region: c.region,
    isActive: c.is_active,
  }));
}

export interface Currency {
  code: string;
  name: string;
  decimals: number;
  isSaleCurrency: boolean;
  isActive: boolean;
}

export async function listCurrencies(): Promise<Currency[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("currencies")
    .select("code, name, decimals, is_sale_currency, is_active")
    .order("is_sale_currency", { ascending: false })
    .order("code")
    .returns<
      {
        code: string;
        name: string;
        decimals: number;
        is_sale_currency: boolean;
        is_active: boolean;
      }[]
    >();
  return (data ?? []).map((c) => ({
    code: c.code,
    name: c.name,
    decimals: c.decimals,
    isSaleCurrency: c.is_sale_currency,
    isActive: c.is_active,
  }));
}

export type ExchangeRate = {
  id: string;
  base_currency: string;
  quote_currency: string;
  rate: string;
  rate_date: string;
  source: string;
  created_at: string;
};

/** Taux enregistrés, du plus récent au plus ancien (Super administrateur, Gestionnaire, Comptable). */
export async function listExchangeRates(limit = 100): Promise<ExchangeRate[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("exchange_rates")
    .select("id, base_currency, quote_currency, rate, rate_date, source, created_at")
    .order("rate_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ExchangeRate[]>();
  return (data ?? []).map((r) => ({ ...r, rate: String(r.rate) }));
}

export type Supplier = {
  id: string;
  name: string;
  country_code: string | null;
  contact_name: string | null;
  phone_e164: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
};

export async function listSuppliers(options: { activeOnly?: boolean } = {}): Promise<Supplier[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("suppliers")
    .select("id, name, country_code, contact_name, phone_e164, email, notes, is_active");
  if (options.activeOnly) query = query.eq("is_active", true);
  const { data } = await query.order("name").returns<Supplier[]>();
  return data ?? [];
}

export async function listImportRules(): Promise<ImportRule[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("import_rules")
    .select("id, code, label, value, valid_from, valid_to, source, verified_on, notes")
    .order("code")
    .order("valid_from", { ascending: false })
    .returns<ImportRule[]>();
  return data ?? [];
}
