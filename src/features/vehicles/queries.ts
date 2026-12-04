import "server-only";

import type { VehicleListFilters } from "@/schemas/vehicle";
import type { VehicleDocumentType } from "@/features/vehicles/documents";
import type {
  CommercialOrigin,
  CommercialStatus,
  FuelType,
  PublicationStatus,
  Transmission,
  VehicleCondition,
} from "@/features/vehicles/status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Lectures de l'administration des véhicules (FA-054 à FA-066). Toutes passent par la session
 * de l'utilisateur : la RLS décide de ce qui est visible (par exemple, `vehicle_private` et la
 * facture d'achat restent invisibles du Commercial). Les appelants vérifient la permission
 * `vehicles` avant d'appeler ces fonctions.
 */

export const VEHICLES_PAGE_SIZE = 20;

export type VehicleListRow = {
  id: string;
  reference: string;
  brand_name: string;
  model_name: string;
  version: string | null;
  year: number;
  condition: VehicleCondition;
  price_minor: number;
  currency_code: "XOF" | "EUR";
  publication_status: PublicationStatus;
  commercial_status: CommercialStatus;
  is_featured: boolean;
  updated_at: string;
  cover_image_path: string | null;
  image_count: number;
};

/** Neutralise les caractères spéciaux des filtres PostgREST et de LIKE. */
function likePattern(q: string): string {
  return `%${q
    .toLowerCase()
    .replace(/[%_\\,()*"]/g, " ")
    .trim()}%`;
}

