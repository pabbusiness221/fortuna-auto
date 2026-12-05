-- =====================================================================
-- Migration : gestion des dossiers de courtage et d'importation (Sprint 8)
-- Tickets  : FA-089 à FA-095 (courtage), FA-096 à FA-106, FA-189, FA-190 (importation),
--            FA-139, FA-140, FA-142 (notifications), FA-200 (suivi client).
-- Objet    : - commission déplacée dans une table réservée au personnel : la RLS filtre les
--              lignes, pas les colonnes, et le client lit sa propre demande ;
--            - demandes de courtage (site public ou équipe), affectation, propositions,
--              statuts historisés et transformation en importation ou en réservation, par
--              des fonctions transactionnelles uniquement ;
--            - fournisseurs, pays d'origine paramétrables, devise de référence du dossier et
--              conversion au taux figé (taux immuable référencé par la transaction) ;
--            - règles d'étapes d'importation (véhicule associé après l'achat, clôture) ;
--            - documents d'importation dans un compartiment privé ;
--            - e-mails : demande de courtage reçue, proposition, étapes d'importation.
-- Tables   : public.brokerage_commissions, public.brokerage_status_history,
--            public.suppliers, public.origin_countries (nouvelles, RLS).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Courtage : commission interne (FA-093)
-- ---------------------------------------------------------------------

-- Les tables sont vides en production à cette date : aucune donnée à reprendre.
alter table public.brokerage_requests
  drop column commission_type,
  drop column commission_fixed_minor,
  drop column commission_percent_bp,
  drop column commission_currency;

-- Montant fixe ou pourcentage (points de base, 1 % = 100), dans la devise de l'opération.
create table public.brokerage_commissions (
  request_id uuid primary key references public.brokerage_requests (id) on delete cascade,
  commission_type public.commission_type not null,
  fixed_minor bigint check (fixed_minor > 0),
  percent_bp integer check (percent_bp between 1 and 10000),
  currency_code char(3) not null references public.currencies (code)
    check (currency_code in ('XOF', 'EUR')),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles (id),
  check (
    (commission_type = 'fixed' and fixed_minor is not null and percent_bp is null)
    or (commission_type = 'percent' and percent_bp is not null and fixed_minor is null)
  )
);
alter table public.brokerage_commissions enable row level security;

-- Lecture : personnel (Comptable : lecture des commissions) ; écriture par fonction.
create policy "commissions : lecture personnel" on public.brokerage_commissions
  for select to authenticated using (private.is_staff());
grant select on public.brokerage_commissions to authenticated;
grant all on public.brokerage_commissions to service_role;

create trigger brokerage_commissions_set_updated_at
  before update on public.brokerage_commissions
  for each row execute function private.set_updated_at();
create trigger brokerage_commissions_log_activity
  after insert or update or delete on public.brokerage_commissions
  for each row execute function private.log_activity();

-- ---------------------------------------------------------------------
-- Courtage : historique et transitions (FA-094)
-- ---------------------------------------------------------------------

create table public.brokerage_status_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.brokerage_requests (id) on delete restrict,
  old_status public.brokerage_status,
  new_status public.brokerage_status not null,
  comment text,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
create index brokerage_status_history_request_idx
  on public.brokerage_status_history (request_id, changed_at);
alter table public.brokerage_status_history enable row level security;

create policy "historique courtage : lecture" on public.brokerage_status_history
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.brokerage_requests b
    where b.id = request_id and private.is_own_customer(b.customer_id)));
grant select on public.brokerage_status_history to authenticated;
grant all on public.brokerage_status_history to service_role;

create function private.record_brokerage_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.brokerage_status_history (request_id, old_status, new_status, comment, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            nullif(current_setting('fortuna.status_comment', true), ''), auth.uid());
  end if;
  return new;
end;
$$;

create trigger brokerage_requests_record_history
  after insert or update on public.brokerage_requests
  for each row execute function private.record_brokerage_history();

