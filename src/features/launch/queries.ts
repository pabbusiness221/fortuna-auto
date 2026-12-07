import "server-only";

import { vehicleSlug } from "@/features/catalogue/vehicle-url";
import { parseOpeningHoursSpec } from "@/features/site/business-profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { isDemoTestimonial, isDemoVehicle } from "./demo-data.mjs";
import type { LaunchData } from "./readiness";

type SettingsRow = {
  legal_name: string | null;
  legal_form: string | null;
  ninea: string | null;
  rccm: string | null;
  address: string | null;
  opening_hours: string | null;
  city: string | null;
  opening_hours_spec: unknown;
  contact_email: string | null;
  publication_director: string | null;
  wave_account: string | null;
  orange_money_account: string | null;
  deposit_default_xof_minor: number | string | null;
  reservation_validity_hours: number | null;
  payment_delay_hours: number | null;
  cancellation_terms: string | null;
  refund_terms: string | null;
  invoice_tax_mention: string | null;
};

type VehicleRow = {
  reference: string;
  version: string | null;
  year: number;
  description: string | null;
  brand: { name: string } | null;
  model: { name: string } | null;
  images: { storage_path: string; alt_text: string | null }[];
};

/** Références des véhicules issus de supabase/seed.sql (FA-226), publiés ou non. */
function demoVehicleReferences(rows: VehicleRow[]): string[] {
  return rows
    .filter((v) =>
      isDemoVehicle({
        slug: vehicleSlug({
          reference: v.reference,
          brand_name: v.brand?.name ?? "",
          model_name: v.model?.name ?? "",
          version: v.version,
          year: v.year,
        }),
        description: v.description,
        images: v.images.map((i) => ({ storagePath: i.storage_path, altText: i.alt_text })),
      }),
    )
    .map((v) => v.reference)
    .sort();
}

/**
 * Données du contrôle de mise en ligne (FA-174). Lecture réservée au Super administrateur par la
 * RLS ; aucune écriture. Renvoie `null` si les paramètres sont illisibles.
 */
export async function getLaunchData(): Promise<LaunchData | null> {
  const supabase = await createSupabaseServerClient();
  const [settings, tiers, vehicles, admins, allVehicles, testimonials] = await Promise.all([
    supabase
      .from("business_settings")
      .select(
        "legal_name, legal_form, ninea, rccm, address, opening_hours, city, opening_hours_spec, contact_email, publication_director, wave_account, orange_money_account, deposit_default_xof_minor, reservation_validity_hours, payment_delay_hours, cancellation_terms, refund_terms, invoice_tax_mention",
      )
      .maybeSingle<SettingsRow>(),
    supabase.from("deposit_tiers").select("id", { count: "exact", head: true }),
    supabase
      .from("vehicles")
      .select("id", { count: "exact", head: true })
      .eq("publication_status", "published"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin")
      .eq("is_active", true),
    // Données de démonstration (FA-226) : lecture seule, rien n'est supprimé.
    supabase
      .from("vehicles")
      .select(
        "reference, version, year, description, brand:brands(name), model:vehicle_models(name), images:vehicle_images(storage_path, alt_text)",
      )
      .returns<VehicleRow[]>(),
    supabase
      .from("testimonials")
      .select("author_name, body")
      .returns<{ author_name: string; body: string }[]>(),
  ]);
  const s = settings.data;
  if (!s) return null;
  return {
    settings: {
      legalName: s.legal_name,
      legalForm: s.legal_form,
      ninea: s.ninea,
      rccm: s.rccm,
      address: s.address,
      openingHours: s.opening_hours,
      city: s.city,
      hasOpeningHoursSpec: parseOpeningHoursSpec(s.opening_hours_spec) !== null,
      contactEmail: s.contact_email,
      publicationDirector: s.publication_director,
      waveAccount: s.wave_account,
      orangeMoneyAccount: s.orange_money_account,
      depositDefaultXofMinor:
        s.deposit_default_xof_minor === null ? null : BigInt(s.deposit_default_xof_minor),
      reservationValidityHours: s.reservation_validity_hours,
      paymentDelayHours: s.payment_delay_hours,
      cancellationTerms: s.cancellation_terms,
      refundTerms: s.refund_terms,
      invoiceTaxMention: s.invoice_tax_mention,
    },
    depositTierCount: tiers.count ?? 0,
    publishedVehicleCount: vehicles.count ?? 0,
    activeSuperAdminCount: admins.count ?? 0,
    demoVehicleReferences: demoVehicleReferences(allVehicles.data ?? []),
    demoTestimonialCount: (testimonials.data ?? []).filter((t) =>
      isDemoTestimonial({ authorName: t.author_name, body: t.body }),
    ).length,
  };
}
