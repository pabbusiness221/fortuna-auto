import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { CACHE_TAGS, UNAVAILABLE_CACHE_LIFE } from "@/features/catalogue/cache-tags";
import { businessDefaults } from "@/lib/business-defaults";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/**
 * Coordonnées publiques de l'entreprise (FA-177, section 1.1) lues dans `business_settings_public`.
 * Une valeur absente en base reste `null` : la page affiche « à compléter » au lieu d'inventer.
 * Si la base est injoignable, le téléphone et le nom de repli (`businessDefaults`) sont utilisés.
 */
export interface PublicSettings {
  companyName: string;
  slogan: string;
  phoneE164: string;
  contactEmail: string | null;
  legalName: string | null;
  legalForm: string | null;
  ninea: string | null;
  rccm: string | null;
  address: string | null;
  openingHours: string | null;
  publicationDirector: string | null;
  /** Conditions d'annulation et de remboursement des réservations (section 4.5). */
  cancellationTerms: string | null;
  refundTerms: string | null;
}

const FALLBACK: PublicSettings = {
  companyName: businessDefaults.name,
  slogan: businessDefaults.slogan,
  phoneE164: businessDefaults.phoneE164,
  contactEmail: null,
  legalName: null,
  legalForm: null,
  ninea: null,
  rccm: null,
  address: null,
  openingHours: null,
  publicationDirector: null,
  cancellationTerms: null,
  refundTerms: null,
};

type Row = {
  company_name: string;
  slogan: string;
  phone_e164: string;
  contact_email: string | null;
  legal_name: string | null;
  legal_form: string | null;
  ninea: string | null;
  rccm: string | null;
  address: string | null;
  opening_hours: string | null;
  publication_director: string | null;
  cancellation_terms: string | null;
  refund_terms: string | null;
};

const blank = (v: string | null) => (v && v.trim() ? v.trim() : null);

export async function getPublicSettings(): Promise<PublicSettings> {
  "use cache";
  cacheTag(CACHE_TAGS.settings);

  const { data, error } = await createSupabasePublicClient()
    .from("business_settings_public")
    .select(
      "company_name, slogan, phone_e164, contact_email, legal_name, legal_form, ninea, rccm, address, opening_hours, publication_director, cancellation_terms, refund_terms",
    )
    .maybeSingle<Row>();
  if (error || !data) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return FALLBACK;
  }
  cacheLife("days");
  return {
    companyName: data.company_name,
    slogan: data.slogan,
    phoneE164: data.phone_e164,
    contactEmail: blank(data.contact_email),
    legalName: blank(data.legal_name),
    legalForm: blank(data.legal_form),
    ninea: blank(data.ninea),
    rccm: blank(data.rccm),
    address: blank(data.address),
    openingHours: blank(data.opening_hours),
    publicationDirector: blank(data.publication_director),
    cancellationTerms: blank(data.cancellation_terms),
    refundTerms: blank(data.refund_terms),
  };
}

export interface PublicTestimonial {
  id: string;
  author_name: string;
  author_city: string | null;
  body: string;
  rating: number | null;
}

/** Témoignages publiés (FA-026) ; aucun témoignage fictif n'est affiché. */
export async function listTestimonials(limit: number): Promise<PublicTestimonial[]> {
  "use cache";
  cacheTag(CACHE_TAGS.testimonials);

  const { data, error } = await createSupabasePublicClient()
    .from("testimonials_public")
    .select("id, author_name, author_city, body, rating")
    .order("position")
    .order("id")
    .limit(limit)
    .returns<PublicTestimonial[]>();
  if (error) {
    cacheLife(UNAVAILABLE_CACHE_LIFE);
    return [];
  }
  cacheLife("days");
  return data ?? [];
}