-- Transitions autorisées (copie dans src/features/brokerage/labels.ts) ; « Transformée »
-- n'est posée que par les fonctions de transformation, avec le lien vers l'opération.
create function private.guard_brokerage_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed public.brokerage_status[];
begin
  if new.status is distinct from old.status then
    allowed := case old.status
      when 'new' then array['in_progress', 'proposal_sent', 'refused', 'cancelled']
      when 'in_progress' then array['proposal_sent', 'negotiating', 'refused', 'cancelled']
      when 'proposal_sent' then array['in_progress', 'negotiating', 'accepted', 'refused', 'cancelled']
      when 'negotiating' then array['in_progress', 'proposal_sent', 'accepted', 'refused', 'cancelled']
      when 'accepted' then array['converted', 'cancelled']
      else array[]::text[]
    end::public.brokerage_status[];
    if not new.status = any (allowed) then
      raise exception 'Transition de courtage interdite : % → %', old.status, new.status
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger brokerage_requests_guard_status
  before update on public.brokerage_requests
  for each row execute function private.guard_brokerage_status();

-- Fiches actives uniquement (une fiche fusionnée ne reçoit plus de dossier).
create trigger brokerage_requests_active_customer
  before insert or update of customer_id on public.brokerage_requests
  for each row execute function private.guard_active_customer();
create trigger imports_active_customer
  before insert or update of customer_id on public.imports
  for each row execute function private.guard_active_customer();

-- Écritures du courtage par les fonctions ci-dessous uniquement.
drop policy "courtage : création" on public.brokerage_requests;
drop policy "courtage : modification" on public.brokerage_requests;
drop policy "propositions : création" on public.brokerage_proposals;
drop policy "propositions : modification" on public.brokerage_proposals;

insert into private.form_rate_limits (form, window_seconds, max_per_client, max_per_phone, max_global)
values ('brokerage', 3600, 5, 3, 60);

