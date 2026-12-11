import "server-only";

import type { PublicationStatus } from "@/features/vehicles/status";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SparePartListFilters } from "@/schemas/spare-part";

import type { PartCondition } from "./labels";

/**
 * Lectures de l'administration des pièces détachées (FA-255), avec la session de
 * l'utilisateur : la RLS décide de ce qui est visible. Les appelants vérifient la permission
 * `vehicles` (mêmes rôles que les véhicules).
 */

export const PARTS_PAGE_SIZE = 20;

export type PartCategory = {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  position: number;
};

export type PartBrandOption = { id: string; name: string; is_active: boolean };

export type SparePartRow = {
  id: string;
  reference: string;
  name: string;
  category_id: string | null;
  compatible_brand_id: string | null;
  compatibility: string | null;
  manufacturer: string | null;
  part_number: string | null;
  condition: PartCondition;
  description: string | null;
  price_minor: number | null;
  currency_code: "XOF" | "EUR";
  stock_quantity: number;
  orderable_when_out_of_stock: boolean;
  publication_status: PublicationStatus;
  published_at: string | null;
  updated_at: string;
};

export type SparePartImageRow = {
  id: string;
  storage_path: string;
  alt_text: string | null;
  position: number;
};

export type SparePartListRow = Pick<
  SparePartRow,
  | "id"
  | "reference"
  | "name"
  | "price_minor"
  | "currency_code"
  | "stock_quantity"
  | "orderable_when_out_of_stock"
  | "publication_status"
  | "updated_at"
> & {
  category: { name: string } | null;
  images: { storage_path: string; position: number }[];
};

const PART_COLUMNS =
  "id, reference, name, category_id, compatible_brand_id, compatibility, manufacturer, part_number, condition, description, price_minor, currency_code, stock_quantity, orderable_when_out_of_stock, publication_status, published_at, updated_at";

/** Neutralise les caractères spéciaux des filtres PostgREST et de LIKE. */
function likePattern(q: string): string {
  return `%${q.replace(/[%_\\,()*"]/g, " ").trim()}%`;
}

export async function listSpareParts(filters: SparePartListFilters) {
  const supabase = await createSupabaseServerClient();
  const from = (filters.page - 1) * PARTS_PAGE_SIZE;
  let query = supabase
    .from("spare_parts")
    .select(
      "id, reference, name, price_minor, currency_code, stock_quantity, orderable_when_out_of_stock, publication_status, updated_at, category:part_categories(name), images:spare_part_images(storage_path, position)",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .order("id")
    .range(from, from + PARTS_PAGE_SIZE - 1);

  if (filters.q) {
    const p = likePattern(filters.q);
    query = query.or(`name.ilike.${p},reference.ilike.${p},part_number.ilike.${p}`);
  }
  if (filters.publication) query = query.eq("publication_status", filters.publication);
  // Les archivées n'encombrent la liste que si on les demande.
  else query = query.neq("publication_status", "archived");
  if (filters.category) query = query.eq("category_id", filters.category);

  const { data, count, error } = await query.returns<SparePartListRow[]>();
  if (error) throw new Error("Lecture des pièces impossible.");
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getSparePart(id: string) {
  const supabase = await createSupabaseServerClient();
  const [part, images] = await Promise.all([
    supabase.from("spare_parts").select(PART_COLUMNS).eq("id", id).maybeSingle<SparePartRow>(),
    supabase
      .from("spare_part_images")
      .select("id, storage_path, alt_text, position")
      .eq("spare_part_id", id)
      .order("position")
      .order("created_at")
      .returns<SparePartImageRow[]>(),
  ]);
  if (part.error) throw new Error("Lecture de la pièce impossible.");
  if (!part.data) return null;
  return { part: part.data, images: images.data ?? [] };
}

/** Catégories et marques proposées dans la fiche. */
export async function getPartReferenceData() {
  const supabase = await createSupabaseServerClient();
  const [categories, brands] = await Promise.all([
    supabase
      .from("part_categories")
      .select("id, name, slug, is_active, position")
      .order("position")
      .order("name")
      .returns<PartCategory[]>(),
    supabase
      .from("brands")
      .select("id, name, is_active")
      .order("name")
      .returns<PartBrandOption[]>(),
  ]);
  if (categories.error || brands.error) throw new Error("Lecture des référentiels impossible.");
  return { categories: categories.data ?? [], brands: brands.data ?? [] };
}
