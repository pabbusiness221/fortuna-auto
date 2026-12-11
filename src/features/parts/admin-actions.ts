"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { MAX_UPLOAD_BYTES, processVehicleImage } from "@/features/vehicles/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  sparePartSchema,
  type SparePartFormInput,
  type SparePartFormOutput,
} from "@/schemas/spare-part";
import { slugify } from "@/utils/slug";

import { PART_IMAGES_BUCKET } from "./images";

/**
 * Actions de l'administration des pièces détachées (FA-255). Chaque action revérifie la
 * permission (serveur), puis la base l'applique de nouveau : RLS (Super administrateur et
 * Gestionnaire en écriture), triggers de publication et de gel des archivées, journal
 * d'activité. Aucune n'utilise la clé service_role.
 */

const idSchema = z.uuid();
const REFUSED = "Modification refusée.";

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Données invalides.";
}

/** Traduit les erreurs de la base en messages compréhensibles (jamais le message brut). */
function dbMessage(message: string | undefined): string {
  if (!message) return REFUSED;
  if (message.includes("archivée")) return "Pièce archivée : elle n'est plus modifiable.";
  if (message.includes("Transition")) return "Ce changement d'état n'est pas autorisé.";
  if (message.includes("part_categories_name_key") || message.includes("part_categories_slug_key"))
    return "Cette catégorie existe déjà.";
  return REFUSED;
}

function toPartRow(v: SparePartFormOutput) {
  return {
    name: v.name,
    category_id: v.categoryId,
    compatible_brand_id: v.compatibleBrandId,
    compatibility: v.compatibility,
    manufacturer: v.manufacturer,
    part_number: v.partNumber,
    condition: v.condition,
    description: v.description,
    price_minor: v.priceMinor,
    currency_code: v.currency,
    stock_quantity: v.stockQuantity,
    orderable_when_out_of_stock: v.orderableWhenOutOfStock,
  };
}

/** Administration rafraîchie, et catalogue public mis à jour dès la requête suivante. */
function revalidatePart(id?: string) {
  updateTag(CACHE_TAGS.parts);
  revalidatePath("/admin/pieces");
  if (id) revalidatePath(`/admin/pieces/${id}`);
}

// ---------------------------------------------------------------------------
// Fiche
// ---------------------------------------------------------------------------

export async function createSparePart(input: SparePartFormInput): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = sparePartSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("spare_parts")
    .insert(toPartRow(parsed.data))
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { ok: false, error: dbMessage(error?.message) };

  revalidatePart();
  redirect(`/admin/pieces/${data.id}?cree=1`);
}

export async function updateSparePart(
  partId: string,
  input: SparePartFormInput,
): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(partId).success) return { ok: false, error: REFUSED };
  const parsed = sparePartSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("spare_parts")
    .update(toPartRow(parsed.data))
    .eq("id", partId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };

  revalidatePart(partId);
  return { ok: true, message: "Fiche enregistrée." };
}

const publicationSchema = z.object({
  partId: z.uuid(),
  status: z.enum(["published", "unpublished", "archived"]),
});

/** Publier, dépublier ou archiver (définitif). Transitions contrôlées par la base. */
export async function changePartPublication(input: {
  partId: string;
  status: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = publicationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("spare_parts")
    .update({ publication_status: parsed.data.status })
    .eq("id", parsed.data.partId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };

  revalidatePart(parsed.data.partId);
  const messages = {
    published: "Pièce publiée au catalogue.",
    unpublished: "Pièce retirée du catalogue.",
    archived: "Pièce archivée.",
  } as const;
  return { ok: true, message: messages[parsed.data.status] };
}

/** Suppression définitive : brouillons uniquement, par le Super administrateur (RLS). */
export async function deleteDraftSparePart(partId: string): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(partId).success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data: images } = await supabase
    .from("spare_part_images")
    .select("storage_path")
    .eq("spare_part_id", partId)
    .returns<{ storage_path: string }[]>();
  const { data, error } = await supabase.from("spare_parts").delete().eq("id", partId).select("id");
  if (error || !data?.length) {
    return { ok: false, error: "Suppression refusée : seuls les brouillons se suppriment." };
  }
  const paths = (images ?? []).map((i) => i.storage_path);
  if (paths.length) await supabase.storage.from(PART_IMAGES_BUCKET).remove(paths);

  revalidatePart();
  redirect("/admin/pieces");
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export async function uploadPartImage(formData: FormData): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;

  const partId = formData.get("partId");
  const file = formData.get("file");
  if (!idSchema.safeParse(partId).success || !(file instanceof File)) {
    return { ok: false, error: "Requête invalide." };
  }
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "Photo vide ou trop lourde (4 Mo au maximum après réduction)." };
  }

  let image;
  try {
    image = await processVehicleImage(await file.arrayBuffer());
  } catch {
    return { ok: false, error: "Fichier illisible : envoyez une photo JPEG, PNG ou WebP." };
  }

  const supabase = await createSupabaseServerClient();
  const path = `${partId as string}/${randomUUID()}.webp`;
  const upload = await supabase.storage
    .from(PART_IMAGES_BUCKET)
    .upload(path, image.data, { contentType: "image/webp", cacheControl: "31536000" });
  if (upload.error) {
    return { ok: false, error: "Envoi refusé (pièce archivée ou droits insuffisants)." };
  }

  const { count } = await supabase
    .from("spare_part_images")
    .select("id", { count: "exact", head: true })
    .eq("spare_part_id", partId as string);
  const { error } = await supabase
    .from("spare_part_images")
    .insert({ spare_part_id: partId, storage_path: path, position: count ?? 0 });
  if (error) {
    await supabase.storage.from(PART_IMAGES_BUCKET).remove([path]);
    return { ok: false, error: dbMessage(error.message) };
  }

  revalidatePart(partId as string);
  return { ok: true, message: "Photo ajoutée." };
}

