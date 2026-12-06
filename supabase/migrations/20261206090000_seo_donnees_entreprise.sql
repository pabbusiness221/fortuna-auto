-- =====================================================================
-- Migration : données de l'entreprise pour le référencement (SEO)
-- Tickets  : FA-209 (données de l'entreprise), FA-210 (données structurées), FA-215 (réseaux)
-- Objet    :
--   - Ville, coordonnées GPS, horaires structurés et réseaux sociaux de l'entreprise, tous
--     facultatifs : une valeur absente n'est jamais remplacée par une valeur inventée, elle est
--     simplement omise du site et des données structurées.
--   - Vue business_settings_public complétée (colonnes ajoutées en fin de vue).
-- Tables   : business_settings (colonnes ajoutées) ; aucune nouvelle politique RLS : les
--            politiques existantes (lecture personnel, modification super admin) s'appliquent.
-- =====================================================================

alter table public.business_settings
  add column city text check (city is null or char_length(city) between 1 and 80),
  add column latitude numeric(9, 6) check (latitude is null or latitude between -90 and 90),
  add column longitude numeric(9, 6) check (longitude is null or longitude between -180 and 180),
  -- Horaires structurés : [{ "day": "Monday", "opens": "08:00", "closes": "18:00" }, …].
  -- Le format détaillé est validé par l'application (schéma Zod).
  add column opening_hours_spec jsonb
    check (opening_hours_spec is null or jsonb_typeof(opening_hours_spec) = 'array'),
  add column facebook_url text check (facebook_url is null or facebook_url ~ '^https://'),
  add column instagram_url text check (instagram_url is null or instagram_url ~ '^https://'),
  add column tiktok_url text check (tiktok_url is null or tiktok_url ~ '^https://'),
  add column youtube_url text check (youtube_url is null or youtube_url ~ '^https://'),
  -- Les coordonnées GPS vont toujours par paire.
  add constraint business_settings_geo_pair
    check ((latitude is null) = (longitude is null));

create or replace view public.business_settings_public
with (security_barrier = true)
as
select s.company_name, s.slogan, s.phone_e164, s.contact_email, s.legal_name, s.legal_form,
       s.ninea, s.rccm, s.address, s.opening_hours, s.publication_director,
       s.cancellation_terms, s.refund_terms,
       s.city, s.latitude, s.longitude, s.opening_hours_spec,
       s.facebook_url, s.instagram_url, s.tiktok_url, s.youtube_url
from public.business_settings s;