export async function listVehicles(filters: VehicleListFilters) {
  const supabase = await createSupabaseServerClient();
  const from = (filters.page - 1) * VEHICLES_PAGE_SIZE;
  let query = supabase
    .from("vehicles_admin_list")
    .select(
      "id, reference, brand_name, model_name, version, year, condition, price_minor, currency_code, publication_status, commercial_status, is_featured, updated_at, cover_image_path, image_count",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .range(from, from + VEHICLES_PAGE_SIZE - 1);

  if (filters.q) query = query.like("search_text", likePattern(filters.q));
  if (filters.publication) query = query.eq("publication_status", filters.publication);
  // Les archivés n'encombrent la liste que si on les demande.
  else query = query.neq("publication_status", "archived");
  if (filters.commercial) query = query.eq("commercial_status", filters.commercial);
  if (filters.brand) query = query.eq("brand_id", filters.brand);

  const { data, count, error } = await query.returns<VehicleListRow[]>();
  if (error) throw new Error("Lecture des véhicules impossible.");
  return { rows: data ?? [], total: count ?? 0 };
}

export type VehicleRow = {
  id: string;
  reference: string;
  brand_id: string;
  model_id: string;
  version: string | null;
  year: number;
  condition: VehicleCondition;
  category_id: string | null;
  mileage_km: number | null;
  fuel: FuelType;
  transmission: Transmission;
  engine_displacement_cc: number | null;
  power_hp: number | null;
  color: string | null;
  seats: number | null;
  doors: number | null;
  origin_country: string | null;
  price_minor: number;
  currency_code: "XOF" | "EUR";
  description: string | null;
  video_url: string | null;
  is_featured: boolean;
  deposit_override_minor: number | null;
  publication_status: PublicationStatus;
  commercial_status: CommercialStatus;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type VehiclePrivateRow = {
  commercial_origin: CommercialOrigin;
  supplier_name: string | null;
  purchase_price_minor: number | null;
  purchase_currency_code: string | null;
  internal_notes: string | null;
};

export type VehicleImageRow = {
  id: string;
  storage_path: string;
  alt_text: string | null;
  position: number;
  is_cover: boolean;
};

export type VehicleDocumentRow = {
  id: string;
  title: string;
  document_type: VehicleDocumentType;
  is_public: boolean;
  created_at: string;
};

export type VehicleHistoryRow = {
  id: number;
  event: "created" | "publication" | "commercial_status" | "updated";
  old_value: string | null;
  new_value: string | null;
  changed_fields: string[] | null;
  changed_at: string;
  author: string | null;
};

export async function getVehicle(id: string) {
  const supabase = await createSupabaseServerClient();
  const [vehicle, priv, images, documents, history] = await Promise.all([
    supabase.from("vehicles").select("*").eq("id", id).maybeSingle<VehicleRow>(),
    supabase
      .from("vehicle_private")
      .select(
        "commercial_origin, supplier_name, purchase_price_minor, purchase_currency_code, internal_notes",
      )
      .eq("vehicle_id", id)
      .maybeSingle<VehiclePrivateRow>(),
    supabase
      .from("vehicle_images")
      .select("id, storage_path, alt_text, position, is_cover")
      .eq("vehicle_id", id)
      .order("position")
      .order("created_at")
      .returns<VehicleImageRow[]>(),
    supabase
      .from("vehicle_documents")
      .select("id, title, document_type, is_public, created_at")
      .eq("vehicle_id", id)
      .order("created_at", { ascending: false })
      .returns<VehicleDocumentRow[]>(),
    supabase
      .from("vehicle_history")
      .select("id, event, old_value, new_value, changed_fields, changed_at, changed_by")
      .eq("vehicle_id", id)
      .order("changed_at", { ascending: false })
      .limit(100)
      .returns<(Omit<VehicleHistoryRow, "author"> & { changed_by: string | null })[]>(),
  ]);

  if (vehicle.error) throw new Error("Lecture du véhicule impossible.");
  if (!vehicle.data) return null;

  // Auteurs de l'historique : noms lus dans les profils (le personnel lit tous les profils).
  const authorIds = [...new Set((history.data ?? []).map((h) => h.changed_by).filter(Boolean))];
  const names = new Map<string, string>();
  if (authorIds.length) {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", authorIds as string[])
      .returns<{ id: string; full_name: string | null }[]>();
    for (const p of data ?? []) names.set(p.id, p.full_name ?? "Utilisateur");
  }

  return {
    vehicle: vehicle.data,
    private: priv.data ?? null,
    images: images.data ?? [],
    documents: documents.data ?? [],
    history: (history.data ?? []).map(({ changed_by, ...h }) => ({
      ...h,
      author: changed_by ? (names.get(changed_by) ?? "Utilisateur") : null,
    })),
  };
}

export type BrandWithModels = {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  models: { id: string; name: string; slug: string; is_active: boolean }[];
};

export type Category = { id: string; name: string; slug: string; position: number };

/** Référentiels (FA-060, FA-061). `activeOnly` pour les listes des formulaires. */
export async function getReferenceData(activeOnly: boolean) {
  const supabase = await createSupabaseServerClient();
  const [brands, models, categories] = await Promise.all([
    supabase
      .from("brands")
      .select("id, name, slug, is_active")
      .order("name")
      .returns<Omit<BrandWithModels, "models">[]>(),
    supabase
      .from("vehicle_models")
      .select("id, brand_id, name, slug, is_active")
      .order("name")
      .returns<(BrandWithModels["models"][number] & { brand_id: string })[]>(),
    supabase
      .from("vehicle_categories")
      .select("id, name, slug, position")
      .order("position")
      .order("name")
      .returns<Category[]>(),
  ]);
  if (brands.error || models.error || categories.error) {
    throw new Error("Lecture des référentiels impossible.");
  }

  const result: BrandWithModels[] = (brands.data ?? [])
    .filter((b) => !activeOnly || b.is_active)
    .map((b) => ({
      ...b,
      models: (models.data ?? [])
        .filter((m) => m.brand_id === b.id && (!activeOnly || m.is_active))
        .map((m) => ({ id: m.id, name: m.name, slug: m.slug, is_active: m.is_active })),
    }));
  return { brands: result, categories: categories.data ?? [] };
}