async function findImage(imageId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("spare_part_images")
    .select("id, spare_part_id, storage_path")
    .eq("id", imageId)
    .maybeSingle<{ id: string; spare_part_id: string; storage_path: string }>();
  return { supabase, image: data };
}

/** Monter ou descendre une photo ; la première sert de couverture. */
export async function movePartImage(input: {
  imageId: string;
  direction: "up" | "down" | "first";
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = z
    .object({ imageId: z.uuid(), direction: z.enum(["up", "down", "first"]) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };
  const { supabase, image } = await findImage(parsed.data.imageId);
  if (!image) return { ok: false, error: "Photo introuvable." };

  const { data: all } = await supabase
    .from("spare_part_images")
    .select("id")
    .eq("spare_part_id", image.spare_part_id)
    .order("position")
    .order("created_at")
    .returns<{ id: string }[]>();
  const ids = (all ?? []).map((i) => i.id);
  const index = ids.indexOf(image.id);
  if (index < 0) return { ok: true };
  if (parsed.data.direction === "first") {
    ids.splice(index, 1);
    ids.unshift(image.id);
  } else {
    const target = parsed.data.direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= ids.length) return { ok: true };
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
  }

  const { error } = await supabase.rpc("reorder_spare_part_images", {
    target_part: image.spare_part_id,
    ordered_ids: ids,
  });
  if (error) return { ok: false, error: dbMessage(error.message) };
  revalidatePart(image.spare_part_id);
  return {
    ok: true,
    message: parsed.data.direction === "first" ? "Photo de couverture définie." : undefined,
  };
}

export async function updatePartImageAlt(input: {
  imageId: string;
  altText: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = z
    .object({
      imageId: z.uuid(),
      altText: z.string().trim().max(160, "160 caractères au maximum."),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("spare_part_images")
    .update({ alt_text: parsed.data.altText || null })
    .eq("id", parsed.data.imageId)
    .select("spare_part_id")
    .returns<{ spare_part_id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  revalidatePart(data[0]!.spare_part_id);
  return { ok: true, message: "Description enregistrée." };
}

export async function deletePartImage(imageId: string): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(imageId).success) return { ok: false, error: REFUSED };
  const { supabase, image } = await findImage(imageId);
  if (!image) return { ok: false, error: "Photo introuvable." };

  const { data, error } = await supabase
    .from("spare_part_images")
    .delete()
    .eq("id", imageId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  await supabase.storage.from(PART_IMAGES_BUCKET).remove([image.storage_path]);

  revalidatePart(image.spare_part_id);
  return { ok: true, message: "Photo supprimée." };
}

// ---------------------------------------------------------------------------
// Catégories
// ---------------------------------------------------------------------------

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Nom de catégorie trop court.")
  .max(60, "60 caractères au maximum.");

function revalidateCategories() {
  updateTag(CACHE_TAGS.parts);
  revalidatePath("/admin/pieces", "layout");
}

export async function createPartCategory(name: string): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = categoryNameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const slug = slugify(parsed.data);
  if (!slug) return { ok: false, error: "Nom de catégorie invalide." };

  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("part_categories")
    .select("id", { count: "exact", head: true });
  const { error } = await supabase
    .from("part_categories")
    .insert({ name: parsed.data, slug, position: ((count ?? 0) + 1) * 10 });
  if (error) return { ok: false, error: dbMessage(error.message) };
  revalidateCategories();
  return { ok: true, message: "Catégorie ajoutée." };
}

export async function updatePartCategory(input: {
  categoryId: string;
  name: string;
  isActive: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = z
    .object({ categoryId: z.uuid(), name: categoryNameSchema, isActive: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  // L'adresse (slug) reste stable : les liens déjà partagés continuent de fonctionner.
  const { data, error } = await supabase
    .from("part_categories")
    .update({ name: parsed.data.name, is_active: parsed.data.isActive })
    .eq("id", parsed.data.categoryId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  revalidateCategories();
  return { ok: true, message: "Catégorie enregistrée." };
}
