-- =====================================================================
-- Migration : ventes, finances et documents commerciaux (Sprint 9)
-- Tickets  : FA-115 à FA-124 (ventes, paiements, remboursements, marges, multidevise),
--            FA-206 (factures numérotées), FA-207 (mention fiscale paramétrable),
--            FA-181 (dépenses), FA-208 (mentions légales des documents).
-- Objet    : - ventes créées, modifiées, finalisées et annulées par des fonctions
--              transactionnelles : la finalisation passe le véhicule à « Vendu » et clôt la
--              réservation d'origine ; le reste à payer tient compte de l'acompte ;
--            - paiements dans une autre devise convertis au taux figé par la base ;
--            - dépenses générales (justificatif privé, conversion figée, annulation tracée,
--              jamais de suppression), rattachables à un véhicule pour le coût de revient ;
--            - documents commerciaux (confirmation, reçu, facture) : numérotation continue
--              par type et par année (compteur verrouillé, sans trou), contenu figé à
--              l'émission, mentions légales et mention fiscale obligatoires ;
--            - paramètres de facturation dans business_settings.
-- Tables   : private.document_counters (nouvelle) ; vue public.sales_overview
--            (security_invoker : la RLS des tables s'applique).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Paramètres de facturation (FA-207, FA-208) – ⚠ à valider avec un comptable
-- ---------------------------------------------------------------------

-- Mention fiscale imprimée sur les factures (régime de TVA et taxes). Tant qu'elle est vide,
-- aucune facture n'est émise : rien n'est inventé.
alter table public.business_settings
  add column invoice_tax_mention text check (length(invoice_tax_mention) <= 1000),
  -- Finalisation d'une vente seulement une fois le prix intégralement encaissé.
  add column sale_requires_full_payment boolean not null default true;

-- ---------------------------------------------------------------------
-- Paiements : montant net encaissé dans la devise de l'opération (FA-124)
-- ---------------------------------------------------------------------

-- Paiement confirmé, net de ses remboursements, dans la devise de l'opération : le montant
-- converti au taux figé quand le paiement est dans une autre devise ; les remboursements
-- (dans la devise du paiement) sont convertis au même taux.
create function private.payment_net_minor(p public.payments)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when p.status <> 'confirmed' then 0::bigint else
    coalesce(p.converted_amount_minor, p.amount_minor)
    - coalesce((
        select round(sum(f.amount_minor)::numeric
                     * coalesce(p.converted_amount_minor, p.amount_minor) / p.amount_minor)
        from public.refunds f where f.payment_id = p.id), 0)::bigint
  end;
$$;

create or replace function private.reservation_paid_minor(target uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(private.payment_net_minor(p)), 0)::bigint
  from public.payments p where p.reservation_id = target;
$$;

-- Encaissé sur une vente : ses paiements et l'acompte de la réservation d'origine (même devise).
create function private.sale_paid_minor(target uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(private.payment_net_minor(p)) from public.payments p
                    where p.sale_id = s.id), 0)::bigint
       + case when s.reservation_id is null then 0
              else private.reservation_paid_minor(s.reservation_id) end
  from public.sales s where s.id = target;
$$;

-- Conversion calculée par la base à partir du taux choisi (jamais fournie par le client) ;
-- aucun paiement sur une vente annulée.
create function private.prepare_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_currency char(3);
  sale_state public.sale_status;
begin
  if new.reservation_id is not null then
    select currency_code into target_currency from public.reservations where id = new.reservation_id;
  elsif new.sale_id is not null then
    select currency_code, status into target_currency, sale_state
      from public.sales where id = new.sale_id;
    if sale_state = 'cancelled' then
      raise exception 'Vente annulée : aucun paiement possible' using errcode = '23514';
    end if;
  end if;
  if new.exchange_rate_id is not null and target_currency is not null
     and new.currency_code <> target_currency then
    new.converted_amount_minor := private.convert_minor(
      new.amount_minor, new.currency_code, target_currency, new.exchange_rate_id);
  else
    new.converted_amount_minor := null;
  end if;
  return new;
end;
$$;

-- « payments_convert » s'exécute avant « payments_guard » (ordre alphabétique).
create trigger payments_convert
  before insert on public.payments
  for each row execute function private.prepare_payment();

