import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type {
  CommercialStatus,
  FuelType,
  Transmission,
  VehicleCondition,
} from "@/features/vehicles/status";
import type { VehicleDocumentType } from "@/features/vehicles/documents";
import { createSupabasePublicClient } from "@/lib/supabase/public";

import { CACHE_TAGS, UNAVAILABLE_CACHE_LIFE } from "./cache-tags";
import { groupActiveBrands, type ActiveBrand } from "./brands";
import { catalogueQueryPlan, type CatalogueSearch } from "./filters";

/**
 * Lectures du catalogue public (FA-067 à FA-077). Uniquement les vues publiques, avec le rôle
 * anonyme (FA-178). Résultats mis en cache et partagés entre visiteurs (étiquette `catalogue`).
 *
 * En cas d'erreur (base injoignable), la fonction renvoie `{ ok: false }` et ne met le résultat
 * en cache que 30 secondes : la page affiche un message d'indisponibilité au lieu d'échouer.
 */

export type Loaded<T> = { ok: true; data: T } | { ok: false };

export interface PublicVehicleSummary {
  id: string;
  reference: string;
  brand_name: string;
  brand_slug: string;
  model_name: string;
  model_slug: string;
  version: string | null;
  year: number;
  condition: VehicleCondition;
  category_name: string | null;
  category_slug: string | null;
  mileage_km: number | null;
  fuel: FuelType;
  transmission: Transmission;
  price_minor: number;
  currency_code: "XOF" | "EUR";
  currency_decimals: number;
  commercial_status: CommercialStatus;
  is_featured: boolean;
  published_at: string;
  cover_image_path: string | null;
  cover_image_alt: string | null;
}

export interface PublicVehicle extends PublicVehicleSummary {
  engine_displacement_cc: number | null;
  power_hp: number | null;
  color: string | null;
  seats: number | null;
  doors: number | null;
  origin_country: string | null;
  description: string | null;
  video_url: string | null;
}

export interface PublicVehicleImage {
  id: string;
  storage_path: string;
  alt_text: string | null;
  is_cover: boolean;
}

export interface PublicVehicleDocument {
  id: string;
  title: string;
  document_type: VehicleDocumentType;
}

const SUMMARY_COLUMNS =
  "id, reference, brand_name, brand_slug, model_name, model_slug, version, year, condition, category_name, category_slug, mileage_km, fuel, transmission, price_minor, currency_code, currency_decimals, commercial_status, is_featured, published_at, cover_image_path, cover_image_alt";
const DETAIL_COLUMNS = `${SUMMARY_COLUMNS}, engine_displacement_cc, power_hp, color, seats, doors, origin_country, description, video_url`;

/** Page demandée au-delà du dernier résultat : PostgREST répond « plage non satisfiable ». */
const RANGE_NOT_SATISFIABLE = "PGRST103";

export async function searchCatalogue(
  search: CatalogueSearch,
): Promise<Loaded<{ rows: PublicVehicleSummary[]; total: number }>> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const plan = catalogueQueryPlan(search);
  let query = createSupabasePublicClient()
    .from("vehicles_public")
    .select(SUMMARY_COLUMNS, { count: "exact" });
  for (const c of plan.conditions) {
    query = c.op === "eq" ? query.eq(c.column, c.value) : query[c.op](c.column, c.value);
  }
  for (const o of plan.order) query = query.order(o.column, { ascending: o.ascending });

  const { data, count, error } = await query
    .range(plan.range.from, plan.range.to)
    .returns<PublicVehicleSummary[]>();
  if (error && error.code !== RANGE_NOT_SATISFIABLE) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return { ok: true, data: { rows: data ?? [], total: count ?? 0 } };
}

/** Sélections de la page d'accueil : vedettes (section 4.1, point 6) ou dernières publications. */
export async function listHomeVehicles(
  kind: "featured" | "latest",
  limit: number,
): Promise<Loaded<PublicVehicleSummary[]>> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  let query = createSupabasePublicClient().from("vehicles_public").select(SUMMARY_COLUMNS);
  if (kind === "featured") query = query.eq("is_featured", true);
  const { data, error } = await query
    .order("published_at", { ascending: false })
    .order("id")
    .limit(limit)
    .returns<PublicVehicleSummary[]>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return { ok: true, data: data ?? [] };
}

export interface CatalogueFacets {
  brands: { slug: string; name: string; models: { slug: string; name: string }[] }[];
  categories: { slug: string; name: string }[];
  origins: string[];
  counts: { total: number; new: number; used: number };
}

/** Valeurs proposées dans les filtres : uniquement celles présentes dans le catalogue publié. */
export async function getCatalogueFacets(): Promise<Loaded<CatalogueFacets>> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const { data, error } = await createSupabasePublicClient()
    .from("vehicles_public")
    .select(
      "brand_slug, brand_name, model_slug, model_name, category_slug, category_name, origin_country, condition",
    )
    .returns<
      Pick<
        PublicVehicle,
        | "brand_slug"
        | "brand_name"
        | "model_slug"
        | "model_name"
        | "category_slug"
        | "category_name"
        | "origin_country"
        | "condition"
      >[]
    >();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");

  const rows = data ?? [];
  const brands = new Map<string, { name: string; models: Map<string, string> }>();
  const categories = new Map<string, string>();
  const origins = new Set<string>();
  for (const r of rows) {
    const brand = brands.get(r.brand_slug) ?? { name: r.brand_name, models: new Map() };
    brand.models.set(r.model_slug, r.model_name);
    brands.set(r.brand_slug, brand);
    if (r.category_slug && r.category_name) categories.set(r.category_slug, r.category_name);
    if (r.origin_country) origins.add(r.origin_country);
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "fr");

  return {
    ok: true,
    data: {
      brands: [...brands]
        .map(([slug, b]) => ({
          slug,
          name: b.name,
          models: [...b.models].map(([s, name]) => ({ slug: s, name })).sort(byName),
        }))
        .sort(byName),
      categories: [...categories].map(([slug, name]) => ({ slug, name })).sort(byName),
      origins: [...origins].sort(),
      counts: {
        total: rows.length,
        new: rows.filter((r) => r.condition === "new").length,
        used: rows.filter((r) => r.condition === "used").length,
      },
    },
  };
}

