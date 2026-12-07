import "server-only";

import {
  parseOpeningHoursSpec,
  toCoordinate,
  type OpeningSlot,
  type SocialLinks,
} from "@/features/site/business-profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Paramètres généraux lus depuis `business_settings` (lecture réservée au personnel, RLS). */
export interface GeneralSettings {
  companyName: string;
  slogan: string;
  phoneE164: string;
  phoneSecondaryE164: string | null;
  contactEmail: string | null;
  openingHours: string | null;
  publicationDirector: string | null;
  waveAccount: string | null;
  orangeMoneyAccount: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  openingHoursSpec: OpeningSlot[] | null;
  social: SocialLinks;
  updatedAt: string | null;
}

export async function getGeneralSettings(): Promise<GeneralSettings | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("business_settings")
    .select(
      "company_name, slogan, phone_e164, phone_secondary_e164, contact_email, opening_hours, publication_director, wave_account, orange_money_account, city, latitude, longitude, opening_hours_spec, facebook_url, instagram_url, tiktok_url, youtube_url, updated_at",
    )
    .maybeSingle<{
      company_name: string;
      slogan: string;
      phone_e164: string;
      phone_secondary_e164: string | null;
      contact_email: string | null;
      opening_hours: string | null;
      publication_director: string | null;
      wave_account: string | null;
      orange_money_account: string | null;
      city: string | null;
      latitude: number | string | null;
      longitude: number | string | null;
      opening_hours_spec: unknown;
      facebook_url: string | null;
      instagram_url: string | null;
      tiktok_url: string | null;
      youtube_url: string | null;
      updated_at: string | null;
    }>();
  if (!data) return null;
  return {
    companyName: data.company_name,
    slogan: data.slogan,
    phoneE164: data.phone_e164,
    phoneSecondaryE164: data.phone_secondary_e164,
    contactEmail: data.contact_email,
    openingHours: data.opening_hours,
    publicationDirector: data.publication_director,
    waveAccount: data.wave_account,
    orangeMoneyAccount: data.orange_money_account,
    city: data.city,
    latitude: toCoordinate(data.latitude),
    longitude: toCoordinate(data.longitude),
    openingHoursSpec: parseOpeningHoursSpec(data.opening_hours_spec),
    social: {
      facebook: data.facebook_url,
      instagram: data.instagram_url,
      tiktok: data.tiktok_url,
      youtube: data.youtube_url,
    },
    updatedAt: data.updated_at,
  };
}
