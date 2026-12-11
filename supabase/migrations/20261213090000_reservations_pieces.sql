-- =====================================================================
-- Migration : réservation en ligne des pièces détachées
-- Tickets  : FA-256 (réservation des pièces, sans acompte)
-- Objet    : - le visiteur réserve une pièce publiée (en stock ou sur commande), avec retrait
--              au point de vente ou livraison (adresse saisie) ;
--            - aucune somme n'est demandée en ligne ; l'équipe confirme le prix et, pour une
--              livraison, les frais, puis fixe la date limite de retrait ou de livraison ;
--            - le stock est déduit à la confirmation (jamais avant) et rendu si une réservation
--              confirmée est annulée ou expire ;
--            - notifications (équipe, client) par la file d'e-mails existante.
-- Droits   : lecture par le personnel ; écritures uniquement par les fonctions ci-dessous ;
--            confirmation, remise et annulation par les rôles « Réservations » (Super
--            administrateur, Gestionnaire, Commercial). Le client lit ses propres réservations.
-- =====================================================================

create type public.part_reservation_status as enum
  ('pending', 'confirmed', 'fulfilled', 'cancelled', 'expired');

insert into private.form_rate_limits (form, window_seconds, max_per_client, max_per_phone, max_global)
values ('part_reservation', 3600, 5, 3, 60);

create sequence public.part_reservation_reference_seq;

create table public.part_reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique
    default private.make_reference('RPD', 'public.part_reservation_reference_seq'),
  customer_id uuid not null references public.customers (id) on delete restrict,
  spare_part_id uuid not null references public.spare_parts (id) on delete restrict,
  -- Limite technique par réservation (anti-abus) ; au-delà, l'équipe traite la demande.
  quantity smallint not null check (quantity between 1 and 10),
  fulfilment text not null check (fulfilment in ('pickup', 'delivery')),
  delivery_address text check (length(delivery_address) between 5 and 300),
  delivery_city text check (length(delivery_city) between 2 and 80),
  comment text check (length(comment) <= 1000),
  status public.part_reservation_status not null default 'pending',
  -- Prix unitaire affiché au moment de la demande (null : prix sur demande), puis celui que
  -- l'équipe confirme.
  unit_price_minor bigint check (unit_price_minor > 0),
  -- Frais de livraison fixés par l'équipe à la confirmation (0 : offerts).
  delivery_fee_minor bigint check (delivery_fee_minor >= 0),
  currency_code char(3) not null references public.currencies (code),
  -- Quantité retirée du stock à la confirmation, rendue à l'annulation ou à l'expiration.
  stock_deducted smallint not null default 0 check (stock_deducted >= 0),
  -- Date limite de retrait ou de livraison, fixée à la confirmation.
  expires_at timestamptz,
  status_reason text check (length(status_reason) <= 500),
  terms_accepted_at timestamptz not null,
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fulfilment = 'pickup' or (delivery_address is not null and delivery_city is not null)),
  check (fulfilment = 'delivery' or delivery_fee_minor is null),
  check (status not in ('confirmed', 'fulfilled')
         or (unit_price_minor is not null and confirmed_at is not null))
);
comment on table public.part_reservations is
  'Réservations de pièces détachées (sans acompte). Écritures : fonctions *_part_reservation.';

create index part_reservations_status_idx on public.part_reservations (status, created_at desc);
create index part_reservations_part_idx on public.part_reservations (spare_part_id);
create index part_reservations_customer_idx on public.part_reservations (customer_id);
create index part_reservations_due_idx on public.part_reservations (expires_at)
  where status = 'confirmed';

create trigger part_reservations_set_updated_at
  before update on public.part_reservations
  for each row execute function private.set_updated_at();

create trigger part_reservations_active_customer
  before insert or update of customer_id on public.part_reservations
  for each row execute function private.guard_active_customer();

create trigger part_reservations_log_activity
  after insert or update or delete on public.part_reservations
  for each row execute function private.log_activity();

