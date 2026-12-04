-- =====================================================================
-- Migration : véhicules
-- Tickets  : FA-032, FA-040, FA-043, FA-179 (données privées isolées), FA-180 (historique)
-- Objet    : marques, modèles, catégories, véhicules (données publiables), vehicle_private
--            (origine commerciale, prix d'achat : accès restreint), photos, documents,
--            historique des états (section 4.2 : trois axes indépendants).
-- Règles   : suppression interdite dès qu'une réservation ou une vente existe (FK restrict
--            dans les migrations suivantes) ; transitions d'état contrôlées par trigger.
-- =====================================================================

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index brands_name_unique_idx on public.brands (lower(name));

create table public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete restrict,
  name text not null check (length(trim(name)) > 0),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (brand_id, slug),
  -- Permet de garantir, côté véhicule, que le modèle appartient à la marque.
  unique (id, brand_id)
);
create unique index vehicle_models_brand_name_unique_idx
  on public.vehicle_models (brand_id, lower(name));

create table public.vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position smallint not null default 0
);

-- Axes d'état (section 4.2) : valeurs identiques à src/features/vehicles/status.ts.
create type public.vehicle_condition as enum ('new', 'used');
create type public.fuel_type as enum ('petrol', 'diesel', 'hybrid', 'plug_in_hybrid', 'electric', 'other');
create type public.transmission_type as enum ('automatic', 'manual');
create type public.publication_status as enum ('draft', 'published', 'unpublished', 'archived');
create type public.commercial_status as enum ('in_import', 'available', 'reserved', 'sold', 'unavailable');
create type public.commercial_origin as enum ('own_stock', 'brokerage', 'customer_order');

create sequence public.vehicle_reference_seq;

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('VEH', 'public.vehicle_reference_seq'),
  brand_id uuid not null references public.brands (id) on delete restrict,
  model_id uuid not null,
  version text,
  year smallint not null check (year between 1950 and 2100),
  condition public.vehicle_condition not null,
  category_id uuid references public.vehicle_categories (id) on delete set null,
  mileage_km integer check (mileage_km >= 0),
  fuel public.fuel_type not null,
  transmission public.transmission_type not null,
  engine_displacement_cc integer check (engine_displacement_cc > 0),
  power_hp integer check (power_hp > 0),
  color text,
  seats smallint check (seats between 1 and 60),
  doors smallint check (doors between 0 and 10),
  origin_country public.country_code,
  -- Montant entier dans la plus petite unité de la devise (jamais de flottant).
  price_minor bigint not null check (price_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  description text,
  video_url text check (video_url ~ '^https://'),
  is_featured boolean not null default false,
  -- Surcharge de l'acompte pour ce véhicule (section 4.5), même devise que le prix.
  deposit_override_minor bigint check (deposit_override_minor > 0),
  publication_status public.publication_status not null default 'draft',
  commercial_status public.commercial_status not null default 'available',
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  -- Le modèle appartient à la marque.
  foreign key (model_id, brand_id) references public.vehicle_models (id, brand_id),
  -- Devises de vente : XOF et EUR (section IX).
  check (currency_code in ('XOF', 'EUR'))
);
comment on table public.vehicles is
  'Données publiables des véhicules. Jamais lue par le rôle anonyme : passer par vehicles_public.';

-- Index des champs de recherche du catalogue (section 4.3, FA-043).
create index vehicles_catalog_idx on public.vehicles (publication_status, commercial_status);
create index vehicles_brand_model_idx on public.vehicles (brand_id, model_id);
create index vehicles_category_idx on public.vehicles (category_id);
create index vehicles_price_idx on public.vehicles (currency_code, price_minor);
create index vehicles_year_idx on public.vehicles (year);
create index vehicles_condition_fuel_transmission_idx on public.vehicles (condition, fuel, transmission);
create index vehicles_origin_idx on public.vehicles (origin_country);
create index vehicles_published_at_idx on public.vehicles (published_at desc);
create index vehicles_featured_idx on public.vehicles (is_featured) where is_featured;

create trigger vehicles_set_updated_at
  before update on public.vehicles
  for each row execute function private.set_updated_at();

-- Transitions d'état (section 4.2), exécutées côté serveur.
-- Statut commercial : en importation → disponible ; disponible → réservé ; réservé → vendu ;
-- réservé → disponible. Transitions ajoutées par défaut pour l'état « indisponible » :
-- disponible ↔ indisponible, en importation → indisponible.
-- Publication : brouillon → publié ; publié ↔ dépublié ; tout état → archivé (définitif).
create function private.guard_vehicle_states()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.publication_status = 'archived' then
      raise exception 'Un véhicule ne peut pas être créé archivé' using errcode = '23514';
    end if;
    if new.publication_status = 'published' then
      new.published_at := coalesce(new.published_at, now());
    end if;
    return new;
  end if;

  if old.publication_status = 'archived' and not private.is_trusted_context() then
    raise exception 'Véhicule archivé : modification interdite' using errcode = '42501';
  end if;

  if new.publication_status is distinct from old.publication_status then
    if not (
      (old.publication_status = 'draft' and new.publication_status = 'published')
      or (old.publication_status = 'published' and new.publication_status = 'unpublished')
      or (old.publication_status = 'unpublished' and new.publication_status = 'published')
      or (new.publication_status = 'archived')
    ) then
      raise exception 'Transition de publication interdite : % → %',
        old.publication_status, new.publication_status using errcode = '23514';
    end if;
    if new.publication_status = 'published' then
      new.published_at := now();
    elsif new.publication_status = 'archived' then
      new.archived_at := now();
    end if;
  end if;

  if new.commercial_status is distinct from old.commercial_status then
    if not (
      (old.commercial_status = 'in_import' and new.commercial_status in ('available', 'unavailable'))
      or (old.commercial_status = 'available' and new.commercial_status in ('reserved', 'unavailable'))
      or (old.commercial_status = 'unavailable' and new.commercial_status = 'available')
      or (old.commercial_status = 'reserved' and new.commercial_status in ('sold', 'available'))
    ) then
      raise exception 'Transition de statut commercial interdite : % → %',
        old.commercial_status, new.commercial_status using errcode = '23514';
    end if;
  end if;

  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger vehicles_guard_states
  before insert or update on public.vehicles
  for each row execute function private.guard_vehicle_states();

