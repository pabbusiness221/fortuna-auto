-- =====================================================================
-- Migration : réservations et espace client (Sprint 7)
-- Tickets  : FA-078 à FA-088, FA-186, FA-187 (réservations), FA-195 à FA-199, FA-202
--            (espace client, rattachement sécurisé des dossiers).
-- Objet    : - acompte calculé en base : surcharge du véhicule, sinon palier selon le prix,
--              sinon montant par défaut de la devise (section 4.5) ;
--            - création, changement de statut, confirmation et annulation par des fonctions
--              transactionnelles : plus aucune écriture directe sur les réservations ;
--            - confirmation subordonnée à l'acompte confirmé, véhicule bloqué (« Réservé »)
--              puis libéré à l'annulation ou à l'expiration ;
--            - expiration planifiée (pg_cron si disponible, route /api/cron/reservations) ;
--            - rattachement des fiches au compte client après vérification de l'e-mail.
-- Tables   : public.deposit_tiers (nouvelle, RLS) ; colonnes ajoutées à reservations et
--            business_settings ; vue business_settings_public complétée.
-- RLS      : réservations en lecture seule par l'API (écritures via les fonctions).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Paramètres des réservations (FA-079, FA-080) – ⚠ montants et durées à fournir
-- ---------------------------------------------------------------------

-- Délai laissé pour régler l'acompte une fois la demande acceptée (« En attente de paiement »).
alter table public.business_settings
  add column payment_delay_hours integer check (payment_delay_hours > 0);

-- Paliers d'acompte selon le prix du véhicule, par devise (section 4.5, v2.1).
create table public.deposit_tiers (
  id uuid primary key default gen_random_uuid(),
  currency_code char(3) not null references public.currencies (code),
  -- Le palier s'applique aux véhicules dont le prix est supérieur ou égal à ce seuil.
  min_price_minor bigint not null check (min_price_minor >= 0),
  deposit_minor bigint not null check (deposit_minor > 0),
  created_at timestamptz not null default now(),
  unique (currency_code, min_price_minor)
);
alter table public.deposit_tiers enable row level security;

create policy "paliers d'acompte : lecture personnel" on public.deposit_tiers
  for select to authenticated using (private.is_staff());
create policy "paliers d'acompte : gestion super admin" on public.deposit_tiers
  for all to authenticated
  using (private.has_role('super_admin')) with check (private.has_role('super_admin'));

grant select, insert, update, delete on public.deposit_tiers to authenticated;
grant all on public.deposit_tiers to service_role;

create trigger deposit_tiers_log_activity
  after insert or update or delete on public.deposit_tiers
  for each row execute function private.log_activity();

-- Limitation de débit du formulaire public de réservation (FA-188).
insert into private.form_rate_limits (form, window_seconds, max_per_client, max_per_phone, max_global)
values ('reservation', 3600, 5, 3, 60);

-- Acompte applicable à un véhicule, dans sa devise ; null si rien n'est configuré.
create function private.deposit_for_vehicle(target uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    v.deposit_override_minor,
    (select t.deposit_minor from public.deposit_tiers t
      where t.currency_code = v.currency_code and t.min_price_minor <= v.price_minor
      order by t.min_price_minor desc limit 1),
    case v.currency_code
      when 'XOF' then s.deposit_default_xof_minor
      when 'EUR' then s.deposit_default_eur_minor
    end)
  from public.vehicles v cross join public.business_settings s
  where v.id = target;
$$;