export interface VehicleDetail {
  vehicle: PublicVehicle;
  images: PublicVehicleImage[];
  documents: PublicVehicleDocument[];
}

/** Fiche détaillée (FA-069) ; `data: null` si la référence n'est pas publiée. */
export async function getPublicVehicle(reference: string): Promise<Loaded<VehicleDetail | null>> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const supabase = createSupabasePublicClient();
  const { data: vehicle, error } = await supabase
    .from("vehicles_public")
    .select(DETAIL_COLUMNS)
    .eq("reference", reference)
    .maybeSingle<PublicVehicle>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  if (!vehicle) {
    cacheLife("hours");
    return { ok: true, data: null };
  }

  const [images, documents] = await Promise.all([
    supabase
      .from("vehicle_images_public")
      .select("id, storage_path, alt_text, is_cover")
      .eq("vehicle_id", vehicle.id)
      .order("is_cover", { ascending: false })
      .order("position")
      .order("id")
      .returns<PublicVehicleImage[]>(),
    supabase
      .from("vehicle_documents_public")
      .select("id, title, document_type")
      .eq("vehicle_id", vehicle.id)
      .order("title")
      .returns<PublicVehicleDocument[]>(),
  ]);
  if (images.error || documents.error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return {
    ok: true,
    data: { vehicle, images: images.data ?? [], documents: documents.data ?? [] },
  };
}

/** Véhicules similaires (FA-077) : même catégorie ou même marque. */
export async function listSimilarVehicles(
  vehicle: Pick<PublicVehicle, "id" | "brand_slug" | "category_slug">,
  limit: number,
): Promise<PublicVehicleSummary[]> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  // Les slugs ne contiennent que [a-z0-9-] (contrainte en base) : sûrs dans le filtre `or`.
  const filter = vehicle.category_slug
    ? `category_slug.eq.${vehicle.category_slug},brand_slug.eq.${vehicle.brand_slug}`
    : `brand_slug.eq.${vehicle.brand_slug}`;
  const { data, error } = await createSupabasePublicClient()
    .from("vehicles_public")
    .select(SUMMARY_COLUMNS)
    .or(filter)
    .neq("id", vehicle.id)
    .order("is_featured", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(limit)
    .returns<PublicVehicleSummary[]>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return [];
  }
  cacheLife("hours");
  return data ?? [];
}

/** Fiches prérendues au déploiement (les autres sont rendues à la première visite). */
export async function listRecentVehicleUrls(
  limit: number,
): Promise<Pick<PublicVehicle, "reference" | "brand_name" | "model_name" | "version" | "year">[]> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const { data, error } = await createSupabasePublicClient()
    .from("vehicles_public")
    .select("reference, brand_name, model_name, version, year")
    .order("published_at", { ascending: false })
    .limit(limit)
    .returns<
      Pick<PublicVehicle, "reference" | "brand_name" | "model_name" | "version" | "year">[]
    >();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return [];
  }
  cacheLife("hours");
  return data ?? [];
}

/** Plafond du plan du site : bien au-delà du stock d'un concessionnaire (limite Google : 50 000). */
export const SITEMAP_MAX_VEHICLES = 5000;

export type SitemapVehicle = Pick<
  PublicVehicle,
  "reference" | "brand_name" | "model_name" | "version" | "year" | "condition" | "published_at"
> & { updated_at: string | null };

/** Fiches publiées pour le plan du site (FA-147), avec leur date de mise à jour (FA-212). */
export async function listSitemapVehicles(): Promise<SitemapVehicle[]> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const { data, error } = await createSupabasePublicClient()
    .from("vehicles_public")
    .select("reference, brand_name, model_name, version, year, condition, published_at, updated_at")
    .order("published_at", { ascending: false })
    .limit(SITEMAP_MAX_VEHICLES)
    .returns<SitemapVehicle[]>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return [];
  }
  cacheLife("hours");
  return data ?? [];
}

/** Marques des véhicules publiés, par ordre alphabétique (pages marques, plan du site). */
export async function listActiveBrands(): Promise<Loaded<ActiveBrand[]>> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const { data, error } = await createSupabasePublicClient()
    .from("vehicles_public")
    .select("brand_slug, brand_name, published_at, updated_at")
    .limit(SITEMAP_MAX_VEHICLES)
    .returns<
      {
        brand_slug: string;
        brand_name: string;
        published_at: string | null;
        updated_at: string | null;
      }[]
    >();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return { ok: true, data: groupActiveBrands(data ?? []) };
}

/** Marque du référentiel (publique), même sans véhicule publié ; `null` si elle n'existe pas. */
export async function getBrand(
  slug: string,
): Promise<Loaded<{ slug: string; name: string } | null>> {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);

  const { data, error } = await createSupabasePublicClient()
    .from("brands")
    .select("slug, name")
    .eq("slug", slug)
    .maybeSingle<{ slug: string; name: string }>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return { ok: false };
  }
  cacheLife("hours");
  return { ok: true, data };
}
