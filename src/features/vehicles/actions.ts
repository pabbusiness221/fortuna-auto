"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { COST_DOCUMENT_TYPES } from "@/features/vehicles/documents";
import { VEHICLE_DOCUMENTS_BUCKET, VEHICLE_IMAGES_BUCKET } from "@/features/vehicles/images";
import {
  MAX_UPLOAD_BYTES,
  detectDocumentType,
  processVehicleImage,
} from "@/features/vehicles/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  commercialChangeSchema,
  publicationChangeSchema,
  vehicleDocumentMetaSchema,
  vehiclePrivateSchema,
  vehicleSchema,
  type VehicleFormInput,
  type VehicleFormOutput,
  type VehiclePrivateInput,
} from "@/schemas/vehicle";

/**
 * Actions de l'administration des véhicules (FA-054 à FA-066).
 *
 * Chaque action revérifie la permission (serveur), puis la base l'applique de nouveau : RLS
 * (Super admin et Gestionnaire seuls en écriture), triggers d'état et de gel des archivés,
 * historique et journal d'activité. Aucune n'utilise la clé service_role.
 */

const idSchema = z.uuid();
const REFUSED = "Modification refusée.";

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Données invalides.";
}

/** Traduit les erreurs de la base en messages compréhensibles (jamais le message brut). */
function dbMessage(message: string | undefined): string {
  if (!message) return REFUSED;
  if (message.includes("archivé")) return "Véhicule archivé : il n'est plus modifiable.";
  if (message.includes("Transition")) return "Ce changement d'état n'est pas autorisé.";
  if (message.includes("vehicles_model_id_brand_id_fkey"))
    return "Ce modèle n'appartient pas à la marque.";
  if (message.includes("Gestionnaire")) return "Le Gestionnaire ne modifie pas les prix d'achat.";
  return REFUSED;
}

function toVehicleRow(v: VehicleFormOutput) {
  return {
    brand_id: v.brandId,
    model_id: v.modelId,
    version: v.version,
    year: v.year,
    condition: v.condition,
    category_id: v.categoryId,
    mileage_km: v.mileageKm,
    fuel: v.fuel,
    transmission: v.transmission,
    engine_displacement_cc: v.engineDisplacementCc,
    power_hp: v.powerHp,
    color: v.color,
    seats: v.seats,
    doors: v.doors,
    origin_country: v.originCountry,
    price_minor: v.priceMinor,
    currency_code: v.currency,
    deposit_override_minor: v.depositOverrideMinor,
    description: v.description,
    video_url: v.videoUrl,
  };
}

/** Administration rafraîchie, et site public mis à jour dès la requête suivante (FA-067). */
function revalidateVehicle(id?: string) {
  updateTag(CACHE_TAGS.catalogue);
  revalidatePath("/admin/vehicules");
  if (id) revalidatePath(`/admin/vehicules/${id}`);
}

// ---------------------------------------------------------------------------
// Fiche (FA-054, FA-055, FA-062)
// ---------------------------------------------------------------------------

export async function createVehicle(input: VehicleFormInput): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .insert(toVehicleRow(parsed.data))
    .select("id")
    .single<{ id: string }>();
  if (error || !data) return { ok: false, error: dbMessage(error?.message) };

  revalidateVehicle();
  redirect(`/admin/vehicules/${data.id}?cree=1`);
}

export async function updateVehicle(
  vehicleId: string,
  input: VehicleFormInput,
): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(vehicleId).success) return { ok: false, error: REFUSED };
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update(toVehicleRow(parsed.data))
    .eq("id", vehicleId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };

  revalidateVehicle(vehicleId);
  return { ok: true, message: "Fiche enregistrée." };
}

// ---------------------------------------------------------------------------
// États (FA-056, FA-063, FA-064, FA-065)
// ---------------------------------------------------------------------------

async function updateVehicleColumns(
  vehicleId: string,
  values: Record<string, unknown>,
  message: string,
): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update(values)
    .eq("id", vehicleId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  revalidateVehicle(vehicleId);
  return { ok: true, message };
}

/** Publier, dépublier ou archiver (définitif). Transitions contrôlées par la base. */
export async function changePublication(input: {
  vehicleId: string;
  status: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = publicationChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };
  const messages = {
    draft: "Repassé en brouillon.",
    published: "Annonce publiée.",
    unpublished: "Annonce dépubliée.",
    archived: "Véhicule archivé.",
  } as const;
  return updateVehicleColumns(
    parsed.data.vehicleId,
    { publication_status: parsed.data.status },
    messages[parsed.data.status],
  );
}

export async function changeCommercialStatus(input: {
  vehicleId: string;
  status: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = commercialChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };
  return updateVehicleColumns(
    parsed.data.vehicleId,
    { commercial_status: parsed.data.status },
    "Statut commercial modifié.",
  );
}