-- Conditions affichées avant la soumission (section 4.5) : véhicule publié uniquement.
-- `status` : open (réservable), unavailable (déjà réservé, vendu...), not_configured
-- (aucun acompte défini : réservation en ligne fermée pour ce véhicule).
create function public.reservation_quote(target_vehicle uuid)
returns table (
  status text,
  deposit_minor bigint,
  currency_code char(3),
  currency_decimals integer,
  validity_hours integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when v.commercial_status <> 'available' then 'unavailable'
      when private.deposit_for_vehicle(v.id) is null then 'not_configured'
      else 'open'
    end,
    private.deposit_for_vehicle(v.id),
    v.currency_code,
    c.decimals::integer,
    s.reservation_validity_hours
  from public.vehicles v
  join public.currencies c on c.code = v.currency_code
  cross join public.business_settings s
  where v.id = target_vehicle and v.publication_status = 'published';
$$;

revoke all on function public.reservation_quote(uuid) from public;
grant execute on function public.reservation_quote(uuid) to anon, authenticated, service_role;

-- Conditions publiques d'annulation et de remboursement (affichées avec le formulaire).
create or replace view public.business_settings_public
with (security_barrier = true)
as
select s.company_name, s.slogan, s.phone_e164, s.contact_email, s.legal_name, s.legal_form,
       s.ninea, s.rccm, s.address, s.opening_hours, s.publication_director,
       s.cancellation_terms, s.refund_terms
from public.business_settings s;

-- ---------------------------------------------------------------------
-- Réservations : instantané du véhicule, délai de paiement, écritures contrôlées
-- ---------------------------------------------------------------------

-- Le véhicule tel qu'il a été réservé : affiché au client même si la fiche est dépubliée.
alter table public.reservations
  add column vehicle_label text,
  add column vehicle_reference text,
  add column payment_due_at timestamptz;

create function private.snapshot_reservation_vehicle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select concat_ws(' ', b.name, m.name, v.version, v.year::text), v.reference
    into new.vehicle_label, new.vehicle_reference
    from public.vehicles v
    join public.brands b on b.id = v.brand_id
    join public.vehicle_models m on m.id = v.model_id
   where v.id = new.vehicle_id;
  return new;
end;
$$;

create trigger reservations_snapshot_vehicle
  before insert on public.reservations
  for each row execute function private.snapshot_reservation_vehicle();

update public.reservations r
   set vehicle_label = concat_ws(' ', b.name, m.name, v.version, v.year::text),
       vehicle_reference = v.reference
  from public.vehicles v
  join public.brands b on b.id = v.brand_id
  join public.vehicle_models m on m.id = v.model_id
 where v.id = r.vehicle_id and r.vehicle_label is null;

-- Création et statuts passent par les fonctions ci-dessous (section 4.5, v2.1).
drop policy "réservations : création" on public.reservations;
drop policy "réservations : modification" on public.reservations;

-- Véhicule libéré quand une réservation confirmée est annulée ou expire.
create function private.release_reserved_vehicle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'confirmed' and new.status in ('cancelled', 'expired') then
    update public.vehicles set commercial_status = 'available'
     where id = new.vehicle_id and commercial_status = 'reserved';
  end if;
  return new;
end;
$$;

create trigger reservations_release_vehicle
  after update of status on public.reservations
  for each row when (new.status is distinct from old.status)
  execute function private.release_reserved_vehicle();

-- Acompte effectivement encaissé : paiements confirmés moins remboursements.
create function private.reservation_paid_minor(target uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(p.amount_minor) from public.payments p
                    where p.reservation_id = target and p.status = 'confirmed'), 0)
       - coalesce((select sum(f.amount_minor) from public.refunds f
                    join public.payments p on p.id = f.payment_id
                    where p.reservation_id = target), 0);
$$;

-- Contrôles communs à la création d'une réservation.
create function private.insert_reservation(customer uuid, target_vehicle uuid, note text)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vehicles;
  deposit bigint;
  created public.reservations;