-- ---------------------------------------------------------------------
-- Données privées (FA-179) : jamais exposées par les vues publiques.
-- ---------------------------------------------------------------------

create table public.vehicle_private (
  vehicle_id uuid primary key references public.vehicles (id) on delete cascade,
  commercial_origin public.commercial_origin not null default 'own_stock',
  supplier_name text,
  purchase_price_minor bigint check (purchase_price_minor > 0),
  purchase_currency_code char(3) references public.currencies (code),
  -- Taux figé lorsque l'achat est converti (sections 4.7 et 13).
  purchase_exchange_rate_id uuid references public.exchange_rates (id),
  internal_notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  check ((purchase_price_minor is null) = (purchase_currency_code is null))
);
comment on table public.vehicle_private is
  'Origine commerciale, fournisseur et prix d''achat : accès restreint (section 10).';

create trigger vehicle_private_set_updated_at
  before update on public.vehicle_private
  for each row execute function private.set_updated_at();

-- Relation 1 à 1 : la ligne privée est créée avec le véhicule.
create function private.create_vehicle_private()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.vehicle_private (vehicle_id) values (new.id);
  return new;
end;
$$;

create trigger vehicles_create_private
  after insert on public.vehicles
  for each row execute function private.create_vehicle_private();

-- Le Gestionnaire ne modifie que l'origine commerciale et les notes internes ;
-- les prix d'achat relèvent du Comptable et du Super administrateur (section 10).
create function private.guard_vehicle_private()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.has_role('manager')
     and (new.supplier_name is distinct from old.supplier_name
          or new.purchase_price_minor is distinct from old.purchase_price_minor
          or new.purchase_currency_code is distinct from old.purchase_currency_code
          or new.purchase_exchange_rate_id is distinct from old.purchase_exchange_rate_id) then
    raise exception 'Le Gestionnaire ne peut pas modifier les prix d''achat ni le fournisseur'
      using errcode = '42501';
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger vehicle_private_guard
  before update on public.vehicle_private
  for each row execute function private.guard_vehicle_private();

-- ---------------------------------------------------------------------
-- Photos et documents
-- ---------------------------------------------------------------------

create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  storage_path text not null unique,
  alt_text text,
  position integer not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id)
);
create index vehicle_images_vehicle_position_idx on public.vehicle_images (vehicle_id, position);
-- Une seule photo de couverture par véhicule (FA-058).
create unique index vehicle_images_one_cover_idx on public.vehicle_images (vehicle_id) where is_cover;

create table public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  title text not null,
  document_type text not null,
  storage_path text not null unique,
  -- Document publiable sur la fiche (section 4.4) ; privé par défaut.
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id)
);
create index vehicle_documents_vehicle_idx on public.vehicle_documents (vehicle_id);

-- ---------------------------------------------------------------------
-- Historique (FA-066, FA-180) : alimenté uniquement par trigger.
-- ---------------------------------------------------------------------

create table public.vehicle_history (
  id bigint generated always as identity primary key,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  event text not null check (event in ('created', 'publication', 'commercial_status', 'updated')),
  old_value text,
  new_value text,
  changed_fields text[],
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index vehicle_history_vehicle_idx on public.vehicle_history (vehicle_id, changed_at desc);

create function private.record_vehicle_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fields text[];
begin
  if tg_op = 'INSERT' then
    insert into public.vehicle_history (vehicle_id, event, new_value, changed_by)
    values (new.id, 'created', new.publication_status::text, auth.uid());
    return new;
  end if;

  if new.publication_status is distinct from old.publication_status then
    insert into public.vehicle_history (vehicle_id, event, old_value, new_value, changed_by)
    values (new.id, 'publication', old.publication_status::text, new.publication_status::text, auth.uid());
  end if;

  if new.commercial_status is distinct from old.commercial_status then
    insert into public.vehicle_history (vehicle_id, event, old_value, new_value, changed_by)
    values (new.id, 'commercial_status', old.commercial_status::text, new.commercial_status::text, auth.uid());
  end if;

  select array_agg(n.key order by n.key) into fields
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key not in ('updated_at', 'updated_by', 'publication_status', 'commercial_status',
                      'published_at', 'archived_at');

  if fields is not null then
    insert into public.vehicle_history (vehicle_id, event, changed_fields, changed_by)
    values (new.id, 'updated', fields, auth.uid());
  end if;
  return new;
end;
$$;

create trigger vehicles_record_history
  after insert or update on public.vehicles
  for each row execute function private.record_vehicle_history();

alter table public.brands enable row level security;
alter table public.vehicle_models enable row level security;
alter table public.vehicle_categories enable row level security;
alter table public.vehicles enable row level security;
alter table public.vehicle_private enable row level security;
alter table public.vehicle_images enable row level security;
alter table public.vehicle_documents enable row level security;
alter table public.vehicle_history enable row level security;
