-- =====================================================================
-- Migration : type de demande de courtage (recherche ou importation)
-- Tickets  : FA-246 (formulaire de demande d'importation sur /importation)
-- Objet    : une demande de courtage est soit une recherche de véhicule (« search »), soit
--            une demande d'importation (« import »). Même circuit de traitement, mêmes
--            statuts et même transformation en dossier d'importation ; le type sert au tri
--            dans l'administration et au libellé des e-mails.
-- Tables   : public.brokerage_requests (colonne kind, défaut « search » pour l'existant).
-- Fonctions: private.insert_brokerage (lit criteria->>'kind'), private.notify_brokerage
--            (transmet le type aux e-mails). Signatures et droits inchangés.
-- RLS      : aucune politique ajoutée (lecture déjà couverte par « courtage : lecture »).
-- =====================================================================

create type public.brokerage_kind as enum ('search', 'import');

alter table public.brokerage_requests
  add column kind public.brokerage_kind not null default 'search';

comment on column public.brokerage_requests.kind is
  'Type de demande : search (recherche de véhicule) ou import (importation sur demande).';

create index brokerage_requests_kind_idx
  on public.brokerage_requests (kind, created_at desc);

create or replace function private.insert_brokerage(customer uuid, criteria jsonb)
returns public.brokerage_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := coalesce(criteria, '{}'::jsonb);
  v_kind text := coalesce(nullif(btrim(coalesce(c ->> 'kind', '')), ''), 'search');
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
  if not v_kind = any (enum_range(null::public.brokerage_kind)::text[]) then
    raise exception 'Type de demande invalide' using errcode = '22023';
  end if;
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

  insert into public.brokerage_requests (customer_id, kind, brand, model, year_min, year_max,
                                         budget_minor, budget_currency, condition, fuel,
                                         transmission, desired_origin_country, comments)
  values (customer, v_kind::public.brokerage_kind, v_brand, v_model, v_year_min::smallint,
          v_year_max::smallint, v_budget::bigint, v_currency,
          v_condition::public.vehicle_condition, v_fuel::public.fuel_type,
          v_transmission::public.transmission_type, v_origin, v_comments)
  returning * into created;
  return created;
end;
$$;

create or replace function private.notify_brokerage()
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
           'kind', new.kind,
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
