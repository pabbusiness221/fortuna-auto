-- =====================================================================
-- Données de démonstration (FA-044) – développement et tests UNIQUEMENT.
-- Exécuté par `npm run db:reset` après les migrations, et par le banc de test (tests/db).
-- Aucune donnée réelle : véhicules, prix et coûts sont fictifs.
-- =====================================================================

insert into public.vehicle_categories (name, slug, position) values
  ('SUV', 'suv', 1),
  ('Berline', 'berline', 2),
  ('4x4', '4x4', 3),
  ('Citadine', 'citadine', 4),
  ('Pick-up', 'pick-up', 5),
  ('Monospace', 'monospace', 6),
  ('Coupé', 'coupe', 7),
  ('Utilitaire', 'utilitaire', 8);

insert into public.brands (name, slug) values
  ('Toyota', 'toyota'),
  ('Mercedes-Benz', 'mercedes-benz'),
  ('Hyundai', 'hyundai'),
  ('Kia', 'kia'),
  ('BMW', 'bmw'),
  ('Peugeot', 'peugeot'),
  ('Nissan', 'nissan'),
  ('Ford', 'ford'),
  ('Land Rover', 'land-rover'),
  ('Lexus', 'lexus');

insert into public.vehicle_models (brand_id, name, slug)
select b.id, m.name, m.slug
from (values
  ('toyota', 'Land Cruiser', 'land-cruiser'),
  ('toyota', 'RAV4', 'rav4'),
  ('toyota', 'Hilux', 'hilux'),
  ('toyota', 'Corolla', 'corolla'),
  ('mercedes-benz', 'Classe E', 'classe-e'),
  ('mercedes-benz', 'GLE', 'gle'),
  ('hyundai', 'Tucson', 'tucson'),
  ('hyundai', 'Santa Fe', 'santa-fe'),
  ('kia', 'Sportage', 'sportage'),
  ('bmw', 'X5', 'x5'),
  ('peugeot', '3008', '3008'),
  ('nissan', 'Patrol', 'patrol'),
  ('ford', 'Ranger', 'ranger'),
  ('land-rover', 'Range Rover Sport', 'range-rover-sport'),
  ('lexus', 'LX', 'lx')
) as m (brand_slug, name, slug)
join public.brands b on b.slug = m.brand_slug;

-- Véhicules fictifs : publiés, brouillon, en importation.
insert into public.vehicles (
  brand_id, model_id, version, year, condition, category_id, mileage_km, fuel, transmission,
  engine_displacement_cc, power_hp, color, seats, doors, origin_country, price_minor,
  currency_code, description, is_featured, publication_status, commercial_status
)
select b.id, m.id, v.version, v.year, v.condition::public.vehicle_condition, c.id, v.mileage_km,
       v.fuel::public.fuel_type, v.transmission::public.transmission_type, v.cc, v.hp, v.color,
       v.seats, v.doors, v.origin, v.price_minor, v.currency, v.description, v.featured,
       v.publication::public.publication_status, v.commercial::public.commercial_status
from (values
  ('mercedes-benz', 'classe-e', 'berline', 'E 300 AMG Line', 2023, 'used', 28500, 'petrol', 'automatic', 1991, 258, 'Noir obsidienne', 5, 4, 'DE', 32500000::bigint, 'XOF', 'Berline premium, entretien constructeur, historique complet.', true, 'published', 'available'),
  ('toyota', 'land-cruiser', '4x4', 'VX 3.3 D', 2025, 'new', null, 'diesel', 'automatic', 3346, 309, 'Blanc nacré', 7, 5, 'AE', 8950000::bigint, 'EUR', 'Neuf, importé des Émirats, garantie à confirmer.', true, 'published', 'in_import'),
  ('hyundai', 'tucson', 'suv', 'Hybride Executive', 2024, 'used', 12000, 'hybrid', 'automatic', 1598, 230, 'Gris titane', 5, 5, 'KR', 21000000::bigint, 'XOF', 'Hybride économique, première main.', false, 'published', 'available'),
  ('toyota', 'hilux', 'pick-up', 'Double cabine 2.8 D-4D', 2022, 'used', 64000, 'diesel', 'manual', 2755, 204, 'Blanc', 5, 4, 'JP', 18500000::bigint, 'XOF', 'Robuste, idéal chantier et brousse.', false, 'published', 'available'),
  ('kia', 'sportage', 'suv', 'GT Line', 2023, 'used', 30500, 'petrol', 'automatic', 1598, 180, 'Rouge', 5, 5, 'BE', 17900000::bigint, 'XOF', 'Brouillon en cours de préparation.', false, 'draft', 'available'),
  ('land-rover', 'range-rover-sport', 'suv', 'P400 HSE', 2021, 'used', 41000, 'petrol', 'automatic', 2996, 400, 'Vert Belgravia', 5, 5, 'GB', 6450000::bigint, 'EUR', 'Véhicule dépublié en attente de photos.', false, 'unpublished', 'unavailable')
) as v (brand_slug, model_slug, category_slug, version, year, condition, mileage_km, fuel, transmission, cc, hp, color, seats, doors, origin, price_minor, currency, description, featured, publication, commercial)
join public.brands b on b.slug = v.brand_slug
join public.vehicle_models m on m.brand_id = b.id and m.slug = v.model_slug
join public.vehicle_categories c on c.slug = v.category_slug;

-- Données privées fictives (origine, fournisseur, prix d'achat).
update public.vehicle_private p
set commercial_origin = 'own_stock',
    supplier_name = 'Fournisseur fictif',
    purchase_price_minor = v.price_minor * 80 / 100,
    purchase_currency_code = v.currency_code
from public.vehicles v
where v.id = p.vehicle_id;

insert into public.vehicle_images (vehicle_id, storage_path, alt_text, position, is_cover)
select v.id, 'demo/' || v.reference || '/couverture.jpg', 'Photo de démonstration', 0, true
from public.vehicles v;

insert into public.testimonials (author_name, author_city, body, rating, is_published, position) values
  ('Client de démonstration', 'Dakar', 'Témoignage fictif affiché en développement uniquement.', 5, true, 1),
  ('Témoignage masqué', 'Thiès', 'Non publié : ne doit pas apparaître sur le site.', 4, false, 2);
