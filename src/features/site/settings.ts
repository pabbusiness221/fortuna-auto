import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { CACHE_TAGS, UNAVAILABLE_CACHE_LIFE } from "@/features/catalogue/cache-tags";
import {
  parseOpeningHoursSpec,
  toCoordinate,
  type OpeningSlot,
  type SocialLinks,
} from "@/features/site/business-profile";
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
  /** FA-247 : second numéro, affiché à côté du principal ; WhatsApp reste sur le principal. */
  phoneSecondaryE164: string | null;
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
  /** Référencement (FA-209) : omis du site et des données structurées s'ils sont vides. */
  city: string | null;
  geo: { latitude: number; longitude: number } | null;
  openingHoursSpec: OpeningSlot[] | null;
  social: SocialLinks;
}

const FALLBACK: PublicSettings = {
  companyName: businessDefaults.name,
  slogan: businessDefaults.slogan,
  phoneE164: businessDefaults.phoneE164,
  phoneSecondaryE164: null,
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
  city: null,
  geo: null,
  openingHoursSpec: null,
  social: { facebook: null, instagram: null, tiktok: null, youtube: null },
};

type Row = {
  company_name: string;
  slogan: string;
  phone_e164: string;
  phone_secondary_e164: string | null;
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
  city: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  opening_hours_spec: unknown;
  facebook_url: string | null;
  instagram_url: string | null;
  tiktok_url: string | null;
  youtube_url: string | null;
};

const blank = (v: string | null) => (v && v.trim() ? v.trim() : null);

function toGeo(lat: number | string | null, lng: number | string | null): PublicSettings["geo"] {
  const latitude = toCoordinate(lat);
  const longitude = toCoordinate(lng);
  return latitude !== null && longitude !== null ? { latitude, longitude } : null;
}

export async function getPublicSettings(): Promise<PublicSettings> {
  "use cache";
  cacheTag(CACHE_TAGS.settings);

  const { data, error } = await createSupabasePublicClient()
    .from("business_settings_public")
    .select(
      "company_name, slogan, phone_e164, phone_secondary_e164, contact_email, legal_name, legal_form, ninea, rccm, address, opening_hours, publication_director, cancellation_terms, refund_terms, city, latitude, longitude, opening_hours_spec, facebook_url, instagram_url, tiktok_url, youtube_url",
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
    phoneSecondaryE164: blank(data.phone_secondary_e164),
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
    city: blank(data.city),
    geo: toGeo(data.latitude, data.longitude),
    openingHoursSpec: parseOpeningHoursSpec(data.opening_hours_spec),
    social: {
      facebook: blank(data.facebook_url),
      instagram: blank(data.instagram_url),
      tiktok: blank(data.tiktok_url),
      youtube: blank(data.youtube_url),
    },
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
