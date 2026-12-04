-- =====================================================================
-- Migration : importations et courtage
-- Tickets  : FA-035, FA-036, FA-040, FA-180 (historique des étapes), FA-189 (devises d'achat)
-- Objet    : dossiers d'importation (véhicule et client facultatifs à l'ouverture, 4.7),
--            données financières isolées (import_financials, import_expenses : coûts internes
--            jamais visibles du client), documents, historique ; demandes et propositions de
--            courtage, avec lien d'origine conservé après transformation (4.6).
-- =====================================================================

-- Étapes de suivi (section 4.7). « cancelled » est ajouté par défaut pour un dossier abandonné.
create type public.import_status as enum (
  'request_received',
  'vehicle_search',
  'commercial_proposal',
  'customer_validation',
  'vehicle_purchase',
  'shipping_preparation',
  'international_transport',
  'arrived_senegal',
  'customs_clearance',
  'preparation',
  'available_at_showroom',
  'handed_over',
  'closed',
  'cancelled'
);

create sequence public.import_reference_seq;

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('IMP', 'public.import_reference_seq'),
  -- Facultatif pour une importation destinée au stock propre (section 4.7).
  customer_id uuid references public.customers (id) on delete restrict,
  -- Fiche véhicule créée ou associée au moment de l'achat.
  vehicle_id uuid references public.vehicles (id) on delete restrict,
  status public.import_status not null default 'request_received',
  requested_brand text,
  requested_model text,
  requested_year_min smallint check (requested_year_min between 1950 and 2100),
  requested_year_max smallint check (requested_year_max between 1950 and 2100),
  requested_budget_minor bigint check (requested_budget_minor > 0),
  requested_budget_currency char(3) references public.currencies (code),
  purchase_country public.country_code,
  -- Notes visibles du client ; les notes internes vont dans messages.
  customer_notes text,
  assigned_to uuid references public.profiles (id),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  check (requested_year_max is null or requested_year_min is null or requested_year_max >= requested_year_min),
  check ((requested_budget_minor is null) = (requested_budget_currency is null))
);
create index imports_status_idx on public.imports (status, created_at desc);
create index imports_customer_idx on public.imports (customer_id);
create index imports_vehicle_idx on public.imports (vehicle_id);

create trigger imports_set_updated_at
  before update on public.imports
  for each row execute function private.set_updated_at();

-- Progression : uniquement vers une étape ultérieure (étapes facultatives sautables) ;
-- annulation possible tant que le dossier n'est pas clôturé.
create function private.guard_import_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if old.status in ('closed', 'cancelled') then
      raise exception 'Dossier d''importation terminé : statut figé' using errcode = '23514';
    end if;
    if new.status <> 'cancelled' and new.status < old.status then
      raise exception 'Retour à une étape antérieure interdit : % → %', old.status, new.status
        using errcode = '23514';
    end if;
    if new.status in ('closed', 'cancelled') then
      new.closed_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger imports_guard_status
  before update on public.imports
  for each row execute function private.guard_import_status();

