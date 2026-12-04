-- =====================================================================
-- Migration : fondations du schéma
-- Tickets  : FA-030, FA-031, FA-039, FA-049 (rôles), FA-183 (taux de change),
--            FA-184 (téléphones E.164), FA-208 (paramètres), FA-190 (règles d'import, table)
-- Objet    : schéma `private` (fonctions internes non exposées par l'API), types communs,
--            devises, taux de change, rôles et permissions, profils, paramètres d'entreprise.
-- RLS      : activée sur chaque table (politiques dans 20261205090800_rls.sql).
-- =====================================================================

-- Schéma interne : jamais exposé par l'API (absent de api.schemas dans config.jsonc).
create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Types communs
-- ---------------------------------------------------------------------

-- Téléphone au format international E.164 (FA-184), ex. +221781813043.
create domain public.phone_e164 as text
  check (value ~ '^\+[1-9][0-9]{7,14}$');

-- Code pays ISO 3166-1 alpha-2 (origine, pays d'achat).
create domain public.country_code as char(2)
  check (value ~ '^[A-Z]{2}$');

-- ---------------------------------------------------------------------
-- Fonctions utilitaires
-- ---------------------------------------------------------------------

-- Mise à jour automatique de updated_at.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Contexte de confiance : migrations, seed, tâches serveur (clé service_role).
-- À appeler depuis des triggers NON security definer, pour lire le rôle réel.
create function private.is_trusted_context()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('postgres', 'service_role', 'supabase_admin');
$$;

-- Références commerciales uniques et lisibles : PREFIXE-AAAA-00001 (année de Dakar).
create function private.make_reference(prefix text, seq regclass)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select prefix || '-' || to_char(now() at time zone 'Africa/Dakar', 'YYYY') || '-'
         || lpad(nextval(seq)::text, 5, '0');
$$;

-- ---------------------------------------------------------------------
-- Devises (FA-039) et taux de change (FA-183)
-- ---------------------------------------------------------------------

create table public.currencies (
  code char(3) primary key check (code ~ '^[A-Z]{3}$'),
  name text not null,
  -- Nombre de décimales de la plus petite unité : 0 pour XOF, 2 pour EUR.
  decimals smallint not null check (decimals between 0 and 4),
  -- Devises de vente (section IX) : XOF et EUR uniquement.
  is_sale_currency boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
comment on table public.currencies is
  'Devises. Les montants sont stockés en entiers dans la plus petite unité (decimals).';

-- ⚠ À valider (section 21, n° 2) : devises d'achat proposées XOF, EUR, USD, AED.
insert into public.currencies (code, name, decimals, is_sale_currency) values
  ('XOF', 'Franc CFA (BCEAO)', 0, true),
  ('EUR', 'Euro', 2, true),
  ('USD', 'Dollar des États-Unis', 2, false),
  ('AED', 'Dirham des Émirats arabes unis', 2, false);

alter table public.currencies enable row level security;

-- ---------------------------------------------------------------------
-- Rôles et permissions (section 10, FA-049)
-- ---------------------------------------------------------------------

create table public.roles (
  code text primary key check (code ~ '^[a-z_]+$'),
  label text not null,
  is_staff boolean not null,
  position smallint not null default 0
);

insert into public.roles (code, label, is_staff, position) values
  ('super_admin', 'Super administrateur', true, 1),
  ('manager', 'Gestionnaire', true, 2),
  ('sales', 'Commercial', true, 3),
  ('accountant', 'Comptable', true, 4),
  ('customer', 'Client', false, 5);

create table public.permissions (
  code text primary key check (code ~ '^[a-z_]+$'),
  label text not null,
  position smallint not null default 0
);

create type public.access_level as enum ('none', 'own', 'read', 'create', 'full');

-- Matrice de permissions détaillée (section 10). ⚠ À valider (section 21, n° 6).
-- Référence documentaire et serveur ; l'application en base est faite par les politiques RLS.
create table public.role_permissions (
  role_code text not null references public.roles (code) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  access public.access_level not null,
  note text,
  primary key (role_code, permission_code)
);

insert into public.permissions (code, label, position) values
  ('vehicles', 'Véhicules (fiches, photos, publication)', 1),
  ('vehicle_costs', 'Prix d''achat, coûts, marges', 2),
  ('customers', 'Clients', 3),
  ('reservations', 'Réservations', 4),
  ('brokerage', 'Courtage (demandes, propositions)', 5),
  ('imports', 'Importations (dossiers, étapes)', 6),
  ('expenses', 'Dépenses', 7),
  ('sales', 'Ventes', 8),
  ('payments_record', 'Paiements : enregistrer', 9),
  ('payments_confirm', 'Paiements : confirmer et rembourser', 10),
  ('administration', 'Utilisateurs, paramètres, journal d''activité', 11);

insert into public.role_permissions (role_code, permission_code, access, note) values
  ('super_admin', 'vehicles', 'full', null),
  ('super_admin', 'vehicle_costs', 'full', null),
  ('super_admin', 'customers', 'full', null),
  ('super_admin', 'reservations', 'full', null),
  ('super_admin', 'brokerage', 'full', null),
  ('super_admin', 'imports', 'full', null),
  ('super_admin', 'expenses', 'full', null),
  ('super_admin', 'sales', 'full', null),
  ('super_admin', 'payments_record', 'full', null),
  ('super_admin', 'payments_confirm', 'full', null),
  ('super_admin', 'administration', 'full', null),
  ('manager', 'vehicles', 'full', null),
  ('manager', 'vehicle_costs', 'read', null),
  ('manager', 'customers', 'read', null),
  ('manager', 'reservations', 'full', null),
  ('manager', 'brokerage', 'read', null),
  ('manager', 'imports', 'full', null),
  ('manager', 'expenses', 'read', null),
  ('manager', 'sales', 'read', null),
  ('manager', 'payments_record', 'none', null),
  ('manager', 'payments_confirm', 'none', null),
  ('manager', 'administration', 'none', null),
  ('sales', 'vehicles', 'read', null),
  ('sales', 'vehicle_costs', 'none', null),
  ('sales', 'customers', 'full', null),
  ('sales', 'reservations', 'full', null),
  ('sales', 'brokerage', 'full', null),
  ('sales', 'imports', 'read', null),
  ('sales', 'expenses', 'none', null),
  ('sales', 'sales', 'create', null),
  ('sales', 'payments_record', 'create', 'Statut « En attente » uniquement'),
  ('sales', 'payments_confirm', 'none', null),
  ('sales', 'administration', 'none', null),
  ('accountant', 'vehicles', 'read', null),
  ('accountant', 'vehicle_costs', 'full', null),
  ('accountant', 'customers', 'read', null),
  ('accountant', 'reservations', 'read', null),
  ('accountant', 'brokerage', 'read', 'Commissions'),
  ('accountant', 'imports', 'read', null),
  ('accountant', 'expenses', 'full', null),
  ('accountant', 'sales', 'full', null),
  ('accountant', 'payments_record', 'full', null),
  ('accountant', 'payments_confirm', 'full', null),
  ('accountant', 'administration', 'none', null),
  ('customer', 'vehicles', 'read', 'Lecture publique (vues)'),
  ('customer', 'vehicle_costs', 'none', null),
  ('customer', 'customers', 'own', 'Son profil'),
  ('customer', 'reservations', 'own', null),
  ('customer', 'brokerage', 'own', null),
  ('customer', 'imports', 'own', 'Sans coûts internes'),
  ('customer', 'expenses', 'none', null),
  ('customer', 'sales', 'own', 'Ses achats'),
  ('customer', 'payments_record', 'none', null),
  ('customer', 'payments_confirm', 'none', null),
  ('customer', 'administration', 'none', null);

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;

-- ---------------------------------------------------------------------
-- Profils (FA-031) : un profil par compte Supabase Auth
-- ---------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone_e164 public.phone_e164,
  role text not null default 'customer' references public.roles (code),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;

-- Rôle applicatif de l'utilisateur courant (null si anonyme ou compte désactivé).
create function private.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.is_active;
$$;

create function private.has_role(variadic roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.app_role() = any (roles), false);
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('super_admin', 'manager', 'sales', 'accountant');
$$;

-- Tout nouveau compte est créé avec le rôle « client » : un rôle n'est JAMAIS lu
-- depuis les métadonnées fournies à l'inscription. La promotion relève du super administrateur.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Seul un super administrateur (ou une tâche serveur) modifie le rôle ou l'activation.
create function private.guard_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and not private.is_trusted_context()
     and not private.has_role('super_admin') then
    raise exception 'Seul un super administrateur peut modifier un rôle ou une activation'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_privileges
  before update on public.profiles
  for each row execute function private.guard_profile_privileges();

-- ---------------------------------------------------------------------
-- Taux de change (FA-183) : immuables une fois saisis, car figés sur les transactions.
-- ⚠ À valider (section 21, n° 5) : saisie manuelle datée par le Comptable.
-- ---------------------------------------------------------------------

create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  base_currency char(3) not null references public.currencies (code),
  quote_currency char(3) not null references public.currencies (code),
  -- 1 unité de base_currency = rate unités de quote_currency (unités principales).
  rate numeric(24, 12) not null check (rate > 0),
  rate_date date not null,
  source text not null check (length(trim(source)) > 0),
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (base_currency <> quote_currency)
);
create index exchange_rates_pair_date_idx
  on public.exchange_rates (base_currency, quote_currency, rate_date desc);

create function private.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% : enregistrement immuable (% interdit)', tg_table_name, lower(tg_op)
    using errcode = '42501';
end;
$$;

create trigger exchange_rates_immutable
  before update or delete on public.exchange_rates
  for each row execute function private.forbid_change();

alter table public.exchange_rates enable row level security;

-- ---------------------------------------------------------------------
-- Paramètres de l'entreprise (FA-208) : ligne unique
-- ---------------------------------------------------------------------

create table public.business_settings (
  id boolean primary key default true check (id),
  company_name text not null,
  slogan text not null,
  phone_e164 public.phone_e164 not null,
  contact_email text check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  legal_name text,
  legal_form text,
  ninea text,
  rccm text,
  address text,
  opening_hours text,
  publication_director text,
  wave_account text,
  orange_money_account text,
  -- ⚠ À valider (section 21, n° 3) : aucun montant par défaut inventé.
  deposit_default_xof_minor bigint check (deposit_default_xof_minor > 0),
  deposit_default_eur_minor bigint check (deposit_default_eur_minor > 0),
  reservation_validity_hours integer check (reservation_validity_hours > 0),
  cancellation_terms text,
  refund_terms text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
comment on table public.business_settings is
  'Paramètres uniques de l''entreprise. Les colonnes nulles sont à fournir par le propriétaire.';

-- Numéro à confirmer avant la mise en production (section 1.1).
insert into public.business_settings (company_name, slogan, phone_e164)
values ('FORTUNA AUTO', 'Roulez vers un avenir meilleur', '+221781813043');

create trigger business_settings_set_updated_at
  before update on public.business_settings
  for each row execute function private.set_updated_at();

alter table public.business_settings enable row level security;

-- Règles d'importation paramétrables et datées (sections 4.7, 14.4) : jamais codées en dur.
create table public.import_rules (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[a-z0-9_]+$'),
  label text not null,
  value jsonb not null,
  valid_from date not null,
  valid_to date,
  source text not null,
  verified_on date,
  notes text,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from)
);
create index import_rules_code_validity_idx on public.import_rules (code, valid_from desc);

alter table public.import_rules enable row level security;