export async function setFeatured(input: {
  vehicleId: string;
  featured: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = z.object({ vehicleId: z.uuid(), featured: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };
  return updateVehicleColumns(
    parsed.data.vehicleId,
    { is_featured: parsed.data.featured },
    parsed.data.featured ? "Véhicule mis en vedette." : "Véhicule retiré des vedettes.",
  );
}

/**
 * Suppression définitive : brouillons uniquement, par le Super administrateur (RLS). Tout
 * autre véhicule s'archive (section 6). Les fichiers du véhicule sont retirés du stockage.
 */
export async function deleteDraftVehicle(vehicleId: string): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(vehicleId).success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const [images, documents] = await Promise.all([
    supabase.from("vehicle_images").select("storage_path").eq("vehicle_id", vehicleId),
    supabase.from("vehicle_documents").select("storage_path").eq("vehicle_id", vehicleId),
  ]);
  const { data, error } = await supabase
    .from("vehicles")
    .delete()
    .eq("id", vehicleId)
    .eq("publication_status", "draft")
    .select("id");
  if (error || !data?.length) {
    return {
      ok: false,
      error: "Seul un brouillon sans réservation peut être supprimé : archivez-le.",
    };
  }

  const imagePaths = (images.data ?? []).map((i) => i.storage_path as string);
  const documentPaths = (documents.data ?? []).map((d) => d.storage_path as string);
  if (imagePaths.length) await supabase.storage.from(VEHICLE_IMAGES_BUCKET).remove(imagePaths);
  if (documentPaths.length) {
    await supabase.storage.from(VEHICLE_DOCUMENTS_BUCKET).remove(documentPaths);
  }

  revalidateVehicle();
  redirect("/admin/vehicules?supprime=1");
}

// ---------------------------------------------------------------------------
// Données internes (FA-063 origine commerciale ; FA-185 prix d'achat)
// ---------------------------------------------------------------------------

export async function updateVehiclePrivate(
  vehicleId: string,
  input: VehiclePrivateInput,
): Promise<ActionResult> {
  // Gestionnaire (lecture des coûts) : origine et notes ; Super admin et Comptable : tout.
  const auth = await authorizeAction("vehicle_costs", "read");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(vehicleId).success) return { ok: false, error: REFUSED };
  const parsed = vehiclePrivateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const v = parsed.data;
  const canEditCosts = auth.user.role === "super_admin" || auth.user.role === "accountant";
  const values: Record<string, unknown> = {
    commercial_origin: v.commercialOrigin,
    internal_notes: v.internalNotes,
  };
  if (canEditCosts) {
    Object.assign(values, {
      supplier_name: v.supplierName,
      purchase_price_minor: v.purchasePriceMinor,
      purchase_currency_code: v.purchaseCurrency,
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicle_private")
    .update(values)
    .eq("vehicle_id", vehicleId)
    .select("vehicle_id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };

  revalidateVehicle(vehicleId);
  return { ok: true, message: "Données internes enregistrées." };
}

// ---------------------------------------------------------------------------
// Photos (FA-057, FA-058)
// ---------------------------------------------------------------------------

export async function uploadVehicleImage(formData: FormData): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;

  const vehicleId = formData.get("vehicleId");
  const file = formData.get("file");
  if (!idSchema.safeParse(vehicleId).success || !(file instanceof File)) {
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
  const path = `${vehicleId as string}/${randomUUID()}.webp`;
  const upload = await supabase.storage
    .from(VEHICLE_IMAGES_BUCKET)
    .upload(path, image.data, { contentType: "image/webp", cacheControl: "31536000" });
  if (upload.error)
    return { ok: false, error: "Envoi refusé (véhicule archivé ou droits insuffisants)." };

  const { count } = await supabase
    .from("vehicle_images")
    .select("id", { count: "exact", head: true })
    .eq("vehicle_id", vehicleId as string);
  const position = count ?? 0;
  const { error } = await supabase.from("vehicle_images").insert({
    vehicle_id: vehicleId,
    storage_path: path,
    position,
    is_cover: position === 0, // la première photo devient la couverture
  });
  if (error) {
    await supabase.storage.from(VEHICLE_IMAGES_BUCKET).remove([path]);
    return { ok: false, error: dbMessage(error.message) };
  }

  revalidateVehicle(vehicleId as string);
  return { ok: true, message: "Photo ajoutée." };
}

async function imageVehicle(imageId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("vehicle_images")
    .select("id, vehicle_id, storage_path, is_cover")
    .eq("id", imageId)
    .maybeSingle<{ id: string; vehicle_id: string; storage_path: string; is_cover: boolean }>();
  return { supabase, image: data };
}

export async function setVehicleCover(imageId: string): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(imageId).success) return { ok: false, error: REFUSED };
  const { supabase, image } = await imageVehicle(imageId);
  if (!image) return { ok: false, error: "Photo introuvable." };

  const { error } = await supabase.rpc("set_vehicle_cover", { image_id: imageId });
  if (error) return { ok: false, error: dbMessage(error.message) };
  revalidateVehicle(image.vehicle_id);
  return { ok: true, message: "Photo de couverture définie." };
}

export async function moveVehicleImage(input: {
  imageId: string;
  direction: "up" | "down";
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = z
    .object({ imageId: z.uuid(), direction: z.enum(["up", "down"]) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };
  const { supabase, image } = await imageVehicle(parsed.data.imageId);
  if (!image) return { ok: false, error: "Photo introuvable." };

  const { data: all } = await supabase
    .from("vehicle_images")
    .select("id")
    .eq("vehicle_id", image.vehicle_id)
    .order("position")
    .order("created_at")
    .returns<{ id: string }[]>();
  const ids = (all ?? []).map((i) => i.id);
  const index = ids.indexOf(image.id);
  const target = parsed.data.direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return { ok: true };
  [ids[index], ids[target]] = [ids[target]!, ids[index]!];

  const { error } = await supabase.rpc("reorder_vehicle_images", {
    target_vehicle: image.vehicle_id,
    ordered_ids: ids,
  });
  if (error) return { ok: false, error: dbMessage(error.message) };
  revalidateVehicle(image.vehicle_id);
  return { ok: true };
}

export async function updateImageAlt(input: {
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
    .from("vehicle_images")
    .update({ alt_text: parsed.data.altText || null })
    .eq("id", parsed.data.imageId)
    .select("vehicle_id")
    .returns<{ vehicle_id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  revalidateVehicle(data[0]!.vehicle_id);
  return { ok: true, message: "Description enregistrée." };
}

export async function deleteVehicleImage(imageId: string): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(imageId).success) return { ok: false, error: REFUSED };
  const { supabase, image } = await imageVehicle(imageId);
  if (!image) return { ok: false, error: "Photo introuvable." };

  const { data, error } = await supabase
    .from("vehicle_images")
    .delete()
    .eq("id", imageId)
    .select("id");
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  await supabase.storage.from(VEHICLE_IMAGES_BUCKET).remove([image.storage_path]);

  // La couverture supprimée est remplacée par la première photo restante.
  if (image.is_cover) {
    const { data: next } = await supabase
      .from("vehicle_images")
      .select("id")
      .eq("vehicle_id", image.vehicle_id)
      .order("position")
      .limit(1)
      .returns<{ id: string }[]>();
    if (next?.[0]) await supabase.rpc("set_vehicle_cover", { image_id: next[0].id });
  }

  revalidateVehicle(image.vehicle_id);
  return { ok: true, message: "Photo supprimée." };
}

// ---------------------------------------------------------------------------
// Documents (FA-059)
// ---------------------------------------------------------------------------

export async function uploadVehicleDocument(formData: FormData): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;

  const meta = vehicleDocumentMetaSchema.safeParse({
    vehicleId: formData.get("vehicleId"),
    title: formData.get("title"),
    documentType: formData.get("documentType"),
    isPublic: formData.get("isPublic") === "true",
  });
  if (!meta.success) return { ok: false, error: firstIssue(meta.error) };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "Fichier vide ou trop lourd (4 Mo au maximum)." };
  }
  const { vehicleId, title, documentType } = meta.data;
  const isPublic = meta.data.isPublic && !COST_DOCUMENT_TYPES.includes(documentType);

  const bytes = await file.arrayBuffer();
  const kind = detectDocumentType(bytes);
  if (!kind) return { ok: false, error: "Format accepté : PDF, JPEG ou PNG." };

  const supabase = await createSupabaseServerClient();
  const path = `${vehicleId}/${randomUUID()}.${kind.ext}`;
  const upload = await supabase.storage
    .from(VEHICLE_DOCUMENTS_BUCKET)
    .upload(path, bytes, { contentType: kind.mime });
  if (upload.error)
    return { ok: false, error: "Envoi refusé (véhicule archivé ou droits insuffisants)." };

  const { error } = await supabase.from("vehicle_documents").insert({
    vehicle_id: vehicleId,
    title,
    document_type: documentType,
    is_public: isPublic,
    storage_path: path,
  });
  if (error) {
    await supabase.storage.from(VEHICLE_DOCUMENTS_BUCKET).remove([path]);
    return { ok: false, error: dbMessage(error.message) };
  }

  revalidateVehicle(vehicleId);
  return { ok: true, message: "Document ajouté." };
}

export async function setDocumentPublic(input: {
  documentId: string;
  isPublic: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = z.object({ documentId: z.uuid(), isPublic: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicle_documents")
    .update({ is_public: parsed.data.isPublic })
    .eq("id", parsed.data.documentId)
    .select("vehicle_id")
    .returns<{ vehicle_id: string }[]>();
  if (error || !data?.length) {
    return {
      ok: false,
      error: error?.message.includes("invoice_private")
        ? "Une facture d'achat ne peut pas être publiée."
        : dbMessage(error?.message),
    };
  }
  revalidateVehicle(data[0]!.vehicle_id);
  return { ok: true, message: parsed.data.isPublic ? "Document publiable." : "Document interne." };
}

export async function deleteVehicleDocument(documentId: string): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!idSchema.safeParse(documentId).success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vehicle_documents")
    .delete()
    .eq("id", documentId)
    .select("vehicle_id, storage_path")
    .returns<{ vehicle_id: string; storage_path: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error?.message) };
  await supabase.storage.from(VEHICLE_DOCUMENTS_BUCKET).remove([data[0]!.storage_path]);

  revalidateVehicle(data[0]!.vehicle_id);
  return { ok: true, message: "Document supprimé." };
}