-- ---------------------------------------------------------------------
-- Droits et RLS
-- ---------------------------------------------------------------------

alter table public.part_reservations enable row level security;

grant select on public.part_reservations to authenticated, service_role;
grant all on public.part_reservations to service_role;
revoke all on public.part_reservations from anon;
revoke insert, update, delete, truncate, references, trigger on public.part_reservations
  from authenticated;

create policy "réservations pièces : lecture personnel" on public.part_reservations
  for select to authenticated using (private.is_staff());
create policy "réservations pièces : lecture client" on public.part_reservations
  for select to authenticated using (private.is_own_customer(customer_id));

-- ---------------------------------------------------------------------
-- Stock : retour d'une quantité déduite (pièce archivée : rien n'est rendu)
-- ---------------------------------------------------------------------

create function private.return_part_reservation_stock(r public.part_reservations)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if r.stock_deducted > 0 then
    update public.spare_parts
       set stock_quantity = least(stock_quantity + r.stock_deducted, 1000000)
     where id = r.spare_part_id and publication_status <> 'archived';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Demande depuis le site
-- ---------------------------------------------------------------------

-- Comme pour les véhicules (section 4.8) : sans compte, une nouvelle fiche client est créée,
-- jamais rattachée à une fiche existante sur la seule base du numéro saisi.
create function public.submit_part_reservation(
  target_part uuid,
  quantity integer,
  fulfilment text,
  delivery_address text,
  delivery_city text,
  first_name text,
  last_name text,
  phone text,
  email text,
  note text,
  terms_accepted boolean,
  client_key text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_first text := btrim(coalesce(first_name, ''));
  clean_last text := btrim(coalesce(last_name, ''));
  clean_email text := nullif(lower(btrim(coalesce(email, ''))), '');
  clean_note text := nullif(btrim(coalesce(note, '')), '');
  clean_address text := nullif(btrim(coalesce(delivery_address, '')), '');
  clean_city text := nullif(btrim(coalesce(delivery_city, '')), '');
  p public.spare_parts;
  customer uuid;
  created public.part_reservations;
begin
  if length(clean_first) not between 1 and 80 or length(clean_last) not between 1 and 80 then
    raise exception 'Nom ou prénom invalide' using errcode = '22023';
  end if;
  if phone is null or phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Téléphone invalide' using errcode = '22023';
  end if;
  if clean_email is not null
     and (length(clean_email) > 254 or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if quantity is null or quantity not between 1 and 10 then
    raise exception 'Quantité invalide (1 à 10)' using errcode = '22023';
  end if;
  if fulfilment is null or fulfilment not in ('pickup', 'delivery') then
    raise exception 'Choisissez le retrait ou la livraison' using errcode = '22023';
  end if;
  if fulfilment = 'delivery' then
    if clean_address is null or length(clean_address) not between 5 and 300 then
      raise exception 'Indiquez l''adresse de livraison' using errcode = '22023';
    end if;
    if clean_city is null or length(clean_city) not between 2 and 80 then
      raise exception 'Indiquez la ville de livraison' using errcode = '22023';
    end if;
  else
    clean_address := null;
    clean_city := null;
  end if;
  if clean_note is not null and length(clean_note) > 1000 then
    raise exception 'Commentaire trop long' using errcode = '22023';
  end if;
  if terms_accepted is not true then
    raise exception 'Les conditions de réservation doivent être acceptées' using errcode = '22023';
  end if;
  if client_key is null or client_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;

  select * into p from public.spare_parts where id = target_part;
  if not found or p.publication_status <> 'published' then
    raise exception 'Cette pièce n''est plus au catalogue' using errcode = '23514';
  end if;
  if p.stock_quantity = 0 and not p.orderable_when_out_of_stock then
    raise exception 'Cette pièce est épuisée : envoyez-nous plutôt une demande'
      using errcode = '23514';
  end if;

  perform private.enforce_form_rate_limit('part_reservation', client_key, phone);

  if private.has_role('customer') then
    customer := private.current_customer_id();
  end if;
  if customer is null then
    insert into public.customers (profile_id, first_name, last_name, phone_e164, email, source)
    values (case when private.has_role('customer') then auth.uid() end,
            clean_first, clean_last, phone, clean_email, 'web_form')
    returning id into customer;
  end if;

  insert into public.part_reservations (customer_id, spare_part_id, quantity, fulfilment,
                                        delivery_address, delivery_city, comment,
                                        unit_price_minor, currency_code, terms_accepted_at)
  values (customer, p.id, quantity, fulfilment, clean_address, clean_city, clean_note,
          p.price_minor, p.currency_code, now())
  returning * into created;
  return created.reference;
end;
$$;

revoke all on function public.submit_part_reservation(uuid, integer, text, text, text, text, text,
  text, text, text, boolean, text) from public;
grant execute on function public.submit_part_reservation(uuid, integer, text, text, text, text,
  text, text, text, text, boolean, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Traitement par l'équipe
-- ---------------------------------------------------------------------

-- Confirmation : prix unitaire, frais de livraison et date limite ; le stock est déduit ici.
create function public.confirm_part_reservation(
  target uuid,
  unit_price_minor bigint,
  delivery_fee_minor bigint,
  deadline timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.part_reservations;
  p public.spare_parts;
begin
  if not private.has_role('super_admin', 'manager', 'sales') then
    raise exception 'Confirmation de réservation non autorisée' using errcode = '42501';
  end if;
  select * into r from public.part_reservations where id = target for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = '22023';
  end if;
  if r.status <> 'pending' then
    raise exception 'Seule une réservation en attente peut être confirmée' using errcode = '23514';
  end if;
  if unit_price_minor is null or unit_price_minor <= 0 then
    raise exception 'Indiquez le prix unitaire' using errcode = '22023';
  end if;
  if r.fulfilment = 'delivery' and (delivery_fee_minor is null or delivery_fee_minor < 0) then
    raise exception 'Indiquez les frais de livraison (0 s''ils sont offerts)' using errcode = '22023';
  end if;
  if deadline is null or deadline <= now() then
    raise exception 'La date limite doit être dans le futur' using errcode = '22023';
  end if;

  select * into p from public.spare_parts where id = r.spare_part_id for update;
  if p.publication_status = 'archived' then
    raise exception 'Pièce archivée : réservation impossible' using errcode = '23514';
  end if;
  if p.stock_quantity < r.quantity then
    raise exception 'Stock insuffisant (% en stock pour % demandée(s)) : mettez le stock à jour à réception de la pièce',
      p.stock_quantity, r.quantity using errcode = '23514';
  end if;

  update public.spare_parts set stock_quantity = stock_quantity - r.quantity where id = p.id;
  update public.part_reservations
     set status = 'confirmed',
         unit_price_minor = confirm_part_reservation.unit_price_minor,
         delivery_fee_minor = case when r.fulfilment = 'delivery'
                                   then confirm_part_reservation.delivery_fee_minor end,
         expires_at = deadline,
         stock_deducted = r.quantity,
         confirmed_at = now(),
         confirmed_by = auth.uid(),
         status_reason = null
   where id = r.id;
end;
$$;

revoke all on function public.confirm_part_reservation(uuid, bigint, bigint, timestamptz) from public;
grant execute on function public.confirm_part_reservation(uuid, bigint, bigint, timestamptz)
  to authenticated;

-- Remise effectuée (confirmée → remise) ou annulation (en attente ou confirmée → annulée,
-- motif obligatoire, stock rendu).
create function public.change_part_reservation_status(
  target uuid,
  new_status public.part_reservation_status,
  reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.part_reservations;
  clean_reason text := nullif(btrim(coalesce(reason, '')), '');
begin
  if not private.has_role('super_admin', 'manager', 'sales') then
    raise exception 'Modification de réservation non autorisée' using errcode = '42501';
  end if;
  if clean_reason is not null and length(clean_reason) > 500 then
    raise exception 'Motif trop long' using errcode = '22023';
  end if;
  select * into r from public.part_reservations where id = target for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = '22023';
  end if;

  if new_status = 'fulfilled' then
    if r.status <> 'confirmed' then
      raise exception 'Seule une réservation confirmée peut être remise' using errcode = '23514';
    end if;
    update public.part_reservations
       set status = 'fulfilled', closed_at = now(), status_reason = clean_reason
     where id = r.id;
  elsif new_status = 'cancelled' then
    if r.status not in ('pending', 'confirmed') then
      raise exception 'Cette réservation est déjà close' using errcode = '23514';
    end if;
    if clean_reason is null then
      raise exception 'Indiquez le motif' using errcode = '22023';
    end if;
    perform private.return_part_reservation_stock(r);
    update public.part_reservations
       set status = 'cancelled', closed_at = now(), status_reason = clean_reason,
           stock_deducted = 0
     where id = r.id;
  else
    raise exception 'Ce statut ne se choisit pas ici' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.change_part_reservation_status(uuid, public.part_reservation_status,
  text) from public;
grant execute on function public.change_part_reservation_status(uuid,
  public.part_reservation_status, text) to authenticated;

-- Expiration des réservations confirmées dont la date limite est passée : stock rendu.
create function public.expire_part_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.part_reservations;
  expired integer := 0;
begin
  for r in
    select * from public.part_reservations
     where status = 'confirmed' and expires_at <= now()
     order by expires_at
     for update skip locked
  loop
    perform private.return_part_reservation_stock(r);
    update public.part_reservations
       set status = 'expired', closed_at = now(), stock_deducted = 0,
           status_reason = 'Date limite dépassée : expiration automatique'
     where id = r.id;
    expired := expired + 1;
  end loop;
  return expired;
end;
$$;

revoke all on function public.expire_part_reservations() from public;
grant execute on function public.expire_part_reservations() to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('axis-expire-part-reservations', '9 * * * *',
                          'select public.expire_part_reservations()');
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Notifications (file d'e-mails)
-- ---------------------------------------------------------------------

create function private.notify_part_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ctx jsonb;
  customer_email text;
begin
  select jsonb_build_object(
           'reservation_id', new.id,
           'reference', new.reference,
           'status', new.status,
           'customer_name', c.first_name || ' ' || c.last_name,
           'customer_phone', c.phone_e164,
           'part', p.name,
           'part_reference', p.reference,
           'quantity', new.quantity,
           'fulfilment', new.fulfilment,
           'delivery_address', concat_ws(', ', new.delivery_address, new.delivery_city),
           'currency', new.currency_code,
           'decimals', cur.decimals,
           'unit_price_minor', new.unit_price_minor::text,
           'delivery_fee_minor', new.delivery_fee_minor::text,
           'expires_at', new.expires_at,
           'reason', new.status_reason),
         c.email
    into ctx, customer_email
    from public.customers c, public.spare_parts p, public.currencies cur
   where c.id = new.customer_id and p.id = new.spare_part_id and cur.code = new.currency_code;

  if tg_op = 'INSERT' then
    perform private.enqueue_email('part_reservation_received', null, ctx);
    if customer_email is not null then
      perform private.enqueue_email('part_reservation_received', customer_email, ctx);
    end if;
  elsif new.status in ('confirmed', 'cancelled', 'expired') and customer_email is not null then
    perform private.enqueue_email('part_reservation_' || new.status, customer_email, ctx);
  end if;
  return new;
end;
$$;

create trigger part_reservations_notify_insert
  after insert on public.part_reservations
  for each row execute function private.notify_part_reservation();
create trigger part_reservations_notify_status
  after update of status on public.part_reservations
  for each row when (new.status is distinct from old.status)
  execute function private.notify_part_reservation();
