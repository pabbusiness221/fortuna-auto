"use server";

import { revalidatePath, updateTag } from "next/cache";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generalSettingsSchema, type GeneralSettingsInput } from "@/schemas/settings";

/**
 * Enregistre les paramètres généraux (FA-134). Super administrateur seulement : vérifié ici et
 * par la RLS de `business_settings` ; la modification est journalisée par la base.
 */
export async function saveGeneralSettings(input: GeneralSettingsInput): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const parsed = generalSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Saisie refusée." };
  }
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("business_settings")
    .update({
      company_name: v.companyName,
      slogan: v.slogan,
      phone_e164: v.phone,
      phone_secondary_e164: v.phoneSecondary,
      contact_email: v.contactEmail,
      opening_hours: v.openingHours,
      publication_director: v.publicationDirector,
      wave_account: v.waveAccount,
      orange_money_account: v.orangeMoneyAccount,
      city: v.city,
      latitude: v.latitude,
      longitude: v.longitude,
      opening_hours_spec: v.openingHoursSpec.length > 0 ? v.openingHoursSpec : null,
      facebook_url: v.facebookUrl,
      instagram_url: v.instagramUrl,
      tiktok_url: v.tiktokUrl,
      youtube_url: v.youtubeUrl,
    })
    .eq("id", true)
    .select("id")
    .returns<{ id: boolean }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  updateTag(CACHE_TAGS.settings);
  revalidatePath("/admin/parametres");
  return { ok: true, message: "Paramètres enregistrés. Le site public est mis à jour." };
}
