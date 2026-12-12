import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { CACHE_TAGS, UNAVAILABLE_CACHE_LIFE } from "@/features/catalogue/cache-tags";
import type { Loaded } from "@/features/catalogue/queries";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { PartCatalogueSearch } from "@/schemas/spare-part";

import { partQueryPlan } from "./catalogue-filters";
import type { PartAvailability, PartCondition } from "./labels";

/**
 * Lectures du catalogue public des pièces (FA-255) : uniquement les vues publiques, avec le
 * rôle anonyme. Résultats mis en cache et partagés (étiquette `pieces`) ; base injoignable :
 * `{ ok: false }`, gardé 30 secondes seulement.
 */

export const PART_CATALOGUE_PAGE_SIZE = 24;

export interface PublicPartSummary {
  id: string;
  reference: string;
  name: string;
  category_name: string | null;
  category_slug: string | null;
  compatible_brand_name: string | null;
  compatible_brand_slug: string | null;
  compatibility: string | null;
  condition: PartCondition;
  price_minor: number | null;
  currency_code: "XOF" | "EUR";
  currency_decimals: number;
  availability: PartAvailability;
  cover_image_path: string | null;
  cover_image_alt: string | null;
  published_at: string;
  updated_at: string;
}

export interface PublicPart extends PublicPartSummary {
  manufacturer: string | null;
  part_number: string | null;
  description: string | null;
}

export interface PublicPartImage {
  id: string;
  storage_path: string;
  alt_text: string | null;
}

const SUMMARY_COLUMNS =
  "id, reference, name, category_name, category_slug, compatible_brand_name, compatible_brand_slug, compatibility, condition, price_minor, currency_code, currency_decimals, availability, cover_image_path, cover_image_alt, published_at, updated_at";
const DETAIL_COLUMNS = `${SUMMARY_COLUMNS}, manufacturer, part_number, description`;

/** Page demandée au-delà du dernier résultat : PostgREST répond « plage non satisfiable ». */
const RANGE_NOT_SATISFIABLE = "PGRST103";

/** Neutralise les caractères spéciaux des filtres PostgREST et de LIKE. */
function likePattern(q: string): string {
  return `%${q.replace(/[%_\\,()*"]/g, " ").trim()}%`;
}

export async function searchParts(
  search: PartCatalogueSearch,
): Promise<Loaded<{ rows: PublicPartSummary[]; total: number }>> {
  "use cache";
  cacheTag(CACHE_TAGS.parts);

  const from = (search.page - 1) * PART_CATALOGUE_PAGE_SIZE;
  let query = createSupabasePublicClient()
    .from("spare_parts_public")
    .select(SUMMARY_COLUMNS, { count: "exact" });
  const plan = partQueryPlan(search);
  for (const c of plan.conditions) {
    query = c.op === "eq" ? query.eq(c.column, c.value) : query[c.op](c.column, c.value);
  }
  if (search.q) {
    const p = likePattern(search.q);
    query = query.or(
      `name.ilike.${p},compatibility.ilike.${p},part_number.ilike.${p},reference.ilike.${p}`,
    );
  }
  for (const o of plan.order) {
    query = query.order(o.column, { ascending: o.ascending, nullsFirst: o.nullsFirst });
  }
  const { data, count, error } = await query
    .range(from, from + PART_CATALOGUE_PAGE_SIZE - 1)
    .returns<PublicPartSummary[]>();
  if (error && error.code !== RANGE_NOT_SATISFIABLE) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return { ok: true, data: { rows: data ?? [], total: count ?? 0 } };
}

export interface PartFacets {
  categories: { slug: string; name: string }[];
  brands: { slug: string; name: string }[];
  total: number;
}

/** Valeurs des filtres : uniquement celles présentes dans le catalogue publié. */
export async function getPartFacets(): Promise<Loaded<PartFacets>> {
  "use cache";
  cacheTag(CACHE_TAGS.parts);

  const { data, error } = await createSupabasePublicClient()
    .from("spare_parts_public")
    .select("category_slug, category_name, compatible_brand_slug, compatible_brand_name")
    .returns<
      Pick<
        PublicPartSummary,
        "category_slug" | "category_name" | "compatible_brand_slug" | "compatible_brand_name"
      >[]
    >();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");

  const rows = data ?? [];
  const categories = new Map<string, string>();
  const brands = new Map<string, string>();
  for (const r of rows) {
    if (r.category_slug && r.category_name) categories.set(r.category_slug, r.category_name);
    if (r.compatible_brand_slug && r.compatible_brand_name)
      brands.set(r.compatible_brand_slug, r.compatible_brand_name);
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "fr");
  return {
    ok: true,
    data: {
      categories: [...categories].map(([slug, name]) => ({ slug, name })).sort(byName),
      brands: [...brands].map(([slug, name]) => ({ slug, name })).sort(byName),
      total: rows.length,
    },
  };
}

/** Fiche d'une pièce ; `data: null` si la référence n'est pas publiée. */
export async function getPublicPart(
  reference: string,
): Promise<Loaded<{ part: PublicPart; images: PublicPartImage[] } | null>> {
  "use cache";
  cacheTag(CACHE_TAGS.parts);

  const supabase = createSupabasePublicClient();
  const { data: part, error } = await supabase
    .from("spare_parts_public")
    .select(DETAIL_COLUMNS)
    .eq("reference", reference)
    .maybeSingle<PublicPart>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  if (!part) {
    cacheLife("hours");
    return { ok: true, data: null };
  }
  const { data: images, error: imagesError } = await supabase
    .from("spare_part_images_public")
    .select("id, storage_path, alt_text")
    .eq("spare_part_id", part.id)
    .order("position")
    .order("id")
    .returns<PublicPartImage[]>();
  if (imagesError) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return { ok: true, data: { part, images: images ?? [] } };
}

/** Adresses des fiches pour le plan du site et le prérendu. */
export async function listPartUrls(
  limit = 5000,
): Promise<{ reference: string; name: string; updated_at: string }[]> {
  "use cache";
  cacheTag(CACHE_TAGS.parts);

  const { data, error } = await createSupabasePublicClient()
    .from("spare_parts_public")
    .select("reference, name, updated_at")
    .order("published_at", { ascending: false })
    .limit(limit)
    .returns<{ reference: string; name: string; updated_at: string }[]>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return [];
  }
  cacheLife("hours");
  return data ?? [];
}
