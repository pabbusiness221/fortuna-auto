-- =====================================================================
-- Migration : catalogue des pièces détachées
-- Tickets  : FA-255 (catalogue, fiches et stock des pièces détachées)
-- Objet    : - catégories de pièces (référentiel public, géré par l'équipe véhicules) ;
--            - pièces : fiche, prix facultatif, stock, état de publication (comme les véhicules) ;
--            - photos dans un compartiment PUBLIC dédié (même choix que les véhicules) ;
--            - vues publiques : pièces publiées et leurs photos ; le stock exact n'est jamais
--              exposé, seule la disponibilité (en stock, sur commande, épuisé) l'est ;
--            - une demande du site peut viser une pièce du catalogue (messages.spare_part_id).
-- Droits   : mêmes rôles que les véhicules (section 10) : Super administrateur et Gestionnaire
--            en écriture, tout le personnel en lecture ; suppression définitive des seuls
--            brouillons par le Super administrateur (sinon archivage).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Catégories
-- ---------------------------------------------------------------------

create table public.part_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 2 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
comment on table public.part_categories is
  'Catégories de pièces détachées (filtre du catalogue). Désactiver plutôt que supprimer.';

-- Classement usuel des pièces automobiles ; l'équipe en ajoute ou en désactive.
insert into public.part_categories (name, slug, position) values
  ('Freinage', 'freinage', 10),
  ('Filtration', 'filtration', 20),
  ('Moteur', 'moteur', 30),
  ('Suspension et direction', 'suspension-direction', 40),
  ('Transmission', 'transmission', 50),
  ('Refroidissement', 'refroidissement', 60),
  ('Électricité et éclairage', 'electricite-eclairage', 70),
  ('Carrosserie', 'carrosserie', 80),
  ('Pneus et jantes', 'pneus-jantes', 90),
  ('Accessoires', 'accessoires', 100);

-- ---------------------------------------------------------------------
-- Pièces
-- ---------------------------------------------------------------------

create sequence public.spare_part_reference_seq;

create table public.spare_parts (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique
    default private.make_reference('PCE', 'public.spare_part_reference_seq'),
  name text not null check (length(btrim(name)) between 2 and 150),
  category_id uuid references public.part_categories (id) on delete restrict,
  -- Marque des véhicules compatibles (référentiel des véhicules), facultative : pièce universelle.
  compatible_brand_id uuid references public.brands (id) on delete restrict,
  -- Modèles, motorisations et années compatibles, en clair.
  compatibility text check (length(compatibility) <= 500),
  manufacturer text check (length(manufacturer) <= 80),
  part_number text check (length(part_number) <= 80),
  condition public.vehicle_condition not null default 'new',
  description text check (length(description) <= 5000),
  -- Prix facultatif (« Prix sur demande » sinon), entier dans la plus petite unité de la devise.
  price_minor bigint check (price_minor > 0),
  currency_code char(3) not null default 'XOF' references public.currencies (code),
  stock_quantity integer not null default 0 check (stock_quantity between 0 and 1000000),
  -- Stock vide : « Sur commande » si la pièce peut être commandée, « Épuisé » sinon.
  orderable_when_out_of_stock boolean not null default true,
  publication_status public.publication_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  updated_by uuid references public.profiles (id),
  check (currency_code in ('XOF', 'EUR'))
);
comment on table public.spare_parts is
  'Pièces détachées. Jamais lue par le rôle anonyme : passer par spare_parts_public (sans le stock).';

create index spare_parts_catalog_idx on public.spare_parts (publication_status, category_id);
create index spare_parts_brand_idx on public.spare_parts (compatible_brand_id);
create index spare_parts_published_at_idx on public.spare_parts (published_at desc);

create trigger spare_parts_set_updated_at
  before update on public.spare_parts
  for each row execute function private.set_updated_at();

-- Publication : brouillon → publié ; publié ↔ dépublié ; tout état → archivé (définitif).
create function private.guard_spare_part()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.publication_status = 'archived' then
      raise exception 'Une pièce ne peut pas être créée archivée' using errcode = '23514';
    end if;
    if new.publication_status = 'published' then
      new.published_at := coalesce(new.published_at, now());
    end if;
    return new;
  end if;

  if old.publication_status = 'archived' and not private.is_trusted_context() then
    raise exception 'Pièce archivée : modification interdite' using errcode = '42501';
  end if;

  if new.publication_status is distinct from old.publication_status then
    if not (
      (old.publication_status = 'draft' and new.publication_status = 'published')
      or (old.publication_status = 'published' and new.publication_status = 'unpublished')
      or (old.publication_status = 'unpublished' and new.publication_status = 'published')
      or new.publication_status = 'archived'
    ) then
      raise exception 'Transition de publication interdite : % → %',
        old.publication_status, new.publication_status using errcode = '23514';
    end if;
    if new.publication_status = 'published' then
      new.published_at := coalesce(old.published_at, now());
    end if;
  end if;

  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger spare_parts_guard
  before insert or update on public.spare_parts
  for each row execute function private.guard_spare_part();

create trigger spare_parts_log_activity
  after insert or update or delete on public.spare_parts
  for each row execute function private.log_activity();

-- ---------------------------------------------------------------------
-- Photos
-- ---------------------------------------------------------------------

create table public.spare_part_images (
  id uuid primary key default gen_random_uuid(),
  spare_part_id uuid not null references public.spare_parts (id) on delete cascade,
  storage_path text not null unique,
  alt_text text check (length(alt_text) <= 160),
  -- La première photo (position la plus basse) sert de couverture.
  position integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id)
);
create index spare_part_images_part_position_idx
  on public.spare_part_images (spare_part_id, position, created_at);