-- ---------------------------------------------------------------------
-- Ventes (section 8, FA-115 à FA-120, FA-123)
-- ---------------------------------------------------------------------

alter table public.sales
  add column finalized_by uuid references public.profiles (id),
  add column notes text check (length(notes) <= 1000),
  -- Véhicule tel qu'il a été vendu : lisible par le client sans ouvrir la table vehicles.
  add column vehicle_label text,
  add column vehicle_reference text;

create trigger sales_snapshot_vehicle
  before insert on public.sales
  for each row execute function private.snapshot_reservation_vehicle();

-- Une seule vente ouverte (brouillon) par véhicule.
create unique index sales_one_draft_per_vehicle_idx on public.sales (vehicle_id) where status = 'draft';

create or replace function private.guard_sale()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  r record;
  origin_customer uuid;
begin
  if new.reservation_id is not null then
    select customer_id, vehicle_id, currency_code into r
      from public.reservations where id = new.reservation_id;
    if r.customer_id <> new.customer_id or r.vehicle_id <> new.vehicle_id then
      raise exception 'La réservation ne correspond pas au client et au véhicule de la vente'
        using errcode = '23514';
    end if;
    if r.currency_code <> new.currency_code then
      raise exception 'La vente se fait dans la devise de la réservation (%)', r.currency_code
        using errcode = '23514';
    end if;
  end if;
  if new.import_id is not null then
    select customer_id into origin_customer from public.imports where id = new.import_id;
    if origin_customer is not null and origin_customer <> new.customer_id then
      raise exception 'Le dossier d''importation concerne un autre client' using errcode = '23514';
    end if;
  end if;
  if new.brokerage_request_id is not null then
    select customer_id into origin_customer
      from public.brokerage_requests where id = new.brokerage_request_id;
    if origin_customer is not null and origin_customer <> new.customer_id then
      raise exception 'La demande de courtage concerne un autre client' using errcode = '23514';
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
           or new.vehicle_id is distinct from old.vehicle_id
           or new.reservation_id is distinct from old.reservation_id
           or new.sale_date is distinct from old.sale_date) then
        raise exception 'Vente finalisée : montant, devise, date, client et véhicule figés'
          using errcode = '42501';
      end if;
      if new.status <> 'finalized' then
        raise exception 'Une vente finalisée ne s''annule pas et ne revient pas en brouillon'
          using errcode = '23514';
      end if;
    end if;
    if new.status is distinct from old.status then
      if new.status = 'finalized' then
        new.finalized_at := now();
        new.finalized_by := auth.uid();
      elsif new.status = 'cancelled' then
        new.cancelled_at := coalesce(new.cancelled_at, now());
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Écritures par les fonctions ci-dessous uniquement (contrôles du véhicule et des origines).
drop policy "ventes : création" on public.sales;
drop policy "ventes : modification" on public.sales;
revoke insert, update, delete on public.sales from authenticated;

