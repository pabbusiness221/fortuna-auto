import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Paramètres généraux lus depuis `business_settings` (lecture réservée au personnel, RLS). */
export interface GeneralSettings {
  companyName: string;
  slogan: string;
  phoneE164: string;
  contactEmail: string | null;
  openingHours: string | null;
  publicationDirector: string | null;
  waveAccount: string | null;
  orangeMoneyAccount: string | null;
  updatedAt: string | null;
}

export async function getGeneralSettings(): Promise<GeneralSettings | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("business_settings")
    .select(
      "company_name, slogan, phone_e164, contact_email, opening_hours, publication_director, wave_account, orange_money_account, updated_at",
    )
    .maybeSingle<{
      company_name: string;
      slogan: string;
      phone_e164: string;
      contact_email: string | null;
      opening_hours: string | null;
      publication_director: string | null;
      wave_account: string | null;
      orange_money_account: string | null;
      updated_at: string | null;
    }>();
  if (!data) return null;
  return {
    companyName: data.company_name,
    slogan: data.slogan,
    phoneE164: data.phone_e164,
    contactEmail: data.contact_email,
    openingHours: data.opening_hours,
    publicationDirector: data.publication_director,
    waveAccount: data.wave_account,
    orangeMoneyAccount: data.orange_money_account,
    updatedAt: data.updated_at,
  };
}