-- Critères de recherche validés (formulaire public ou saisie de l'équipe) puis enregistrés.
create function private.insert_brokerage(customer uuid, criteria jsonb)
returns public.brokerage_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := coalesce(criteria, '{}'::jsonb);
  v_brand text := nullif(btrim(coalesce(c ->> 'brand', '')), '');
  v_model text := nullif(btrim(coalesce(c ->> 'model', '')), '');
  v_comments text := nullif(btrim(coalesce(c ->> 'comments', '')), '');
  v_year_min text := nullif(btrim(coalesce(c ->> 'year_min', '')), '');
  v_year_max text := nullif(btrim(coalesce(c ->> 'year_max', '')), '');
  v_budget text := nullif(btrim(coalesce(c ->> 'budget_minor', '')), '');
  v_currency text := nullif(upper(btrim(coalesce(c ->> 'budget_currency', ''))), '');
  v_condition text := nullif(btrim(coalesce(c ->> 'condition', '')), '');
  v_fuel text := nullif(btrim(coalesce(c ->> 'fuel', '')), '');
  v_transmission text := nullif(btrim(coalesce(c ->> 'transmission', '')), '');
  v_origin text := nullif(upper(btrim(coalesce(c ->> 'origin_country', ''))), '');
  created public.brokerage_requests;
begin
  if v_brand is null and v_comments is null then
    raise exception 'Indiquez au moins la marque souhaitée ou décrivez votre recherche'
      using errcode = '22023';
  end if;
  if length(coalesce(v_brand, '')) > 80 or length(coalesce(v_model, '')) > 80
     or length(coalesce(v_comments, '')) > 2000 then
    raise exception 'Texte trop long' using errcode = '22023';
  end if;
  if (v_year_min is not null and v_year_min !~ '^\d{4}$')
     or (v_year_max is not null and v_year_max !~ '^\d{4}$') then
    raise exception 'Année invalide' using errcode = '22023';
  end if;
  if (v_budget is null) <> (v_currency is null) then
    raise exception 'Indiquez le budget et sa devise' using errcode = '22023';
  end if;
  if v_budget is not null and (v_budget !~ '^\d{1,15}$' or v_budget::bigint <= 0) then
    raise exception 'Budget invalide' using errcode = '22023';
  end if;
  if v_currency is not null
     and not exists (select 1 from public.currencies where code = v_currency and is_active) then
    raise exception 'Devise invalide' using errcode = '22023';
  end if;
  if v_condition is not null
     and not v_condition = any (enum_range(null::public.vehicle_condition)::text[]) then
    raise exception 'État invalide' using errcode = '22023';
  end if;
  if v_fuel is not null and not v_fuel = any (enum_range(null::public.fuel_type)::text[]) then
    raise exception 'Carburant invalide' using errcode = '22023';
  end if;
  if v_transmission is not null
     and not v_transmission = any (enum_range(null::public.transmission_type)::text[]) then
    raise exception 'Transmission invalide' using errcode = '22023';
  end if;
  if v_origin is not null and v_origin !~ '^[A-Z]{2}$' then
    raise exception 'Pays invalide' using errcode = '22023';
  end if;

  insert into public.brokerage_requests (customer_id, brand, model, year_min, year_max,
                                         budget_minor, budget_currency, condition, fuel,
                                         transmission, desired_origin_country, comments)
  values (customer, v_brand, v_model, v_year_min::smallint, v_year_max::smallint,
          v_budget::bigint, v_currency, v_condition::public.vehicle_condition,
          v_fuel::public.fuel_type, v_transmission::public.transmission_type, v_origin, v_comments)
  returning * into created;
  return created;
end;
$$;

-- FA-089, FA-090 : demande de courtage depuis le site. Sans compte, une nouvelle fiche est
-- créée (jamais rattachée sur la seule base du numéro, section 4.8).
create function public.submit_brokerage_request(
  first_name text,
  last_name text,
  phone text,
  email text,
  criteria jsonb,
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
  customer uuid;
  created public.brokerage_requests;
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
  if client_key is null or client_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;

  perform private.enforce_form_rate_limit('brokerage', client_key, phone);

  if private.has_role('customer') then
    customer := private.current_customer_id();
  end if;
  if customer is null then
    insert into public.customers (profile_id, first_name, last_name, phone_e164, email, source)
    values (case when private.has_role('customer') then auth.uid() end,
            clean_first, clean_last, phone, clean_email, 'web_form')
    returning id into customer;
  end if;

  created := private.insert_brokerage(customer, criteria);
  return created.reference;
end;
$$;

revoke all on function public.submit_brokerage_request(text, text, text, text, jsonb, text) from public;
grant execute on function public.submit_brokerage_request(text, text, text, text, jsonb, text)
  to anon, authenticated, service_role;

-- Demande saisie par l'équipe pour un client enregistré (téléphone, WhatsApp, agence).
create function public.create_brokerage_request(target_customer uuid, criteria jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.brokerage_requests;
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Création de demande de courtage non autorisée' using errcode = '42501';
  end if;
  created := private.insert_brokerage(target_customer, criteria);
  return created.id;
end;
$$;

revoke all on function public.create_brokerage_request(uuid, jsonb) from public;
grant execute on function public.create_brokerage_request(uuid, jsonb) to authenticated;

-- FA-091 : affectation à un commercial (ou au Super administrateur), ou retrait.
create function public.assign_brokerage(target uuid, assignee uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Affectation non autorisée' using errcode = '42501';
  end if;
  if assignee is not null and not exists (
    select 1 from public.profiles p
    where p.id = assignee and p.is_active and p.role in ('super_admin', 'sales')) then
    raise exception 'Choisissez un commercial actif' using errcode = '22023';
  end if;
  update public.brokerage_requests set assigned_to = assignee where id = target;
  if not found then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.assign_brokerage(uuid, uuid) from public;
grant execute on function public.assign_brokerage(uuid, uuid) to authenticated;

-- FA-094 : statut de la demande, historisé avec son commentaire (motif pour refuser/annuler).
create function public.change_brokerage_status(
  target uuid,
  new_status public.brokerage_status,
  status_comment text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  reason text := nullif(btrim(coalesce(status_comment, '')), '');
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Modification de demande non autorisée' using errcode = '42501';
  end if;
  if new_status in ('new', 'converted') then
    raise exception 'Ce statut ne se choisit pas manuellement' using errcode = '22023';
  end if;
  if new_status in ('refused', 'cancelled') and reason is null then
    raise exception 'Indiquez le motif' using errcode = '22023';
  end if;
  if reason is not null and length(reason) > 500 then
    raise exception 'Commentaire trop long' using errcode = '22023';
  end if;
  perform set_config('fortuna.status_comment', coalesce(reason, ''), true);
  update public.brokerage_requests set status = new_status where id = target;
  if not found then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.change_brokerage_status(uuid, public.brokerage_status, text) from public;
grant execute on function public.change_brokerage_status(uuid, public.brokerage_status, text)
  to authenticated;

-- FA-093 : commission fixe ou en pourcentage ; type nul = commission retirée.
create function public.set_brokerage_commission(
  target uuid,
  commission_kind public.commission_type,
  fixed_amount_minor bigint,
  percent_points integer,
  currency char(3)
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Modification de commission non autorisée' using errcode = '42501';
  end if;
  if not exists (select 1 from public.brokerage_requests where id = target) then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
  if commission_kind is null then
    delete from public.brokerage_commissions where request_id = target;
    return;
  end if;
  if currency is null or currency not in ('XOF', 'EUR') then
    raise exception 'Devise de la commission : XOF ou EUR' using errcode = '22023';
  end if;
  if commission_kind = 'fixed' and (fixed_amount_minor is null or fixed_amount_minor <= 0) then
    raise exception 'Montant de commission invalide' using errcode = '22023';
  end if;
  if commission_kind = 'percent' and (percent_points is null or percent_points not between 1 and 10000) then
    raise exception 'Pourcentage de commission invalide (0,01 %% à 100 %%)' using errcode = '22023';
  end if;
  insert into public.brokerage_commissions (request_id, commission_type, fixed_minor, percent_bp, currency_code)
  values (target, commission_kind,
          case when commission_kind = 'fixed' then fixed_amount_minor end,
          case when commission_kind = 'percent' then percent_points end, currency)
  on conflict (request_id) do update
    set commission_type = excluded.commission_type,
        fixed_minor = excluded.fixed_minor,
        percent_bp = excluded.percent_bp,
        currency_code = excluded.currency_code,
        updated_by = auth.uid();
end;
$$;

revoke all on function public.set_brokerage_commission(uuid, public.commission_type, bigint, integer, char)
  from public;
grant execute on function public.set_brokerage_commission(uuid, public.commission_type, bigint, integer, char)
  to authenticated;

-- FA-092 : proposition de véhicule ; la demande passe « Proposition envoyée » si besoin.
create function public.add_brokerage_proposal(
  target uuid,
  description text,
  price_minor bigint default null,
  currency char(3) default null,
  proposed_vehicle uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.brokerage_requests;
  clean text := btrim(coalesce(description, ''));
  created uuid;
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Ajout de proposition non autorisé' using errcode = '42501';
  end if;
  if length(clean) not between 3 and 2000 then
    raise exception 'Décrivez la proposition (3 à 2 000 caractères)' using errcode = '22023';
  end if;
  if (price_minor is null) <> (currency is null) or (price_minor is not null and price_minor <= 0) then
    raise exception 'Prix proposé invalide' using errcode = '22023';
  end if;
  if currency is not null and currency not in ('XOF', 'EUR') then
    raise exception 'Prix proposé en XOF ou en EUR' using errcode = '22023';
  end if;
  if proposed_vehicle is not null and not exists (select 1 from public.vehicles where id = proposed_vehicle) then
    raise exception 'Véhicule introuvable' using errcode = '22023';
  end if;

  select * into r from public.brokerage_requests where id = target for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
  if r.status not in ('new', 'in_progress', 'proposal_sent', 'negotiating') then
    raise exception 'La demande n''accepte plus de proposition' using errcode = '23514';
  end if;

  insert into public.brokerage_proposals (request_id, vehicle_id, description, price_minor, currency_code)
  values (r.id, proposed_vehicle, clean, price_minor, currency)
  returning id into created;

  if r.status in ('new', 'in_progress') then
    perform set_config('fortuna.status_comment', 'Proposition ajoutée', true);
    update public.brokerage_requests set status = 'proposal_sent' where id = r.id;
  end if;
  return created;
end;
$$;

revoke all on function public.add_brokerage_proposal(uuid, text, bigint, char, uuid) from public;
grant execute on function public.add_brokerage_proposal(uuid, text, bigint, char, uuid) to authenticated;

-- Réponse du client à une proposition. Acceptée : les autres propositions en cours sont
-- écartées et la demande passe « Acceptée ».
create function public.answer_brokerage_proposal(proposal uuid, accepted boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.brokerage_proposals;
  r public.brokerage_requests;
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Modification de proposition non autorisée' using errcode = '42501';
  end if;
  select * into p from public.brokerage_proposals where id = proposal for update;
  if not found then
    raise exception 'Proposition introuvable' using errcode = '22023';
  end if;
  if p.status <> 'proposed' then
    raise exception 'Proposition déjà traitée' using errcode = '23514';
  end if;
  select * into r from public.brokerage_requests where id = p.request_id for update;

  if accepted then
    if r.status not in ('proposal_sent', 'negotiating') then
      raise exception 'La demande doit être en proposition ou en négociation' using errcode = '23514';
    end if;
    update public.brokerage_proposals set status = 'accepted' where id = p.id;
    update public.brokerage_proposals set status = 'rejected'
     where request_id = r.id and status = 'proposed';
    perform set_config('fortuna.status_comment', 'Proposition acceptée par le client', true);
    update public.brokerage_requests set status = 'accepted' where id = r.id;
  else
    update public.brokerage_proposals set status = 'rejected' where id = p.id;
  end if;
end;
$$;

revoke all on function public.answer_brokerage_proposal(uuid, boolean) from public;
grant execute on function public.answer_brokerage_proposal(uuid, boolean) to authenticated;

-- FA-095 (section 4.6) : demande acceptée → dossier d'importation (achat à l'étranger). Le
-- lien d'origine est conservé ; le prix de la proposition acceptée devient le prix proposé.
create function public.convert_brokerage_to_import(target uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.brokerage_requests;
  p public.brokerage_proposals;
  created uuid;
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Transformation non autorisée' using errcode = '42501';
  end if;
  select * into r from public.brokerage_requests where id = target for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
  if r.status <> 'accepted' then
    raise exception 'Seule une demande acceptée peut être transformée' using errcode = '23514';
  end if;

  perform set_config('fortuna.status_comment', 'Dossier ouvert depuis la demande de courtage ' || r.reference, true);
  insert into public.imports (customer_id, status, requested_brand, requested_model,
                              requested_year_min, requested_year_max, requested_budget_minor,
                              requested_budget_currency, purchase_country, assigned_to)
  values (r.customer_id, 'customer_validation', r.brand, r.model, r.year_min, r.year_max,
          r.budget_minor, r.budget_currency, r.desired_origin_country, null)
  returning id into created;

  select * into p from public.brokerage_proposals
   where request_id = r.id and status = 'accepted' order by created_at desc limit 1;
  if p.price_minor is not null then
    update public.import_financials
       set reference_currency = p.currency_code, proposed_price_minor = p.price_minor,
           proposed_currency_code = p.currency_code
     where import_id = created;
  end if;

  perform set_config('fortuna.status_comment', 'Transformée en dossier d''importation', true);
  update public.brokerage_requests
     set status = 'converted', converted_import_id = created
   where id = r.id;
  return created;
end;
$$;

revoke all on function public.convert_brokerage_to_import(uuid) from public;
grant execute on function public.convert_brokerage_to_import(uuid) to authenticated;

-- FA-095 : demande acceptée → réservation d'un véhicule disponible localement (stock propre ou
-- de tiers, fiche publiée). La vente suivra la réservation (Sprint 9).
create function public.convert_brokerage_to_reservation(target uuid, target_vehicle uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.brokerage_requests;
  created public.reservations;
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Transformation non autorisée' using errcode = '42501';
  end if;
  select * into r from public.brokerage_requests where id = target for update;
  if not found then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
  if r.status <> 'accepted' then
    raise exception 'Seule une demande acceptée peut être transformée' using errcode = '23514';
  end if;

  created := private.insert_reservation(r.customer_id, target_vehicle,
                                        'Issue de la demande de courtage ' || r.reference);
  perform set_config('fortuna.status_comment', 'Transformée en réservation ' || created.reference, true);
  update public.brokerage_requests
     set status = 'converted', converted_reservation_id = created.id
   where id = r.id;
  return created.id;
end;
$$;

revoke all on function public.convert_brokerage_to_reservation(uuid, uuid) from public;
grant execute on function public.convert_brokerage_to_reservation(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Importation : fournisseurs (FA-098) et pays d'origine (FA-099)
-- ---------------------------------------------------------------------

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  country_code public.country_code,
  contact_name text check (length(contact_name) <= 120),
  phone_e164 public.phone_e164,
  email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes text check (length(notes) <= 2000),
  -- Archivé plutôt que supprimé : les dossiers passés gardent leur fournisseur.
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id)
);
create index suppliers_name_idx on public.suppliers (lower(name));
alter table public.suppliers enable row level security;

-- Données d'achat : personnel ayant accès aux coûts ou aux dossiers en écriture.
create policy "fournisseurs : lecture" on public.suppliers
  for select to authenticated using (private.has_role('super_admin', 'manager', 'accountant'));
create policy "fournisseurs : création" on public.suppliers
  for insert to authenticated with check (private.has_role('super_admin', 'manager', 'accountant'));
create policy "fournisseurs : modification" on public.suppliers
  for update to authenticated
  using (private.has_role('super_admin', 'manager', 'accountant'))
  with check (private.has_role('super_admin', 'manager', 'accountant'));
grant select, insert, update on public.suppliers to authenticated;
grant all on public.suppliers to service_role;

create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row execute function private.set_updated_at();
create trigger suppliers_log_activity
  after insert or update or delete on public.suppliers
  for each row execute function private.log_activity();

create type public.world_region as enum ('africa', 'europe', 'asia', 'america', 'middle_east');

-- Pays proposés pour l'achat et le courtage, regroupés par zone (section 4.7). Liste de
-- départ : celle des formulaires véhicules (src/features/vehicles/countries.ts).
create table public.origin_countries (
  code public.country_code primary key,
  region public.world_region not null,
  is_active boolean not null default true,
  position smallint not null default 0
);
alter table public.origin_countries enable row level security;

insert into public.origin_countries (code, region, position) values
  ('FR', 'europe', 10), ('BE', 'europe', 11), ('DE', 'europe', 12), ('ES', 'europe', 13),
  ('IT', 'europe', 14), ('NL', 'europe', 15), ('PT', 'europe', 16), ('GB', 'europe', 17),
  ('CH', 'europe', 18),
  ('US', 'america', 20), ('CA', 'america', 21),
  ('AE', 'middle_east', 30), ('SA', 'middle_east', 31), ('QA', 'middle_east', 32),
  ('JP', 'asia', 40), ('KR', 'asia', 41), ('CN', 'asia', 42),
  ('SN', 'africa', 50), ('MA', 'africa', 51), ('CI', 'africa', 52), ('GM', 'africa', 53),
  ('ML', 'africa', 54), ('MR', 'africa', 55), ('GN', 'africa', 56);

create policy "pays d'origine : lecture publique" on public.origin_countries
  for select to anon, authenticated using (true);
create policy "pays d'origine : gestion" on public.origin_countries
  for all to authenticated
  using (private.has_role('super_admin', 'manager'))
  with check (private.has_role('super_admin', 'manager'));
grant select on public.origin_countries to anon, authenticated;
grant insert, update on public.origin_countries to authenticated;
grant all on public.origin_countries to service_role;

create trigger origin_countries_log_activity
  after insert or update or delete on public.origin_countries
  for each row execute function private.log_activity();

-- ---------------------------------------------------------------------
-- Importation : coûts dans la devise de référence, au taux figé (FA-101, FA-102, FA-189)
-- ---------------------------------------------------------------------

-- Devise de référence du dossier (XOF ou EUR) : coûts convertis et prix proposé y sont
-- exprimés. Le fournisseur remplace le nom libre.
alter table public.import_financials
  drop column supplier_name,
  add column supplier_id uuid references public.suppliers (id),
  add column reference_currency char(3) not null default 'XOF' references public.currencies (code)
    check (reference_currency in ('XOF', 'EUR')),
  add column purchase_converted_minor bigint check (purchase_converted_minor > 0);

-- Conversion d'un montant (unités mineures) avec un taux enregistré, dans un sens ou l'autre
-- de la paire ; arrondi à l'unité mineure de la devise cible.
create function private.convert_minor(amount bigint, from_code char(3), to_code char(3), rate_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.exchange_rates;
  factor numeric;
  from_dec integer;
  to_dec integer;
  result bigint;
begin
  select * into r from public.exchange_rates where id = rate_id;
  if not found then
    raise exception 'Taux de change introuvable' using errcode = '22023';
  end if;
  if r.base_currency = from_code and r.quote_currency = to_code then
    factor := r.rate;
  elsif r.base_currency = to_code and r.quote_currency = from_code then
    factor := 1 / r.rate;
  else
    raise exception 'Le taux choisi ne convertit pas % en %', from_code, to_code
      using errcode = '22023';
  end if;
  select decimals into from_dec from public.currencies where code = from_code;
  select decimals into to_dec from public.currencies where code = to_code;
  result := round(amount::numeric * factor * power(10::numeric, to_dec - from_dec));
  if result <= 0 then
    raise exception 'Montant converti nul' using errcode = '22023';
  end if;
  return result;
end;
$$;

-- Montants d'achat : conversion figée, prix proposé dans la devise de référence, devise de
-- référence verrouillée dès qu'une dépense a été convertie.
create function private.prepare_import_financials()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reference_currency is distinct from old.reference_currency
     and exists (select 1 from public.import_expenses e
                 where e.import_id = new.import_id
                   and coalesce(e.converted_currency_code, e.currency_code) <> new.reference_currency) then
    raise exception 'Devise de référence verrouillée : des dépenses sont déjà enregistrées dans l''autre devise'
      using errcode = '23514';
  end if;
  if new.proposed_price_minor is not null then
    new.proposed_currency_code := new.reference_currency;
  end if;

  if new.purchase_price_minor is null then
    new.purchase_exchange_rate_id := null;
    new.purchase_converted_minor := null;
  elsif new.purchase_currency_code = new.reference_currency then
    new.purchase_exchange_rate_id := null;
    new.purchase_converted_minor := null;
  elsif new.purchase_exchange_rate_id is not null then
    new.purchase_converted_minor := private.convert_minor(
      new.purchase_price_minor, new.purchase_currency_code, new.reference_currency,
      new.purchase_exchange_rate_id);
  else
    new.purchase_converted_minor := null;
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger import_financials_prepare
  before update on public.import_financials
  for each row execute function private.prepare_import_financials();

-- Dépense : convertie dans la devise de référence quand un taux est fourni ; aucune
-- dépense ajoutée ou modifiée sur un dossier clôturé.
create function private.prepare_import_expense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ref char(3);
  st public.import_status;
begin
  select f.reference_currency, i.status into ref, st
    from public.import_financials f join public.imports i on i.id = f.import_id
   where f.import_id = new.import_id;
  if st = 'closed' then
    raise exception 'Dossier clôturé : dépenses figées' using errcode = '23514';
  end if;
  if new.currency_code = ref then
    new.exchange_rate_id := null;
    new.converted_amount_minor := null;
    new.converted_currency_code := null;
  elsif new.exchange_rate_id is not null then
    new.converted_amount_minor := private.convert_minor(new.amount_minor, new.currency_code, ref,
                                                        new.exchange_rate_id);
    new.converted_currency_code := ref;
  else
    new.converted_amount_minor := null;
    new.converted_currency_code := null;
  end if;
  return new;
end;
$$;

create trigger import_expenses_prepare
  before insert or update on public.import_expenses
  for each row execute function private.prepare_import_expense();

-- ---------------------------------------------------------------------
-- Importation : étapes (FA-100, FA-105, FA-106)
-- ---------------------------------------------------------------------

-- Règles ajoutées aux transitions : fiche véhicule associée après l'achat (section 4.7),
-- remise réservée aux dossiers avec client, clôture après la mise à disposition.
create or replace function private.guard_import_status()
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
    if new.status not in ('cancelled', 'closed') and new.status > 'vehicle_purchase'
       and new.vehicle_id is null then
      raise exception 'Associez la fiche du véhicule acheté avant cette étape' using errcode = '23514';
    end if;
    if new.status = 'handed_over' and new.customer_id is null then
      raise exception 'Remise au client impossible : dossier sans client (stock propre)'
        using errcode = '23514';
    end if;
    if new.status = 'closed' and old.status not in ('available_at_showroom', 'handed_over') then
      raise exception 'Clôture possible après la mise à disposition ou la remise du véhicule'
        using errcode = '23514';
    end if;
    if new.status in ('closed', 'cancelled') then
      new.closed_at := now();
    end if;
  end if;
  return new;
end;
$$;

-- Changement d'étape avec commentaire (visible du client dans son suivi).
create function public.change_import_status(
  target uuid,
  new_status public.import_status,
  status_comment text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  reason text := nullif(btrim(coalesce(status_comment, '')), '');
begin
  if not private.has_role('super_admin', 'manager') then
    raise exception 'Modification de dossier non autorisée' using errcode = '42501';
  end if;
  if new_status = 'request_received' then
    raise exception 'Ce statut ne se choisit pas manuellement' using errcode = '22023';
  end if;
  if new_status = 'cancelled' and reason is null then
    raise exception 'Indiquez le motif' using errcode = '22023';
  end if;
  if reason is not null and length(reason) > 500 then
    raise exception 'Commentaire trop long' using errcode = '22023';
  end if;
  perform set_config('fortuna.status_comment', coalesce(reason, ''), true);
  update public.imports set status = new_status where id = target;
  if not found then
    raise exception 'Dossier introuvable' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.change_import_status(uuid, public.import_status, text) from public;
grant execute on function public.change_import_status(uuid, public.import_status, text) to authenticated;

-- ---------------------------------------------------------------------
-- Importation : documents (FA-104) – compartiment privé « <dossier>/<fichier> »
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('import-documents', 'import-documents', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- La RLS de import_documents s'applique dans la sous-requête : un client n'ouvre que les
-- documents marqués visibles de ses propres dossiers.
create policy "documents importation : lecture" on storage.objects
  for select to authenticated
  using (bucket_id = 'import-documents'
         and exists (select 1 from public.import_documents d where d.storage_path = name));
create policy "documents importation : ajout" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'import-documents' and private.has_role('super_admin', 'manager'));
create policy "documents importation : retrait d'un orphelin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'import-documents'
         and owner = (select auth.uid())
         and not exists (select 1 from public.import_documents d where d.storage_path = name));

-- ---------------------------------------------------------------------
-- Notifications (FA-139, FA-140, FA-142)
-- ---------------------------------------------------------------------

create function private.notify_brokerage()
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
           'request_id', new.id,
           'reference', new.reference,
           'status', new.status,
           'customer_name', c.first_name || ' ' || c.last_name,
           'customer_phone', c.phone_e164,
           'search', nullif(concat_ws(' ', new.brand, new.model), '')),
         c.email
    into ctx, customer_email
    from public.customers c
   where c.id = new.customer_id;

  if tg_op = 'INSERT' then
    perform private.enqueue_email('brokerage_received', null, ctx);
    if customer_email is not null then
      perform private.enqueue_email('brokerage_received', customer_email, ctx);
    end if;
  elsif new.status in ('proposal_sent', 'accepted', 'refused') and customer_email is not null then
    perform private.enqueue_email('brokerage_' || new.status, customer_email, ctx);
  end if;
  return new;
end;
$$;

create trigger brokerage_requests_notify_insert
  after insert on public.brokerage_requests
  for each row execute function private.notify_brokerage();
create trigger brokerage_requests_notify_status
  after update of status on public.brokerage_requests
  for each row when (new.status is distinct from old.status)
  execute function private.notify_brokerage();

-- Étapes d'importation : chaque changement est signalé au client (sans coût interne).
create function private.notify_import()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ctx jsonb;
  customer_email text;
begin
  if new.customer_id is null then
    return new;
  end if;
  select jsonb_build_object(
           'import_id', new.id,
           'reference', new.reference,
           'status', new.status,
           'customer_name', c.first_name || ' ' || c.last_name,
           'search', nullif(concat_ws(' ', new.requested_brand, new.requested_model), ''),
           'comment', nullif(current_setting('fortuna.status_comment', true), '')),
         c.email
    into ctx, customer_email
    from public.customers c
   where c.id = new.customer_id;
  if customer_email is not null then
    perform private.enqueue_email('import_status', customer_email, ctx);
  end if;
  return new;
end;
$$;

create trigger imports_notify_insert
  after insert on public.imports
  for each row execute function private.notify_import();
create trigger imports_notify_status
  after update of status on public.imports
  for each row when (new.status is distinct from old.status)
  execute function private.notify_import();
