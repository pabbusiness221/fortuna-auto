-- =====================================================================
-- Migration : date de mise à jour des fiches publiées (plan du site)
-- Tickets  : FA-212 (plan du site : lastModified réel des fiches et des pages marques)
-- Objet    : la vue vehicles_public expose updated_at (colonne publiable de public.vehicles,
--            qui ne contient que des données publiables ; les données internes sont dans
--            vehicle_private). Colonne ajoutée en fin de vue, définition inchangée sinon.
-- Tables   : aucune ; vue vehicles_public remplacée (droits conservés).
-- =====================================================================

create or replace view public.vehicles_public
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
  cover.alt_text as cover_image_alt,
  v.updated_at
from public.vehicles v
join public.brands b on b.id = v.brand_id
join public.vehicle_models m on m.id = v.model_id
join public.currencies cur on cur.code = v.currency_code
left join public.vehicle_categories c on c.id = v.category_id
left join public.vehicle_images cover on cover.vehicle_id = v.id and cover.is_cover
where v.publication_status = 'published';
