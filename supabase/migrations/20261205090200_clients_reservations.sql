-- =====================================================================
-- Migration : clients et réservations
-- Tickets  : FA-033, FA-034, FA-040, FA-043, FA-184 (E.164), FA-181 (notes clients)
-- Objet    : fiches clients (doublons détectables, fusion traçable), notes internes,
--            réservations et leur historique.
-- Règles   : au plus une réservation « Confirmée » par véhicule (index unique partiel, 4.5) ;
--            la fonction transactionnelle de réservation (FA-186) arrive au Sprint 7.
-- =====================================================================

create sequence public.customer_reference_seq;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('CLI', 'public.customer_reference_seq'),
  -- Compte client rattaché (0..1) : uniquement après vérification (section 4.8).
  profile_id uuid unique references public.profiles (id) on delete set null,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  phone_e164 public.phone_e164 not null,
  email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address text,
  city text,
  country public.country_code not null default 'SN',
  source text not null default 'other'
    check (source in ('web_form', 'walk_in', 'phone', 'whatsapp', 'referral', 'other')),
  -- Fusion des doublons (FA-191) : la fiche absorbée est conservée et pointe vers la fiche cible.
  merged_into_id uuid references public.customers (id) on delete restrict,
  merged_at timestamptz,
  merged_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  check (merged_into_id is null or merged_into_id <> id),
  check ((merged_into_id is null) = (merged_at is null))
);
-- Détection des doublons (section 7) : téléphone normalisé et e-mail. Non uniques par conception.
create index customers_phone_idx on public.customers (phone_e164);
create index customers_email_idx on public.customers (lower(email)) where email is not null;
create index customers_name_idx on public.customers (lower(last_name), lower(first_name));
create index customers_active_idx on public.customers (created_at desc) where merged_into_id is null;

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();

-- Fiche client de l'utilisateur connecté (null pour le personnel ou un anonyme).
create function private.current_customer_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.customers c
  where c.profile_id = (select auth.uid()) and c.merged_into_id is null;
$$;

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete restrict,
  body text not null check (length(trim(body)) > 0),
  author_id uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index customer_notes_customer_idx on public.customer_notes (customer_id, created_at desc);

-- ---------------------------------------------------------------------
-- Réservations (section 4.5)
-- ---------------------------------------------------------------------

create type public.reservation_status as enum (
  'pending',            -- En attente
  'under_review',       -- En vérification
  'awaiting_payment',   -- En attente de paiement
  'confirmed',          -- Confirmée
  'refused',            -- Refusée
  'cancelled',          -- Annulée
  'expired',            -- Expirée
  'completed'           -- Terminée
);

create sequence public.reservation_reference_seq;

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('RES', 'public.reservation_reference_seq'),
  customer_id uuid not null references public.customers (id) on delete restrict,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  status public.reservation_status not null default 'pending',
  -- Acompte dans la devise du prix du véhicule (section 4.5).
  deposit_amount_minor bigint not null check (deposit_amount_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  comment text,
  terms_accepted_at timestamptz not null,
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  check (status <> 'confirmed' or (confirmed_at is not null and expires_at is not null))
);
-- Verrou : au plus une réservation confirmée active par véhicule (sections 4.5 et 14.1).
create unique index reservations_one_confirmed_per_vehicle_idx
  on public.reservations (vehicle_id) where status = 'confirmed';
create index reservations_customer_idx on public.reservations (customer_id, created_at desc);
create index reservations_status_idx on public.reservations (status, created_at desc);
-- Pour la tâche planifiée d'expiration (FA-187).
create index reservations_expiry_idx on public.reservations (expires_at) where status = 'confirmed';

create trigger reservations_set_updated_at
  before update on public.reservations
  for each row execute function private.set_updated_at();

create function private.guard_reservation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  vehicle_currency char(3);
begin
  if tg_op = 'INSERT' or new.vehicle_id is distinct from old.vehicle_id
     or new.currency_code is distinct from old.currency_code then
    select v.currency_code into vehicle_currency from public.vehicles v where v.id = new.vehicle_id;
    if new.currency_code <> vehicle_currency then
      raise exception 'L''acompte doit être exprimé dans la devise du véhicule (%)', vehicle_currency
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not (
      (old.status = 'pending' and new.status in ('under_review', 'awaiting_payment', 'refused', 'cancelled'))
      or (old.status = 'under_review' and new.status in ('awaiting_payment', 'refused', 'cancelled'))
      or (old.status = 'awaiting_payment' and new.status in ('confirmed', 'cancelled', 'expired'))
      or (old.status = 'confirmed' and new.status in ('completed', 'cancelled', 'expired'))
    ) then
      raise exception 'Transition de réservation interdite : % → %', old.status, new.status
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger reservations_guard
  before insert or update on public.reservations
  for each row execute function private.guard_reservation();

create table public.reservation_history (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations (id) on delete restrict,
  old_status public.reservation_status,
  new_status public.reservation_status not null,
  comment text,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index reservation_history_reservation_idx
  on public.reservation_history (reservation_id, changed_at);

-- Commentaire facultatif d'un changement de statut : set_config('fortuna.status_comment', ..., true).
create function private.record_reservation_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.reservation_history (reservation_id, old_status, new_status, comment, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            nullif(current_setting('fortuna.status_comment', true), ''), auth.uid());
  end if;
  return new;
end;
$$;

create trigger reservations_record_history
  after insert or update on public.reservations
  for each row execute function private.record_reservation_history();

alter table public.customers enable row level security;
alter table public.customer_notes enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_history enable row level security;
