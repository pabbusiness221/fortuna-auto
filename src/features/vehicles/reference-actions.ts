"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { brandSchema, categorySchema, modelSchema } from "@/schemas/vehicle";
import { slugify } from "@/utils/slug";

/**
 * Marques, modèles et catégories (FA-060, FA-061). Jamais supprimés (des véhicules y font
 * référence) : une marque ou un modèle se désactive et disparaît alors des formulaires.
 */

const PATH = "/admin/vehicules/referentiels";

function duplicateOrRefused(code: string | undefined, what: string): string {
  return code === "23505" ? `${what} existe déjà.` : "Enregistrement refusé.";
}

function refreshReferences() {
  // Marques, modèles et catégories figurent dans le catalogue public et ses filtres.
  updateTag(CACHE_TAGS.catalogue);
  revalidatePath(PATH);
  revalidatePath("/admin/vehicules", "layout");
}

function done(message: string): ActionResult {
  refreshReferences();
  return { ok: true, message };
}

export async function createBrand(input: { name: string }): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const slug = slugify(parsed.data.name);
  if (!slug) return { ok: false, error: "Nom invalide." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("brands").insert({ name: parsed.data.name, slug });
  if (error) return { ok: false, error: duplicateOrRefused(error.code, "Cette marque") };
  return done(`Marque « ${parsed.data.name} » ajoutée.`);
}

export async function createModel(input: { brandId: string; name: string }): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = modelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const slug = slugify(parsed.data.name);
  if (!slug) return { ok: false, error: "Nom invalide." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("vehicle_models")
    .insert({ brand_id: parsed.data.brandId, name: parsed.data.name, slug });
  if (error) return { ok: false, error: duplicateOrRefused(error.code, "Ce modèle") };
  return done(`Modèle « ${parsed.data.name} » ajouté.`);
}

export async function createCategory(input: { name: string }): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const slug = slugify(parsed.data.name);
  if (!slug) return { ok: false, error: "Nom invalide." };

  const supabase = await createSupabaseServerClient();
  const { data: last } = await supabase
    .from("vehicle_categories")
    .select("position")
    .order("position", { ascending: false })
    .limit(1)
    .returns<{ position: number }[]>();
  const { error } = await supabase.from("vehicle_categories").insert({
    name: parsed.data.name,
    slug,
    position: (last?.[0]?.position ?? 0) + 1,
  });
  if (error) return { ok: false, error: duplicateOrRefused(error.code, "Cette catégorie") };
  return done(`Catégorie « ${parsed.data.name} » ajoutée.`);
}

const toggleSchema = z.object({
  table: z.enum(["brands", "vehicle_models"]),
  id: z.uuid(),
  active: z.boolean(),
});

export async function setReferenceActive(input: {
  table: "brands" | "vehicle_models";
  id: string;
  active: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = toggleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from(parsed.data.table)
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Modification refusée." };
  return done(
    parsed.data.active ? "Réactivé." : "Désactivé : n'apparaît plus dans les formulaires.",
  );
}

/**
 * Saisie libre depuis la fiche véhicule (FA-241) : beaucoup de véhicules viennent de Chine,
 * avec des marques et modèles absents des listes. Le nom saisi est enregistré dans le
 * référentiel et réutilisable ensuite. Si le nom existe déjà (même casse ou non), l'entrée
 * existante est reprise et réactivée au besoin, sans doublon.
 */
type SavedReference = { id: string; name: string };
type ReferenceRow = SavedReference & { is_active: boolean };

async function findOrCreateReference(
  table: "brands" | "vehicle_models",
  slug: string,
  row: Record<string, string>,
  scope?: { brand_id: string },
): Promise<{ ok: true; ref: SavedReference; created: boolean } | { ok: false }> {
  const supabase = await createSupabaseServerClient();
  const find = async () => {
    let query = supabase.from(table).select("id, name, is_active").eq("slug", slug);
    if (scope) query = query.eq("brand_id", scope.brand_id);
    const { data } = await query.limit(1).returns<ReferenceRow[]>();
    return data?.[0] ?? null;
  };

  const existing = await find();
  if (existing) {
    if (!existing.is_active) {
      const { error } = await supabase
        .from(table)
        .update({ is_active: true })
        .eq("id", existing.id);
      if (error) return { ok: false };
    }
    return { ok: true, ref: { id: existing.id, name: existing.name }, created: false };
  }

  const { data, error } = await supabase
    .from(table)
    .insert({ ...row, slug })
    .select("id, name")
    .returns<SavedReference[]>();
  if (!error && data?.[0]) return { ok: true, ref: data[0], created: true };
  // Même nom à la casse près (index unique sur lower(name)) ou ajout simultané : on reprend.
  if (error?.code === "23505") {
    const again = await find();
    if (again) return { ok: true, ref: { id: again.id, name: again.name }, created: false };
  }
  return { ok: false };
}

export async function saveBrandFromVehicleForm(input: {
  name: string;
}): Promise<ActionResult<SavedReference>> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = brandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const slug = slugify(parsed.data.name);
  if (!slug) return { ok: false, error: "Nom invalide." };

  const res = await findOrCreateReference("brands", slug, { name: parsed.data.name });
  if (!res.ok) return { ok: false, error: "Enregistrement refusé." };
  refreshReferences();
  return {
    ok: true,
    data: res.ref,
    message: res.created
      ? `Marque « ${res.ref.name} » enregistrée.`
      : `Marque « ${res.ref.name} » déjà connue : sélectionnée.`,
  };
}

export async function saveModelFromVehicleForm(input: {
  brandId: string;
  name: string;
}): Promise<ActionResult<SavedReference>> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = modelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const slug = slugify(parsed.data.name);
  if (!slug) return { ok: false, error: "Nom invalide." };

  const res = await findOrCreateReference(
    "vehicle_models",
    slug,
    { brand_id: parsed.data.brandId, name: parsed.data.name },
    { brand_id: parsed.data.brandId },
  );
  if (!res.ok) return { ok: false, error: "Enregistrement refusé." };
  refreshReferences();
  return {
    ok: true,
    data: res.ref,
    message: res.created
      ? `Modèle « ${res.ref.name} » enregistré.`
      : `Modèle « ${res.ref.name} » déjà connu : sélectionné.`,
  };
}
