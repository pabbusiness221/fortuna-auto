-- =====================================================================
-- Migration : ventes, paiements et remboursements
-- Tickets  : FA-037, FA-038, FA-040, FA-124 (multidevise), FA-192 (séparation des tâches)
-- Objet    : ventes liées directement au client et au véhicule (section 8) ; paiements liés à
--            une réservation OU à une vente (CHECK, section 13) ; remboursements liés au
--            paiement d'origine (section 9).
-- Règles   : enregistrement (« En attente ») et confirmation sont deux actions distinctes ;
--            seuls Comptable et Super administrateur confirment et remboursent ; aucune
--            suppression d'opération financière : rejet ou remboursement tracé (14.2).
-- =====================================================================

create type public.sale_status as enum ('draft', 'finalized', 'cancelled');

create sequence public.sale_reference_seq;

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('VTE', 'public.sale_reference_seq'),
  customer_id uuid not null references public.customers (id) on delete restrict,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  -- Origines facultatives (section 8).
  reservation_id uuid unique references public.reservations (id) on delete restrict,
  import_id uuid references public.imports (id) on delete restrict,
  brokerage_request_id uuid references public.brokerage_requests (id) on delete restrict,
  sale_price_minor bigint not null check (sale_price_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  status public.sale_status not null default 'draft',
  sale_date date not null default current_date,
  responsible_id uuid references public.profiles (id),
  finalized_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id),
  check (currency_code in ('XOF', 'EUR')),
  check (status <> 'cancelled' or (cancelled_at is not null and cancel_reason is not null))
);
-- Un véhicule n'est vendu qu'une fois.
create unique index sales_one_finalized_per_vehicle_idx on public.sales (vehicle_id) where status = 'finalized';
create index sales_customer_idx on public.sales (customer_id);
create index sales_status_date_idx on public.sales (status, sale_date desc);

create trigger sales_set_updated_at
  before update on public.sales
  for each row execute function private.set_updated_at();

create function private.guard_sale()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  r record;
begin
  if new.reservation_id is not null then
    select customer_id, vehicle_id into r from public.reservations where id = new.reservation_id;
    if r.customer_id <> new.customer_id or r.vehicle_id <> new.vehicle_id then
      raise exception 'La réservation ne correspond pas au client et au véhicule de la vente'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'cancelled' then
      raise exception 'Vente annulée : modification interdite' using errcode = '42501';
    end if;
    if old.status = 'finalized' then
      if new.status = 'finalized' and (
           new.sale_price_minor is distinct from old.sale_price_minor
           or new.currency_code is distinct from old.currency_code
           or new.customer_id is distinct from old.customer_id
           or new.vehicle_id is distinct from old.vehicle_id) then
        raise exception 'Vente finalisée : montant, devise, client et véhicule figés'
          using errcode = '42501';
      end if;
      if new.status = 'draft' then
        raise exception 'Une vente finalisée ne revient pas en brouillon' using errcode = '23514';
      end if;
    end if;
    if new.status is distinct from old.status then
      if new.status = 'finalized' then
        new.finalized_at := now();
      elsif new.status = 'cancelled' then
        new.cancelled_at := coalesce(new.cancelled_at, now());
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger sales_guard
  before insert or update on public.sales
  for each row execute function private.guard_sale();

-- ---------------------------------------------------------------------
-- Paiements (section 9)
-- ---------------------------------------------------------------------

create type public.payment_method as enum ('cash', 'bank_transfer', 'wave', 'orange_money', 'other');
create type public.payment_status as enum ('pending', 'confirmed', 'rejected');

