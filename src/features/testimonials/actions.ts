"use server";

import { revalidatePath, updateTag } from "next/cache";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  testimonialIdSchema,
  testimonialSchema,
  type TestimonialInput,
} from "@/schemas/testimonial";

/**
 * Gestion des témoignages : Super administrateur et Gestionnaire (niveau « total » sur le
 * contenu du catalogue, comme la RLS de `testimonials`). Jamais supprimés : archivés.
 */

function refresh() {
  updateTag(CACHE_TAGS.testimonials);
  revalidatePath("/admin/temoignages");
}

export async function saveTestimonial(input: TestimonialInput): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  const parsed = testimonialSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Saisie refusée." };
  }
  const v = parsed.data;
  const values = {
    author_name: v.authorName,
    author_city: v.authorCity,
    body: v.body,
    rating: v.rating,
    position: v.position,
    is_published: v.published,
  };
  const supabase = await createSupabaseServerClient();
  const { data, error } = v.id
    ? await supabase
        .from("testimonials")
        .update(values)
        .eq("id", v.id)
        .is("archived_at", null)
        .select("id")
        .returns<{ id: string }[]>()
    : await supabase.from("testimonials").insert(values).select("id").returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  refresh();
  return { ok: true, message: v.id ? "Témoignage modifié." : "Témoignage ajouté." };
}

export async function setTestimonialPublished(
  id: string,
  published: boolean,
): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!testimonialIdSchema.safeParse(id).success)
    return { ok: false, error: "Témoignage invalide." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("testimonials")
    .update({ is_published: published })
    .eq("id", id)
    .is("archived_at", null)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  refresh();
  return { ok: true, message: published ? "Témoignage publié." : "Témoignage retiré du site." };
}

export async function archiveTestimonial(id: string): Promise<ActionResult> {
  const auth = await authorizeAction("vehicles", "full");
  if (!auth.ok) return auth;
  if (!testimonialIdSchema.safeParse(id).success)
    return { ok: false, error: "Témoignage invalide." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("testimonials")
    .update({ is_published: false, archived_at: new Date().toISOString() })
    .eq("id", id)
    .is("archived_at", null)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  refresh();
  return { ok: true, message: "Témoignage archivé." };
}