create table public.import_status_history (
  id bigint generated always as identity primary key,
  import_id uuid not null references public.imports (id) on delete restrict,
  old_status public.import_status,
  new_status public.import_status not null,
  comment text,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index import_status_history_import_idx on public.import_status_history (import_id, changed_at);

create function private.record_import_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.import_status_history (import_id, old_status, new_status, comment, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            nullif(current_setting('fortuna.status_comment', true), ''), auth.uid());
  end if;
  return new;
end;
$$;

create trigger imports_record_history
  after insert or update on public.imports
  for each row execute function private.record_import_history();

-- Données financières internes du dossier (1 à 1) : jamais visibles du client.
create table public.import_financials (
  import_id uuid primary key references public.imports (id) on delete cascade,
  supplier_name text,
  purchase_price_minor bigint check (purchase_price_minor > 0),
  purchase_currency_code char(3) references public.currencies (code),
  purchase_exchange_rate_id uuid references public.exchange_rates (id),
  proposed_price_minor bigint check (proposed_price_minor > 0),
  proposed_currency_code char(3) references public.currencies (code),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  check ((purchase_price_minor is null) = (purchase_currency_code is null)),
  check ((proposed_price_minor is null) = (proposed_currency_code is null)),
  check (proposed_currency_code is null or proposed_currency_code in ('XOF', 'EUR'))
);

create trigger import_financials_set_updated_at
  before update on public.import_financials
  for each row execute function private.set_updated_at();

create function private.create_import_financials()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.import_financials (import_id) values (new.id);
  return new;
end;
$$;

create trigger imports_create_financials
  after insert on public.imports
  for each row execute function private.create_import_financials();

create type public.import_expense_category as enum ('transport', 'insurance', 'customs', 'transit', 'other');

-- Chaque dépense garde sa devise d'origine ; la conversion utilise un taux figé (4.7).
create table public.import_expenses (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.imports (id) on delete restrict,
  category public.import_expense_category not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  exchange_rate_id uuid references public.exchange_rates (id),
  converted_amount_minor bigint check (converted_amount_minor > 0),
  converted_currency_code char(3) references public.currencies (code),
  incurred_on date not null default current_date,
  description text,
  proof_path text,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (
    (exchange_rate_id is null and converted_amount_minor is null and converted_currency_code is null)
    or (exchange_rate_id is not null and converted_amount_minor is not null and converted_currency_code is not null)
  )
);
create index import_expenses_import_idx on public.import_expenses (import_id);

create table public.import_documents (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.imports (id) on delete restrict,
  title text not null,
  document_type text not null,
  storage_path text not null unique,
  is_customer_visible boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index import_documents_import_idx on public.import_documents (import_id);

-- ---------------------------------------------------------------------
-- Courtage (section 4.6)
-- ---------------------------------------------------------------------

create type public.brokerage_status as enum (
  'new', 'in_progress', 'proposal_sent', 'negotiating', 'accepted', 'refused', 'converted', 'cancelled'
);
create type public.commission_type as enum ('fixed', 'percent');

create sequence public.brokerage_reference_seq;

create table public.brokerage_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('CRT', 'public.brokerage_reference_seq'),
  customer_id uuid not null references public.customers (id) on delete restrict,
  assigned_to uuid references public.profiles (id),
  status public.brokerage_status not null default 'new',
  brand text,
  model text,
  year_min smallint check (year_min between 1950 and 2100),
  year_max smallint check (year_max between 1950 and 2100),
  budget_minor bigint check (budget_minor > 0),
  budget_currency char(3) references public.currencies (code),
  condition public.vehicle_condition,
  fuel public.fuel_type,
  transmission public.transmission_type,
  desired_origin_country public.country_code,
  comments text,
  -- Commission (FA-093) : montant fixe ou pourcentage en points de base (1 % = 100).
  commission_type public.commission_type,
  commission_fixed_minor bigint check (commission_fixed_minor > 0),
  commission_percent_bp integer check (commission_percent_bp between 0 and 10000),
  commission_currency char(3) references public.currencies (code),
  -- Transformation (4.6) : en dossier d'importation OU en réservation ; lien conservé.
  converted_import_id uuid unique references public.imports (id) on delete restrict,
  converted_reservation_id uuid unique references public.reservations (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  check (year_max is null or year_min is null or year_max >= year_min),
  check ((budget_minor is null) = (budget_currency is null)),
  check (
    commission_type is null
    or (commission_type = 'fixed' and commission_fixed_minor is not null
        and commission_currency is not null and commission_percent_bp is null)
    or (commission_type = 'percent' and commission_percent_bp is not null
        and commission_fixed_minor is null)
  ),
  check (num_nonnulls(converted_import_id, converted_reservation_id) <= 1),
  check (status <> 'converted' or num_nonnulls(converted_import_id, converted_reservation_id) = 1)
);
create index brokerage_requests_status_idx on public.brokerage_requests (status, created_at desc);
create index brokerage_requests_customer_idx on public.brokerage_requests (customer_id);
create index brokerage_requests_assigned_idx on public.brokerage_requests (assigned_to);

create trigger brokerage_requests_set_updated_at
  before update on public.brokerage_requests
  for each row execute function private.set_updated_at();

create type public.proposal_status as enum ('proposed', 'accepted', 'rejected');

create table public.brokerage_proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.brokerage_requests (id) on delete restrict,
  vehicle_id uuid references public.vehicles (id) on delete restrict,
  description text not null,
  price_minor bigint check (price_minor > 0),
  currency_code char(3) references public.currencies (code),
  status public.proposal_status not null default 'proposed',
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check ((price_minor is null) = (currency_code is null))
);
create index brokerage_proposals_request_idx on public.brokerage_proposals (request_id);

alter table public.imports enable row level security;
alter table public.import_status_history enable row level security;
alter table public.import_financials enable row level security;
alter table public.import_expenses enable row level security;
alter table public.import_documents enable row level security;
alter table public.brokerage_requests enable row level security;
alter table public.brokerage_proposals enable row level security;
