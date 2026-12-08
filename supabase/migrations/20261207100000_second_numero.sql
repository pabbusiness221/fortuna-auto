-- =====================================================================
-- Migration : second numéro de téléphone de l'entreprise
-- Tickets  : FA-247 (deuxième numéro affiché sur le site)
-- Objet    : numéro facultatif, affiché à côté du numéro principal (pied de page, page
--            Contact, menu mobile, mentions légales). WhatsApp reste sur le numéro principal.
-- Tables   : public.business_settings (colonne phone_secondary_e164) ; vue
--            business_settings_public complétée (colonne ajoutée en fin de vue, droits conservés).
-- RLS      : aucune politique ajoutée (lecture personnel, modification super admin existantes).
-- =====================================================================

alter table public.business_settings
  add column phone_secondary_e164 public.phone_e164,
  add constraint business_settings_phone_secondary_distinct
    check (phone_secondary_e164 is null or phone_secondary_e164 <> phone_e164);

comment on column public.business_settings.phone_secondary_e164 is
  'Second numéro de téléphone (facultatif), au format E.164. WhatsApp reste sur phone_e164.';

create or replace view public.business_settings_public
with (security_barrier = true)
as
select s.company_name, s.slogan, s.phone_e164, s.contact_email, s.legal_name, s.legal_form,
       s.ninea, s.rccm, s.address, s.opening_hours, s.publication_director,
       s.cancellation_terms, s.refund_terms,
       s.city, s.latitude, s.longitude, s.opening_hours_spec,
       s.facebook_url, s.instagram_url, s.tiktok_url, s.youtube_url,
       s.phone_secondary_e164
from public.business_settings s;