create sequence public.payment_reference_seq;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('PAY', 'public.payment_reference_seq'),
  reservation_id uuid references public.reservations (id) on delete restrict,
  sale_id uuid references public.sales (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  -- Conversion vers la devise de l'opération, avec taux figé (section 13, règle 11).
  exchange_rate_id uuid references public.exchange_rates (id),
  converted_amount_minor bigint check (converted_amount_minor > 0),
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  paid_at timestamptz not null default now(),
  proof_path text,
  external_reference text,
  notes text,
  recorded_by uuid default auth.uid() references public.profiles (id),
  recorded_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  rejected_reason text,
  -- Exactement l'un des deux : réservation (acompte) ou vente.
  check (num_nonnulls(reservation_id, sale_id) = 1),
  check ((exchange_rate_id is null) = (converted_amount_minor is null)),
  check (status <> 'confirmed' or (confirmed_by is not null and confirmed_at is not null)),
  check (status <> 'rejected' or rejected_reason is not null)
);
create index payments_reservation_idx on public.payments (reservation_id) where reservation_id is not null;
create index payments_sale_idx on public.payments (sale_id) where sale_id is not null;
create index payments_status_idx on public.payments (status, recorded_at desc);

create function private.guard_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_currency char(3);
begin
  if tg_op = 'DELETE' then
    raise exception 'Un paiement ne se supprime pas : le rejeter ou le rembourser'
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' and not private.is_trusted_context() then
      raise exception 'Un paiement est enregistré au statut « En attente »' using errcode = '42501';
    end if;
  else
    if old.status <> 'pending' then
      raise exception 'Paiement % : modification interdite (statut %)', old.reference, old.status
        using errcode = '42501';
    end if;
    if new.status <> 'pending' then
      if not (private.is_trusted_context() or private.has_role('super_admin', 'accountant')) then
        raise exception 'Seuls le Comptable et le Super administrateur confirment ou rejettent un paiement'
          using errcode = '42501';
      end if;
      if new.status = 'confirmed' then
        new.confirmed_by := coalesce(auth.uid(), new.confirmed_by);
        new.confirmed_at := now();
      end if;
    end if;
  end if;

  if new.reservation_id is not null then
    select currency_code into target_currency from public.reservations where id = new.reservation_id;
  else
    select currency_code into target_currency from public.sales where id = new.sale_id;
  end if;
  if new.currency_code <> target_currency and new.exchange_rate_id is null then
    raise exception 'Paiement en % pour une opération en % : taux de change figé obligatoire',
      new.currency_code, target_currency using errcode = '23514';
  end if;
  if new.currency_code = target_currency and new.exchange_rate_id is not null then
    raise exception 'Aucune conversion pour un paiement dans la devise de l''opération'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger payments_guard
  before insert or update or delete on public.payments
  for each row execute function private.guard_payment();

-- ---------------------------------------------------------------------
-- Remboursements (section 9)
-- ---------------------------------------------------------------------

create sequence public.refund_reference_seq;

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default private.make_reference('RMB', 'public.refund_reference_seq'),
  payment_id uuid not null references public.payments (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null references public.currencies (code),
  reason text not null check (length(trim(reason)) > 0),
  method public.payment_method not null,
  refunded_at timestamptz not null default now(),
  validated_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index refunds_payment_idx on public.refunds (payment_id);

create function private.guard_refund()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p record;
  already_refunded bigint;
begin
  if tg_op <> 'INSERT' then
    raise exception 'Un remboursement est définitif (% interdit)', lower(tg_op) using errcode = '42501';
  end if;
  if not (private.is_trusted_context() or private.has_role('super_admin', 'accountant')) then
    raise exception 'Seuls le Comptable et le Super administrateur remboursent' using errcode = '42501';
  end if;

  select id, status, amount_minor, currency_code into p
  from public.payments where id = new.payment_id for update;
  if p.status <> 'confirmed' then
    raise exception 'Seul un paiement confirmé peut être remboursé' using errcode = '23514';
  end if;
  if new.currency_code <> p.currency_code then
    raise exception 'Le remboursement se fait dans la devise du paiement (%)', p.currency_code
      using errcode = '23514';
  end if;

  select coalesce(sum(amount_minor), 0) into already_refunded
  from public.refunds where payment_id = new.payment_id;
  if already_refunded + new.amount_minor > p.amount_minor then
    raise exception 'Remboursement supérieur au montant restant du paiement' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger refunds_guard
  before insert or update or delete on public.refunds
  for each row execute function private.guard_refund();

alter table public.sales enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
