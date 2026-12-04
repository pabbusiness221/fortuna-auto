-- =====================================================================
-- Migration : vues publiques
-- Tickets  : FA-178, section 4.2 « Données publiques et données privées », 14.3
-- Objet    : le site public lit UNIQUEMENT ces vues, à colonnes explicites. La RLS filtre des
--            lignes, pas des colonnes : le rôle anonyme n'a aucun droit sur les tables
--            véhicules (voir 20261205090800_rls.sql).
-- Sécurité : vues exécutées avec les droits de leur propriétaire (comportement par défaut,
--            security_invoker désactivé) afin d'exposer ces colonnes sans ouvrir les tables.
--            L'alerte « security definer view » du conseiller Supabase est donc attendue ici.
--            security_barrier empêche de contourner le filtre par des fonctions de l'appelant.
--            Ne JAMAIS y ajouter une colonne de vehicle_private.
-- =====================================================================

create view public.vehicles_public
with (security_barrier = true)
as
select
  v.id,
  v.reference,
  v.brand_id,
  b.name as brand_name,
  b.slug as brand_slug,
  v.model_id,
  m.name as model_name,
  m.slug as model_slug,
  v.version,
  v.year,
  v.condition,
  v.category_id,
  c.name as category_name,
  c.slug as category_slug,
  v.mileage_km,
  v.fuel,
  v.transmission,
  v.engine_displacement_cc,
  v.power_hp,
  v.color,
  v.seats,
  v.doors,
  v.origin_country,
  v.price_minor,
  v.currency_code,
  cur.decimals as currency_decimals,
  v.description,
  v.video_url,
  v.is_featured,
  v.deposit_override_minor,
  v.commercial_status,
  v.published_at,
  cover.storage_path as cover_image_path,
  cover.alt_text as cover_image_alt
from public.vehicles v
join public.brands b on b.id = v.brand_id
join public.vehicle_models m on m.id = v.model_id
join public.currencies cur on cur.code = v.currency_code
left join public.vehicle_categories c on c.id = v.category_id
left join public.vehicle_images cover on cover.vehicle_id = v.id and cover.is_cover
where v.publication_status = 'published';

comment on view public.vehicles_public is
  'Catalogue public : véhicules publiés, colonnes publiables uniquement (FA-178).';

create view public.vehicle_images_public
with (security_barrier = true)
as
select i.id, i.vehicle_id, i.storage_path, i.alt_text, i.position, i.is_cover
from public.vehicle_images i
join public.vehicles v on v.id = i.vehicle_id
where v.publication_status = 'published';

create view public.vehicle_documents_public
with (security_barrier = true)
as
select d.id, d.vehicle_id, d.title, d.document_type, d.storage_path
from public.vehicle_documents d
join public.vehicles v on v.id = d.vehicle_id
where v.publication_status = 'published' and d.is_public;

create view public.testimonials_public
with (security_barrier = true)
as
select t.id, t.author_name, t.author_city, t.body, t.rating, t.position
from public.testimonials t
where t.is_published;

-- Coordonnées publiques de l'entreprise (comptes de paiement et données internes exclus).
create view public.business_settings_public
with (security_barrier = true)
as
select s.company_name, s.slogan, s.phone_e164, s.contact_email, s.legal_name, s.legal_form,
       s.ninea, s.rccm, s.address, s.opening_hours, s.publication_director
from public.business_settings s;