begin
  -- Verrou partagé : le statut du véhicule ne change pas pendant la création.
  select * into v from public.vehicles where id = target_vehicle for share;
  if not found or v.publication_status <> 'published' or v.commercial_status <> 'available' then
    raise exception 'Ce véhicule n''est plus disponible à la réservation' using errcode = '23514';
  end if;
  deposit := private.deposit_for_vehicle(v.id);
  if deposit is null then
    raise exception 'Réservation en ligne indisponible pour ce véhicule : contactez-nous'
      using errcode = '23514';
  end if;
  if exists (select 1 from public.reservations r
             join public.customers c on c.id = r.customer_id
             where (c.id = customer or c.merged_into_id = customer) and r.vehicle_id = v.id
               and r.status in ('pending', 'under_review', 'awaiting_payment', 'confirmed')) then
    raise exception 'Une demande est déjà en cours pour ce véhicule' using errcode = '23514';
  end if;

  insert into public.reservations (customer_id, vehicle_id, deposit_amount_minor, currency_code,
                                   comment, terms_accepted_at)
  values (customer, v.id, deposit, v.currency_code, note, now())
  returning * into created;
  return created;
end;
$$;

-- FA-078, FA-186 : demande de réservation depuis le site, avec ou sans compte. Sans compte, une
-- nouvelle fiche client est créée : elle n'est jamais rattachée à une fiche existante sur la
-- seule base du numéro saisi (section 4.8) ; l'équipe fusionne les doublons (FA-191).
create function public.submit_reservation(
  target_vehicle uuid,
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
  customer uuid;
  created public.reservations;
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
  if clean_note is not null and length(clean_note) > 1000 then
    raise exception 'Commentaire trop long' using errcode = '22023';
  end if;
  if terms_accepted is not true then
    raise exception 'Les conditions de réservation doivent être acceptées' using errcode = '22023';
  end if;
  if client_key is null or client_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;

  perform private.enforce_form_rate_limit('reservation', client_key, phone);

  -- Client connecté : sa propre fiche (créée au besoin, rattachée à son compte).
  if private.has_role('customer') then
    customer := private.current_customer_id();
  end if;
  if customer is null then
    insert into public.customers (profile_id, first_name, last_name, phone_e164, email, source)
    values (case when private.has_role('customer') then auth.uid() end,
            clean_first, clean_last, phone, clean_email, 'web_form')
    returning id into customer;
  end if;

  created := private.insert_reservation(customer, target_vehicle, clean_note);
  return created.reference;
end;
$$;

revoke all on function public.submit_reservation(uuid, text, text, text, text, text, boolean, text)
  from public;
grant execute on function public.submit_reservation(uuid, text, text, text, text, text, boolean, text)
  to anon, authenticated, service_role;

-- Réservation saisie par l'équipe pour un client existant (vente au point de vente).
create function public.create_reservation(target_customer uuid, target_vehicle uuid, note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.reservations;
begin
  if not private.has_role('super_admin', 'manager', 'sales') then
    raise exception 'Création de réservation non autorisée' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers c
                 where c.id = target_customer and c.merged_into_id is null) then
    raise exception 'Fiche client introuvable ou fusionnée' using errcode = '22023';
  end if;
  created := private.insert_reservation(target_customer, target_vehicle,
                                        nullif(btrim(coalesce(note, '')), ''));
  return created.id;
end;
$$;

revoke all on function public.create_reservation(uuid, uuid, text) from public;
grant execute on function public.create_reservation(uuid, uuid, text) to authenticated;

-- FA-083, FA-084, FA-085 : changement de statut par l'équipe, historisé avec son commentaire.
-- « Confirmée » exige l'acompte confirmé et une durée de validité configurée ; le véhicule
-- passe alors « Réservé » (l'index unique partiel reste le verrou ultime).
create function public.change_reservation_status(
  target uuid,
  new_status public.reservation_status,
  status_comment text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservations;
  s public.business_settings;
  reason text := nullif(btrim(coalesce(status_comment, '')), '');
begin
  if not private.has_role('super_admin', 'manager', 'sales') then
    raise exception 'Modification de réservation non autorisée' using errcode = '42501';
  end if;
  if new_status in ('pending', 'expired') then
    raise exception 'Ce statut ne se choisit pas manuellement' using errcode = '22023';
  end if;
  if new_status in ('refused', 'cancelled') and reason is null then
    raise exception 'Indiquez le motif' using errcode = '22023';
  end if;
  if reason is not null and length(reason) > 500 then
    raise exception 'Commentaire trop long' using errcode = '22023';
  end if;

  select * into r from public.reservations where id = target for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = '22023';
  end if;
  select * into s from public.business_settings;
  perform set_config('fortuna.status_comment', coalesce(reason, ''), true);

  if new_status = 'awaiting_payment' then
    update public.reservations
       set status = new_status,
           payment_due_at = case when s.payment_delay_hours is not null
                                 then now() + make_interval(hours => s.payment_delay_hours) end
     where id = r.id;
  elsif new_status = 'confirmed' then
    if r.status <> 'awaiting_payment' then
      raise exception 'Transition de réservation interdite : % → %', r.status, new_status
        using errcode = '23514';
    end if;
    if s.reservation_validity_hours is null then
      raise exception 'Durée de validité des réservations non configurée (paramètres des réservations)'
        using errcode = '23514';
    end if;
    if private.reservation_paid_minor(r.id) < r.deposit_amount_minor then
      raise exception 'Acompte non réglé : enregistrez le paiement et faites-le confirmer'
        using errcode = '23514';
    end if;
    update public.vehicles set commercial_status = 'reserved'
     where id = r.vehicle_id and commercial_status = 'available';
    if not found then
      raise exception 'Le véhicule n''est plus disponible' using errcode = '23514';
    end if;
    update public.reservations
       set status = new_status, confirmed_at = now(), confirmed_by = auth.uid(),
           expires_at = now() + make_interval(hours => s.reservation_validity_hours)
     where id = r.id;
  else
    update public.reservations set status = new_status where id = r.id;
  end if;
end;
$$;

revoke all on function public.change_reservation_status(uuid, public.reservation_status, text)
  from public;
grant execute on function public.change_reservation_status(uuid, public.reservation_status, text)
  to authenticated;

-- FA-085 : le client annule lui-même une demande non encore confirmée.
create function public.cancel_my_reservation(target uuid, reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservations;
  clean_reason text := left(nullif(btrim(coalesce(reason, '')), ''), 500);
begin
  select * into r from public.reservations
   where id = target and private.is_own_customer(customer_id)
   for update;
  if not found then
    raise exception 'Réservation introuvable' using errcode = '22023';
  end if;
  if r.status not in ('pending', 'under_review', 'awaiting_payment') then
    raise exception 'Cette réservation ne peut plus être annulée en ligne : contactez-nous'
      using errcode = '23514';
  end if;
  perform set_config('fortuna.status_comment',
                     concat_ws(' : ', 'Annulée par le client', clean_reason), true);
  update public.reservations set status = 'cancelled' where id = r.id;
end;
$$;

revoke all on function public.cancel_my_reservation(uuid, text) from public;
grant execute on function public.cancel_my_reservation(uuid, text) to authenticated;

-- FA-086, FA-187 : expiration des réservations confirmées échues et des demandes dont le délai
-- de paiement est dépassé. Appelée par pg_cron (ci-dessous) ou par la tâche serveur.
create function public.expire_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired integer;
begin
  perform set_config('fortuna.status_comment', 'Délai dépassé : expiration automatique', true);
  with due as (
    update public.reservations set status = 'expired'
     where (status = 'confirmed' and expires_at <= now())
        or (status = 'awaiting_payment' and payment_due_at <= now())
    returning 1
  )
  select count(*) into expired from due;
  return expired;
end;
$$;

revoke all on function public.expire_reservations() from public;
grant execute on function public.expire_reservations() to service_role;

-- Planification horaire dans la base quand pg_cron est disponible (Supabase) ; sinon, la route
-- /api/cron/reservations (Vercel Cron) appelle la même fonction.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('fortuna-expire-reservations', '7 * * * *',
                          'select public.expire_reservations()');
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Fiches clients : fusion réutilisable et rattachement au compte (FA-191, FA-198)
-- ---------------------------------------------------------------------

-- Cœur de la fusion, sans contrôle de rôle (appelé par des fonctions qui le font).
create function private.merge_customer_records(source_id uuid, target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  src public.customers;
  tgt public.customers;
begin
  if source_id is null or target_id is null or source_id = target_id then
    raise exception 'Choisissez deux fiches différentes' using errcode = '22023';
  end if;

  -- Verrouillage dans un ordre stable : deux fusions croisées ne s'interbloquent pas.
  perform 1 from public.customers where id in (source_id, target_id) order by id for update;
  select * into src from public.customers where id = source_id;
  select * into tgt from public.customers where id = target_id;
  if src.id is null or tgt.id is null then
    raise exception 'Fiche client introuvable' using errcode = '22023';
  end if;
  if src.merged_into_id is not null or tgt.merged_into_id is not null then
    raise exception 'Une des deux fiches est déjà fusionnée' using errcode = '23514';
  end if;
  if src.profile_id is not null and tgt.profile_id is not null then
    raise exception 'Les deux fiches sont rattachées à un compte client : fusion impossible'
      using errcode = '23514';
  end if;

  update public.customers set profile_id = null where id = src.id and src.profile_id is not null;
  update public.customers
     set profile_id = coalesce(tgt.profile_id, src.profile_id),
         email = coalesce(tgt.email, src.email),
         address = coalesce(tgt.address, src.address),
         city = coalesce(tgt.city, src.city)
   where id = tgt.id;

  update public.customers set merged_into_id = tgt.id where merged_into_id = src.id;
  update public.customers
     set merged_into_id = tgt.id, merged_at = now(), merged_by = auth.uid()
   where id = src.id;
end;
$$;

create or replace function public.merge_customers(source_id uuid, target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Seuls le Commercial et le Super administrateur fusionnent des fiches'
      using errcode = '42501';
  end if;
  perform private.merge_customer_records(source_id, target_id);
end;
$$;

-- Adresse e-mail vérifiée du compte connecté (null si non confirmée).
create function private.verified_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

-- FA-198 : rattache au compte les fiches créées sans compte avec la MÊME adresse e-mail, une
-- fois celle-ci vérifiée (connexion par code envoyé à cette adresse). Le numéro de téléphone
-- seul ne suffit jamais. Renvoie le nombre de fiches rattachées.
create function public.claim_customer_records()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  mail text := private.verified_email();
  main uuid := private.current_customer_id();
  orphan record;
  claimed integer := 0;
begin
  if not private.has_role('customer') or mail is null then
    return 0;
  end if;
  for orphan in
    select c.id from public.customers c
     where lower(c.email) = mail and c.profile_id is null and c.merged_into_id is null
       and c.id is distinct from main
     order by c.created_at
     for update
  loop
    if main is null then
      update public.customers set profile_id = auth.uid() where id = orphan.id;
      main := orphan.id;
    else
      perform private.merge_customer_records(orphan.id, main);
    end if;
    claimed := claimed + 1;
  end loop;
  return claimed;
end;
$$;

revoke all on function public.claim_customer_records() from public;
grant execute on function public.claim_customer_records() to authenticated;

-- Profil du client connecté (section 3.2) : crée sa fiche au besoin, sinon la met à jour.
-- L'e-mail de la fiche est celui, vérifié, du compte.
create function public.save_my_customer_profile(
  first_name text,
  last_name text,
  phone text,
  address text default null,
  city text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_first text := btrim(coalesce(first_name, ''));
  clean_last text := btrim(coalesce(last_name, ''));
  clean_address text := left(nullif(btrim(coalesce(address, '')), ''), 300);
  clean_city text := left(nullif(btrim(coalesce(city, '')), ''), 80);
  mail text := private.verified_email();
  main uuid := private.current_customer_id();
begin
  if not private.has_role('customer') then
    raise exception 'Réservé aux comptes clients' using errcode = '42501';
  end if;
  if length(clean_first) not between 1 and 80 or length(clean_last) not between 1 and 80 then
    raise exception 'Nom ou prénom invalide' using errcode = '22023';
  end if;
  if phone is null or phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Téléphone invalide' using errcode = '22023';
  end if;

  if main is null then
    insert into public.customers (profile_id, first_name, last_name, phone_e164, email,
                                  address, city, source)
    values (auth.uid(), clean_first, clean_last, phone, mail, clean_address, clean_city, 'web_form')
    returning id into main;
  else
    update public.customers
       set first_name = clean_first, last_name = clean_last, phone_e164 = phone,
           email = coalesce(mail, email), address = clean_address, city = clean_city
     where id = main;
  end if;
  update public.profiles
     set full_name = clean_first || ' ' || clean_last, phone_e164 = phone
   where id = auth.uid();
  return main;
end;
$$;

revoke all on function public.save_my_customer_profile(text, text, text, text, text) from public;
grant execute on function public.save_my_customer_profile(text, text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------
-- FA-199, FA-202 : le client lit les dossiers de sa fiche ET des fiches fusionnées dans la
-- sienne (dossiers soumis sans compte puis rattachés), jamais ceux d'un autre client.
-- ---------------------------------------------------------------------

create function private.is_own_customer(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target is not null and exists (
    select 1 from public.customers c
    where c.id = target
      and private.current_customer_id() is not null
      and (c.id = private.current_customer_id() or c.merged_into_id = private.current_customer_id()));
$$;

drop policy "réservations : lecture" on public.reservations;
create policy "réservations : lecture" on public.reservations
  for select to authenticated
  using (private.is_staff() or private.is_own_customer(customer_id));

drop policy "historique réservations : lecture" on public.reservation_history;
create policy "historique réservations : lecture" on public.reservation_history
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.reservations r
    where r.id = reservation_id and private.is_own_customer(r.customer_id)));

drop policy "courtage : lecture" on public.brokerage_requests;
create policy "courtage : lecture" on public.brokerage_requests
  for select to authenticated
  using (private.is_staff() or private.is_own_customer(customer_id));

drop policy "propositions : lecture" on public.brokerage_proposals;
create policy "propositions : lecture" on public.brokerage_proposals
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.brokerage_requests b
    where b.id = request_id and private.is_own_customer(b.customer_id)));

drop policy "importations : lecture" on public.imports;
create policy "importations : lecture" on public.imports
  for select to authenticated
  using (private.is_staff() or private.is_own_customer(customer_id));

drop policy "étapes import : lecture" on public.import_status_history;
create policy "étapes import : lecture" on public.import_status_history
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.imports i
    where i.id = import_id and private.is_own_customer(i.customer_id)));

drop policy "documents import : lecture" on public.import_documents;
create policy "documents import : lecture" on public.import_documents
  for select to authenticated
  using (private.is_staff() or (is_customer_visible and exists (
    select 1 from public.imports i
    where i.id = import_id and private.is_own_customer(i.customer_id))));

drop policy "ventes : lecture" on public.sales;
create policy "ventes : lecture" on public.sales
  for select to authenticated
  using (private.is_staff() or private.is_own_customer(customer_id));

drop policy "paiements : lecture" on public.payments;
create policy "paiements : lecture" on public.payments
  for select to authenticated
  using (
    private.is_staff()
    or exists (select 1 from public.reservations r
               where r.id = reservation_id and private.is_own_customer(r.customer_id))
    or exists (select 1 from public.sales s
               where s.id = sale_id and private.is_own_customer(s.customer_id))
  );

drop policy "documents commerciaux : lecture" on public.commercial_documents;
create policy "documents commerciaux : lecture" on public.commercial_documents
  for select to authenticated
  using (
    private.is_staff()
    or exists (select 1 from public.reservations r
               where r.id = reservation_id and private.is_own_customer(r.customer_id))
    or exists (select 1 from public.sales s
               where s.id = sale_id and private.is_own_customer(s.customer_id))
    or exists (select 1 from public.payments p
               left join public.reservations r on r.id = p.reservation_id
               left join public.sales s on s.id = p.sale_id
               where p.id = payment_id
                 and (private.is_own_customer(r.customer_id) or private.is_own_customer(s.customer_id)))
  );