-- Photos d'une pièce archivée figées, comme pour les véhicules.
create function private.guard_spare_part_image()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target uuid := coalesce(new.spare_part_id, old.spare_part_id);
begin
  if not private.is_trusted_context() and exists (
    select 1 from public.spare_parts p where p.id = target and p.publication_status = 'archived'
  ) then
    raise exception 'Pièce archivée : photos non modifiables' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger spare_part_images_guard
  before insert or update or delete on public.spare_part_images
  for each row execute function private.guard_spare_part_image();

-- Nouvel ordre des photos, en une transaction (droits de l'appelant : la RLS s'applique).
create function public.reorder_spare_part_images(target_part uuid, ordered_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.spare_part_images i
     set position = o.ord - 1
    from unnest(ordered_ids) with ordinality as o(id, ord)
   where i.id = o.id and i.spare_part_id = target_part;
end;
$$;

revoke all on function public.reorder_spare_part_images(uuid, uuid[]) from public;
grant execute on function public.reorder_spare_part_images(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Stockage des photos
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('part-images', 'part-images', true, 4194304, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Premier dossier du chemin = identifiant d'une pièce existante et non archivée.
create function private.storage_part_is_editable(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.spare_parts p
    where p.id::text = (storage.foldername(object_name))[1]
      and p.publication_status <> 'archived'
  );
$$;

create policy "photos pièces : lecture personnel" on storage.objects
  for select to authenticated
  using (bucket_id = 'part-images' and private.is_staff());
create policy "photos pièces : ajout" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'part-images'
              and private.has_role('super_admin', 'manager')
              and private.storage_part_is_editable(name));
create policy "photos pièces : suppression" on storage.objects
  for delete to authenticated
  using (bucket_id = 'part-images' and private.has_role('super_admin', 'manager'));

-- ---------------------------------------------------------------------
-- Droits et RLS
-- ---------------------------------------------------------------------

alter table public.part_categories enable row level security;
alter table public.spare_parts enable row level security;
alter table public.spare_part_images enable row level security;

-- Droits explicites (les privilèges par défaut ne couvrent pas tous les environnements) ;
-- la RLS ci-dessous décide ensuite qui fait quoi.
grant select, insert, update, delete on public.part_categories, public.spare_parts,
  public.spare_part_images to authenticated, service_role;
grant usage, select on sequence public.spare_part_reference_seq to authenticated, service_role;
revoke all on public.spare_parts, public.spare_part_images from anon;
revoke truncate, references, trigger on public.part_categories, public.spare_parts,
  public.spare_part_images from authenticated;
revoke all on public.part_categories from anon;
grant select on public.part_categories to anon;

create policy "référentiel : lecture publique" on public.part_categories
  for select to anon, authenticated using (true);
create policy "référentiel : gestion véhicules" on public.part_categories
  for all to authenticated
  using (private.has_role('super_admin', 'manager'))
  with check (private.has_role('super_admin', 'manager'));

do $$
declare
  t text;
begin
  foreach t in array array['spare_parts', 'spare_part_images'] loop
    execute format('create policy "pièces : lecture personnel" on public.%I
                      for select to authenticated using (private.is_staff())', t);
    execute format('create policy "pièces : création" on public.%I
                      for insert to authenticated
                      with check (private.has_role(''super_admin'', ''manager''))', t);
    execute format('create policy "pièces : modification" on public.%I
                      for update to authenticated
                      using (private.has_role(''super_admin'', ''manager''))
                      with check (private.has_role(''super_admin'', ''manager''))', t);
  end loop;
end;
$$;

create policy "pièces : suppression des brouillons" on public.spare_parts
  for delete to authenticated
  using (private.has_role('super_admin') and publication_status = 'draft');
create policy "photos pièces : suppression" on public.spare_part_images
  for delete to authenticated using (private.has_role('super_admin', 'manager'));

-- ---------------------------------------------------------------------
-- Vues publiques (pièces publiées uniquement, sans le stock exact)
-- ---------------------------------------------------------------------

create view public.spare_parts_public
with (security_barrier = true)
as
select
  p.id,
  p.reference,
  p.name,
  p.category_id,
  c.name as category_name,
  c.slug as category_slug,
  p.compatible_brand_id,
  b.name as compatible_brand_name,
  b.slug as compatible_brand_slug,
  p.compatibility,
  p.manufacturer,
  p.part_number,
  p.condition,
  p.description,
  p.price_minor,
  p.currency_code,
  cur.decimals as currency_decimals,
  case
    when p.stock_quantity > 0 then 'in_stock'
    when p.orderable_when_out_of_stock then 'on_order'
    else 'out_of_stock'
  end as availability,
  cover.storage_path as cover_image_path,
  cover.alt_text as cover_image_alt,
  p.published_at,
  p.updated_at
from public.spare_parts p
join public.currencies cur on cur.code = p.currency_code
left join public.part_categories c on c.id = p.category_id
left join public.brands b on b.id = p.compatible_brand_id
left join lateral (
  select i.storage_path, i.alt_text from public.spare_part_images i
  where i.spare_part_id = p.id order by i.position, i.created_at limit 1
) cover on true
where p.publication_status = 'published';

create view public.spare_part_images_public
with (security_barrier = true)
as
select i.id, i.spare_part_id, i.storage_path, i.alt_text, i.position
from public.spare_part_images i
join public.spare_parts p on p.id = i.spare_part_id
where p.publication_status = 'published';

revoke all on public.spare_parts_public, public.spare_part_images_public
  from anon, authenticated;
grant select on public.spare_parts_public, public.spare_part_images_public
  to anon, authenticated;

-- ---------------------------------------------------------------------
-- Demande du site visant une pièce du catalogue
-- ---------------------------------------------------------------------

alter table public.messages
  add column spare_part_id uuid references public.spare_parts (id) on delete set null;
create index messages_spare_part_idx on public.messages (spare_part_id)
  where spare_part_id is not null;

-- Même fonction, avec la pièce visée en paramètre facultatif (les appels existants restent
-- valides : le nouveau paramètre a une valeur par défaut).
drop function public.submit_parts_request(text, text, text, text, text, text, text);

create function public.submit_parts_request(
  sender_name text,
  sender_phone text,
  sender_email text,
  vehicle text,
  part text,
  details text,
  client_key text,
  target_part uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := btrim(coalesce(sender_name, ''));
  clean_email text := nullif(lower(btrim(coalesce(sender_email, ''))), '');
  clean_vehicle text := btrim(coalesce(vehicle, ''));
  clean_part text := btrim(coalesce(part, ''));
  clean_details text := nullif(btrim(coalesce(details, '')), '');
  catalogue_reference text;
begin
  if length(clean_name) not between 2 and 120 then
    raise exception 'Nom invalide' using errcode = '22023';
  end if;
  if sender_phone is null or sender_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Téléphone invalide' using errcode = '22023';
  end if;
  if clean_email is not null
     and (length(clean_email) > 254 or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if length(clean_vehicle) not between 2 and 150 then
    raise exception 'Indiquez le véhicule concerné' using errcode = '22023';
  end if;
  if length(clean_part) not between 2 and 150 then
    raise exception 'Indiquez la pièce recherchée' using errcode = '22023';
  end if;
  if clean_details is not null and length(clean_details) > 2000 then
    raise exception 'Précisions trop longues' using errcode = '22023';
  end if;
  if client_key is null or client_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;
  if target_part is not null then
    select p.reference into catalogue_reference from public.spare_parts p
     where p.id = target_part and p.publication_status = 'published';
    if catalogue_reference is null then
      raise exception 'Cette pièce n''est plus au catalogue' using errcode = '22023';
    end if;
  end if;

  perform private.enforce_form_rate_limit('parts', client_key, sender_phone);

  insert into public.messages (channel, direction, kind, spare_part_id, sender_name,
                               sender_phone_e164, sender_email, subject, body)
  values ('web_form', 'inbound', 'parts', target_part, clean_name, sender_phone, clean_email,
          left('Pièce : ' || clean_part, 150),
          'Véhicule : ' || clean_vehicle || E'\nPièce recherchée : ' || clean_part
            || coalesce(E'\nPièce du catalogue : ' || catalogue_reference, '')
            || coalesce(E'\n\n' || clean_details, ''));
end;
$$;

revoke all on function public.submit_parts_request(text, text, text, text, text, text, text, uuid)
  from public;
grant execute on function public.submit_parts_request(text, text, text, text, text, text, text, uuid)
  to anon, authenticated, service_role;