-- Véhicule vendable : non vendu ; s'il est réservé, la vente reprend la réservation confirmée.
create function private.check_sale_vehicle(target_vehicle uuid, target_reservation uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.vehicles;
  res_status public.reservation_status;
begin
  select * into v from public.vehicles where id = target_vehicle;
  if not found then
    raise exception 'Véhicule introuvable' using errcode = '22023';
  end if;
  if v.publication_status = 'archived' or v.commercial_status = 'sold' then
    raise exception 'Véhicule % déjà vendu ou archivé', v.reference using errcode = '23514';
  end if;
  if target_reservation is not null then
    select status into res_status from public.reservations where id = target_reservation;
    if res_status is distinct from 'confirmed' then
      raise exception 'Seule une réservation confirmée peut être reprise dans une vente'
        using errcode = '23514';
    end if;
  elsif v.commercial_status = 'reserved' then
    raise exception 'Véhicule % réservé : rattachez la vente à sa réservation confirmée', v.reference
      using errcode = '23514';
  end if;
end;
$$;

create function private.check_sale_responsible(responsible uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if responsible is not null and not exists (
    select 1 from public.profiles p
    where p.id = responsible and p.is_active and p.role in ('super_admin', 'sales', 'accountant', 'manager')) then
    raise exception 'Responsable invalide' using errcode = '22023';
  end if;
end;
$$;

-- FA-115, FA-116, FA-117 : vente liée au client et au véhicule, origines facultatives.
create function public.create_sale(
  target_customer uuid,
  target_vehicle uuid,
  price_minor bigint,
  currency char(3),
  sale_day date default null,
  target_reservation uuid default null,
  target_import uuid default null,
  target_brokerage uuid default null,
  responsible uuid default null,
  sale_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not private.has_role('super_admin', 'accountant', 'sales') then
    raise exception 'Création de vente non autorisée' using errcode = '42501';
  end if;
  if price_minor is null or price_minor <= 0 then
    raise exception 'Prix de vente invalide' using errcode = '22023';
  end if;
  if sale_day is not null and sale_day > (now() at time zone 'Africa/Dakar')::date then
    raise exception 'La date de vente ne peut pas être dans le futur' using errcode = '22023';
  end if;
  perform private.check_sale_vehicle(target_vehicle, target_reservation);
  perform private.check_sale_responsible(responsible);

  insert into public.sales (customer_id, vehicle_id, reservation_id, import_id, brokerage_request_id,
                            sale_price_minor, currency_code, sale_date, responsible_id, notes)
  values (target_customer, target_vehicle, target_reservation, target_import, target_brokerage,
          price_minor, currency,
          coalesce(sale_day, (now() at time zone 'Africa/Dakar')::date),
          coalesce(responsible, auth.uid()),
          left(nullif(btrim(coalesce(sale_notes, '')), ''), 1000))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.create_sale(uuid, uuid, bigint, char, date, uuid, uuid, uuid, uuid, text)
  from public;
grant execute on function public.create_sale(uuid, uuid, bigint, char, date, uuid, uuid, uuid, uuid, text)
  to authenticated;

-- Correction d'une vente en brouillon (Comptable, Super administrateur).
create function public.update_sale(
  target uuid,
  price_minor bigint,
  currency char(3),
  sale_day date,
  responsible uuid default null,
  sale_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('super_admin', 'accountant') then
    raise exception 'Modification de vente non autorisée' using errcode = '42501';
  end if;
  if price_minor is null or price_minor <= 0 then
    raise exception 'Prix de vente invalide' using errcode = '22023';
  end if;
  if sale_day is null or sale_day > (now() at time zone 'Africa/Dakar')::date then
    raise exception 'La date de vente ne peut pas être dans le futur' using errcode = '22023';
  end if;
  perform private.check_sale_responsible(responsible);
  if exists (select 1 from public.payments p where p.sale_id = target and p.status <> 'rejected')
     and exists (select 1 from public.sales s where s.id = target and s.currency_code <> currency) then
    raise exception 'Devise verrouillée : des paiements sont déjà enregistrés sur cette vente'
      using errcode = '23514';
  end if;
  update public.sales
     set sale_price_minor = price_minor,
         currency_code = currency,
         sale_date = sale_day,
         responsible_id = coalesce(responsible, responsible_id),
         notes = left(nullif(btrim(coalesce(sale_notes, '')), ''), 1000)
   where id = target and status = 'draft';
  if not found then
    raise exception 'Vente introuvable ou déjà finalisée' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.update_sale(uuid, bigint, char, date, uuid, text) from public;
grant execute on function public.update_sale(uuid, bigint, char, date, uuid, text) to authenticated;

-- Finalisation : véhicule « Vendu », réservation d'origine « Terminée », historique conservé
-- (journal d'activité et historique du véhicule).
create function public.finalize_sale(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.sales;
  v public.vehicles;
  full_payment boolean;
begin
  if not private.has_role('super_admin', 'accountant') then
    raise exception 'Seuls le Comptable et le Super administrateur finalisent une vente'
      using errcode = '42501';
  end if;
  select * into s from public.sales where id = target for update;
  if not found then
    raise exception 'Vente introuvable' using errcode = '22023';
  end if;
  if s.status <> 'draft' then
    raise exception 'Vente déjà finalisée ou annulée' using errcode = '23514';
  end if;
  select sale_requires_full_payment into full_payment from public.business_settings;
  if coalesce(full_payment, true) and private.sale_paid_minor(s.id) < s.sale_price_minor then
    raise exception 'Prix non intégralement encaissé : confirmez les paiements avant de finaliser'
      using errcode = '23514';
  end if;

  select * into v from public.vehicles where id = s.vehicle_id for update;
  if s.reservation_id is not null then
    if not exists (select 1 from public.reservations r
                   where r.id = s.reservation_id and r.status = 'confirmed') then
      raise exception 'La réservation d''origine n''est plus confirmée' using errcode = '23514';
    end if;
    if v.commercial_status <> 'reserved' then
      raise exception 'Le véhicule n''est pas réservé pour cette vente' using errcode = '23514';
    end if;
    perform set_config('fortuna.status_comment', 'Vente ' || s.reference || ' finalisée', true);
    update public.reservations set status = 'completed' where id = s.reservation_id;
  else
    if v.commercial_status <> 'available' then
      raise exception 'Véhicule % non disponible à la vente (statut : %)', v.reference, v.commercial_status
        using errcode = '23514';
    end if;
    -- Disponible → réservé → vendu : transitions autorisées par le garde-fou du véhicule.
    update public.vehicles set commercial_status = 'reserved' where id = v.id;
  end if;
  update public.vehicles set commercial_status = 'sold' where id = v.id;
  update public.sales set status = 'finalized' where id = s.id;
end;
$$;

revoke all on function public.finalize_sale(uuid) from public;
grant execute on function public.finalize_sale(uuid) to authenticated;

-- Annulation motivée d'une vente en brouillon (jamais de suppression).
create function public.cancel_sale(target uuid, reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason text := nullif(btrim(coalesce(reason, '')), '');
begin
  if not private.has_role('super_admin', 'accountant') then
    raise exception 'Annulation de vente non autorisée' using errcode = '42501';
  end if;
  if clean_reason is null then
    raise exception 'Indiquez le motif' using errcode = '22023';
  end if;
  if length(clean_reason) > 500 then
    raise exception 'Motif trop long' using errcode = '22023';
  end if;
  if exists (select 1 from public.payments p where p.sale_id = target and p.status = 'pending') then
    raise exception 'Des paiements sont en attente : confirmez-les ou rejetez-les d''abord'
      using errcode = '23514';
  end if;
  update public.sales
     set status = 'cancelled', cancel_reason = clean_reason
   where id = target and status = 'draft';
  if not found then
    raise exception 'Vente introuvable ou déjà finalisée' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.cancel_sale(uuid, text) from public;
grant execute on function public.cancel_sale(uuid, text) to authenticated;

-- FA-118, FA-119, FA-120 : vue de suivi (acompte, encaissé, reste à payer). security_invoker :
-- chaque utilisateur ne voit que les ventes que la RLS lui ouvre (le client, ses achats).
create view public.sales_overview
with (security_invoker = true)
as
select
  s.id, s.reference, s.status, s.sale_date, s.sale_price_minor, s.currency_code,
  s.customer_id, s.vehicle_id, s.reservation_id, s.import_id, s.brokerage_request_id,
  s.responsible_id, s.finalized_at, s.cancelled_at, s.cancel_reason, s.notes, s.created_at,
  c.reference as customer_reference,
  btrim(c.first_name || ' ' || c.last_name) as customer_name,
  s.vehicle_reference,
  s.vehicle_label,
  case when s.reservation_id is null then 0
       else private.reservation_paid_minor(s.reservation_id) end as deposit_paid_minor,
  private.sale_paid_minor(s.id) as paid_minor
from public.sales s
join public.customers c on c.id = s.customer_id;

grant select on public.sales_overview to authenticated;
grant all on public.sales_overview to service_role;

-- ---------------------------------------------------------------------
-- Dépenses générales (FA-181, FA-129) : conversion figée, justificatif, annulation tracée
-- ---------------------------------------------------------------------

alter table public.expenses
  add column vehicle_id uuid references public.vehicles (id) on delete restrict,
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.profiles (id),
  add column cancel_reason text,
  add constraint expenses_converted_currency_check
    check (converted_currency_code is null or converted_currency_code in ('XOF', 'EUR')),
  add constraint expenses_cancel_check
    check ((cancelled_at is null) = (cancel_reason is null));
create index expenses_vehicle_idx on public.expenses (vehicle_id) where vehicle_id is not null;

-- Archivage, jamais de suppression ; corrections par annulation motivée uniquement.
drop policy "dépenses : suppression super admin" on public.expenses;
drop policy "dépenses : correction" on public.expenses;
revoke update, delete on public.expenses from authenticated;

create trigger expenses_no_delete
  before delete on public.expenses
  for each row execute function private.forbid_change();

-- Montant converti calculé par la base (devise cible XOF ou EUR, taux figé).
create function private.prepare_expense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.cancelled_at is not null then
      raise exception 'Dépense annulée : modification interdite' using errcode = '42501';
    end if;
    if (new.category, new.amount_minor, new.currency_code, new.exchange_rate_id, new.incurred_on,
        new.description, new.proof_path, new.vehicle_id)
       is distinct from
       (old.category, old.amount_minor, old.currency_code, old.exchange_rate_id, old.incurred_on,
        old.description, old.proof_path, old.vehicle_id) then
      raise exception 'Une dépense enregistrée ne se modifie pas : annulez-la et saisissez-la à nouveau'
        using errcode = '42501';
    end if;
    return new;
  end if;
  if new.incurred_on > (now() at time zone 'Africa/Dakar')::date then
    raise exception 'La date de la dépense ne peut pas être dans le futur' using errcode = '22023';
  end if;
  if new.exchange_rate_id is null or new.converted_currency_code is null
     or new.converted_currency_code = new.currency_code then
    new.exchange_rate_id := null;
    new.converted_amount_minor := null;
    new.converted_currency_code := null;
  else
    new.converted_amount_minor := private.convert_minor(
      new.amount_minor, new.currency_code, new.converted_currency_code, new.exchange_rate_id);
  end if;
  new.cancelled_at := null;
  new.cancelled_by := null;
  new.cancel_reason := null;
  return new;
end;
$$;

create trigger expenses_prepare
  before insert or update on public.expenses
  for each row execute function private.prepare_expense();

create function public.cancel_expense(target uuid, reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason text := nullif(btrim(coalesce(reason, '')), '');
begin
  if not private.has_role('super_admin', 'accountant') then
    raise exception 'Annulation de dépense non autorisée' using errcode = '42501';
  end if;
  if clean_reason is null then
    raise exception 'Indiquez le motif' using errcode = '22023';
  end if;
  if length(clean_reason) > 500 then
    raise exception 'Motif trop long' using errcode = '22023';
  end if;
  update public.expenses
     set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = clean_reason
   where id = target and cancelled_at is null;
  if not found then
    raise exception 'Dépense introuvable ou déjà annulée' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.cancel_expense(uuid, text) from public;
grant execute on function public.cancel_expense(uuid, text) to authenticated;

-- Justificatifs : compartiment privé, chemin « <id de la dépense>/<fichier> ».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-proofs', 'expense-proofs', false, 4194304,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "justificatifs dépenses : lecture" on storage.objects
  for select to authenticated
  using (bucket_id = 'expense-proofs'
         and exists (select 1 from public.expenses e where e.proof_path = name));
create policy "justificatifs dépenses : ajout" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'expense-proofs' and private.has_role('super_admin', 'accountant'));
create policy "justificatifs dépenses : retrait d'un orphelin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'expense-proofs'
         and owner = (select auth.uid())
         and not exists (select 1 from public.expenses e where e.proof_path = name));

-- ---------------------------------------------------------------------
-- Documents commerciaux (section 4.11, FA-122, FA-206)
-- ---------------------------------------------------------------------

-- Contenu figé à l'émission : un document émis ne change plus, même si la fiche client, le
-- véhicule ou les paramètres évoluent. Les tables étaient vides : colonnes obligatoires.
alter table public.commercial_documents
  add column currency_code char(3) not null references public.currencies (code),
  add column total_minor bigint not null check (total_minor > 0),
  add column snapshot jsonb not null;

-- Un seul document de chaque type par opération.
create unique index commercial_documents_reservation_idx
  on public.commercial_documents (reservation_id) where reservation_id is not null;
create unique index commercial_documents_payment_idx
  on public.commercial_documents (payment_id) where payment_id is not null;
create unique index commercial_documents_sale_idx
  on public.commercial_documents (sale_id) where sale_id is not null;
create index commercial_documents_issued_idx on public.commercial_documents (issued_at desc);

create trigger commercial_documents_immutable
  before update on public.commercial_documents
  for each row execute function private.forbid_change();

-- Émission par la fonction ci-dessous uniquement.
drop policy "documents commerciaux : émission" on public.commercial_documents;
revoke insert, update, delete on public.commercial_documents from authenticated;

-- Compteur par type et par année : la ligne verrouillée garantit une numérotation continue,
-- sans trou (une émission annulée annule aussi l'incrément, contrairement à une séquence).
create table private.document_counters (
  kind public.document_kind not null,
  sequence_year smallint not null,
  last_number integer not null default 0 check (last_number >= 0),
  primary key (kind, sequence_year)
);

-- Identité de l'émetteur, obligatoire sur chaque document.
create function private.company_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.business_settings;
  missing text[] := '{}';
begin
  select * into s from public.business_settings;
  if nullif(btrim(coalesce(s.legal_name, '')), '') is null then missing := array_append(missing, 'raison sociale'); end if;
  if nullif(btrim(coalesce(s.ninea, '')), '') is null then missing := array_append(missing, 'NINEA'); end if;
  if nullif(btrim(coalesce(s.rccm, '')), '') is null then missing := array_append(missing, 'RCCM'); end if;
  if nullif(btrim(coalesce(s.address, '')), '') is null then missing := array_append(missing, 'adresse'); end if;
  if cardinality(missing) > 0 then
    raise exception 'Mentions légales à compléter dans les paramètres de facturation : %',
      array_to_string(missing, ', ') using errcode = '23514';
  end if;
  return jsonb_build_object(
    'name', s.company_name, 'slogan', s.slogan, 'legal_name', s.legal_name,
    'legal_form', s.legal_form, 'ninea', s.ninea, 'rccm', s.rccm, 'address', s.address,
    'phone_e164', s.phone_e164, 'email', s.contact_email);
end;
$$;

create function private.customer_snapshot(target uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'reference', c.reference,
    'name', btrim(c.first_name || ' ' || c.last_name),
    'phone_e164', c.phone_e164,
    'email', c.email,
    'address', nullif(concat_ws(', ', nullif(btrim(c.address), ''), nullif(btrim(c.city), '')), ''))
  from public.customers c where c.id = target;
$$;

create function private.vehicle_label(target uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select concat_ws(' ', b.name, m.name, v.version, v.year::text) || ' (réf. ' || v.reference || ')'
  from public.vehicles v
  join public.brands b on b.id = v.brand_id
  join public.vehicle_models m on m.id = v.model_id
  where v.id = target;
$$;

-- Émet (ou renvoie, s'il existe déjà) le document d'une opération :
-- - confirmation : réservation confirmée ou terminée ;
-- - reçu : paiement confirmé ;
-- - facture : vente finalisée, mention fiscale renseignée (FA-207).
create function public.issue_commercial_document(doc_kind public.document_kind, target uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
  new_id uuid;
  doc_year smallint := extract(year from now() at time zone 'Africa/Dakar')::smallint;
  doc_number integer;
  prefix text;
  company jsonb;
  content jsonb;
  doc_currency char(3);
  doc_total bigint;
  r public.reservations;
  p public.payments;
  s public.sales;
  op_reference text;
  op_customer uuid;
  op_currency char(3);
  tax_mention text;
begin
  if doc_kind = 'reservation_confirmation' then
    if not private.has_role('super_admin', 'manager', 'sales', 'accountant') then
      raise exception 'Émission de document non autorisée' using errcode = '42501';
    end if;
  elsif not private.has_role('super_admin', 'accountant') then
    raise exception 'Seuls le Comptable et le Super administrateur émettent reçus et factures'
      using errcode = '42501';
  end if;

  select d.id into existing from public.commercial_documents d
   where d.kind = doc_kind
     and target = case doc_kind when 'reservation_confirmation' then d.reservation_id
                                when 'payment_receipt' then d.payment_id
                                else d.sale_id end;
  if existing is not null then
    return existing;
  end if;

  company := private.company_snapshot();

  if doc_kind = 'reservation_confirmation' then
    select * into r from public.reservations where id = target for update;
    if not found then
      raise exception 'Réservation introuvable' using errcode = '22023';
    end if;
    if r.status not in ('confirmed', 'completed') then
      raise exception 'Seule une réservation confirmée donne lieu à une confirmation'
        using errcode = '23514';
    end if;
    prefix := 'CNF';
    doc_currency := r.currency_code;
    doc_total := r.deposit_amount_minor;
    content := jsonb_build_object(
      'customer', private.customer_snapshot(r.customer_id),
      'operation_reference', r.reference,
      'lines', jsonb_build_array(jsonb_build_object(
        'label', 'Acompte de réservation – ' || coalesce(private.vehicle_label(r.vehicle_id), r.vehicle_label),
        'quantity', 1, 'unit_minor', r.deposit_amount_minor::text)),
      'paid_minor', private.reservation_paid_minor(r.id)::text,
      'notes', case when r.expires_at is not null
                    then 'Véhicule réservé jusqu''au '
                         || to_char(r.expires_at at time zone 'Africa/Dakar', 'DD/MM/YYYY à HH24:MI') || '.'
               end);
  elsif doc_kind = 'payment_receipt' then
    select * into p from public.payments where id = target for update;
    if not found then
      raise exception 'Paiement introuvable' using errcode = '22023';
    end if;
    if p.status <> 'confirmed' then
      raise exception 'Seul un paiement confirmé donne lieu à un reçu' using errcode = '23514';
    end if;
    select coalesce(rr.reference, ss.reference), coalesce(rr.customer_id, ss.customer_id),
           coalesce(rr.currency_code, ss.currency_code)
      into op_reference, op_customer, op_currency
      from (select 1) x
      left join public.reservations rr on rr.id = p.reservation_id
      left join public.sales ss on ss.id = p.sale_id;
    prefix := 'REC';
    doc_currency := p.currency_code;
    doc_total := p.amount_minor;
    content := jsonb_build_object(
      'customer', private.customer_snapshot(op_customer),
      'operation_reference', op_reference,
      'lines', jsonb_build_array(jsonb_build_object(
        'label', 'Paiement ' || p.reference || ' – '
                 || case when p.reservation_id is not null then 'acompte de la réservation '
                         else 'vente ' end || op_reference,
        'quantity', 1, 'unit_minor', p.amount_minor::text)),
      'payment_method', p.method,
      'paid_at', p.paid_at,
      'external_reference', p.external_reference,
      'converted', case when p.converted_amount_minor is not null then jsonb_build_object(
                     'amount_minor', p.converted_amount_minor::text, 'currency_code', op_currency) end);
  else
    select * into s from public.sales where id = target for update;
    if not found then
      raise exception 'Vente introuvable' using errcode = '22023';
    end if;
    if s.status <> 'finalized' then
      raise exception 'Seule une vente finalisée donne lieu à une facture' using errcode = '23514';
    end if;
    select nullif(btrim(coalesce(invoice_tax_mention, '')), '') into tax_mention
      from public.business_settings;
    if tax_mention is null then
      raise exception 'Mention fiscale (régime de TVA) à définir avec le comptable dans les paramètres de facturation'
        using errcode = '23514';
    end if;
    prefix := 'FAC';
    doc_currency := s.currency_code;
    doc_total := s.sale_price_minor;
    content := jsonb_build_object(
      'customer', private.customer_snapshot(s.customer_id),
      'operation_reference', s.reference,
      'sale_date', s.sale_date,
      'lines', jsonb_build_array(jsonb_build_object(
        'label', 'Véhicule ' || private.vehicle_label(s.vehicle_id),
        'quantity', 1, 'unit_minor', s.sale_price_minor::text)),
      'paid_minor', private.sale_paid_minor(s.id)::text,
      'tax_mention', tax_mention);
  end if;

  insert into private.document_counters as dc (kind, sequence_year, last_number)
  values (doc_kind, doc_year, 1)
  on conflict (kind, sequence_year) do update set last_number = dc.last_number + 1
  returning last_number into doc_number;

  insert into public.commercial_documents (
    kind, number, sequence_year, sequence_number, reservation_id, payment_id, sale_id,
    currency_code, total_minor, snapshot)
  values (
    doc_kind, prefix || '-' || doc_year::text || '-' || lpad(doc_number::text, 5, '0'),
    doc_year, doc_number,
    case when doc_kind = 'reservation_confirmation' then target end,
    case when doc_kind = 'payment_receipt' then target end,
    case when doc_kind = 'sales_invoice' then target end,
    doc_currency, doc_total,
    content || jsonb_build_object(
      'company', company,
      'currency', jsonb_build_object(
        'code', doc_currency,
        'decimals', (select decimals from public.currencies where code = doc_currency))))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.issue_commercial_document(public.document_kind, uuid) from public;
grant execute on function public.issue_commercial_document(public.document_kind, uuid) to authenticated;
