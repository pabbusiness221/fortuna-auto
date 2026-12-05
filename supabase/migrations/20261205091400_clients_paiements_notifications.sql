-- =====================================================================
-- Migration : clients, paiements manuels et notifications (Sprint 6)
-- Tickets  : FA-107 à FA-114, FA-191 (clients, doublons, fusion), FA-038, FA-121, FA-192
--            (paiements, justificatifs, confirmation, remboursements), FA-136 à FA-138
--            (e-mails : file d'attente alimentée par des triggers).
-- Objet    : - fusion de fiches clients par une fonction à privilèges limités : la fiche
--              absorbée est conservée, figée, et pointe vers la fiche cible (historique intact) ;
--            - aucune nouvelle opération sur une fiche fusionnée ;
--            - confirmation d'un paiement subordonnée à une preuve (14.2) ;
--            - compartiment privé des justificatifs de paiement ;
--            - file d'attente des e-mails : les événements métier (message de contact,
--              paiement, réservation) y sont inscrits dans la même transaction, puis envoyés
--              par une tâche serveur identifiée (clé service_role, section 14.3).
-- Tables   : private.email_outbox (nouvelle, RLS active, aucune politique : service_role).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fiches clients : fusion des doublons (section 7, FA-191)
-- ---------------------------------------------------------------------

create function private.guard_customer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_trusted_context() then
    return new;
  end if;
  if old.merged_into_id is not null then
    raise exception 'Fiche % fusionnée : modification interdite', old.reference using errcode = '42501';
  end if;
  if new.merged_into_id is distinct from old.merged_into_id
     or new.merged_at is distinct from old.merged_at
     or new.merged_by is distinct from old.merged_by then
    raise exception 'La fusion passe par la fonction merge_customers' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger customers_guard
  before update on public.customers
  for each row execute function private.guard_customer();

-- Aucune nouvelle opération rattachée à une fiche absorbée.
create function private.guard_active_customer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.customer_id is not null and (tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id)
     and exists (select 1 from public.customers c
                 where c.id = new.customer_id and c.merged_into_id is not null) then
    raise exception 'Cette fiche client a été fusionnée : utilisez la fiche principale'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger reservations_active_customer
  before insert or update of customer_id on public.reservations
  for each row execute function private.guard_active_customer();
create trigger sales_active_customer
  before insert or update of customer_id on public.sales
  for each row execute function private.guard_active_customer();
create trigger customer_notes_active_customer
  before insert on public.customer_notes
  for each row execute function private.guard_active_customer();
create trigger messages_active_customer
  before insert or update of customer_id on public.messages
  for each row execute function private.guard_active_customer();

-- Fusionne `source_id` dans `target_id`. Les opérations restent rattachées à leur fiche
-- d'origine (une vente finalisée ne change jamais de client) ; la fiche cible les regroupe.
create function public.merge_customers(source_id uuid, target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  src public.customers;
  tgt public.customers;
begin
  if not private.has_role('super_admin', 'sales') then
    raise exception 'Seuls le Commercial et le Super administrateur fusionnent des fiches'
      using errcode = '42501';
  end if;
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

  -- Le compte client et les coordonnées absentes de la fiche cible sont repris.
  update public.customers set profile_id = null where id = src.id and src.profile_id is not null;
  update public.customers
     set profile_id = coalesce(tgt.profile_id, src.profile_id),
         email = coalesce(tgt.email, src.email),
         address = coalesce(tgt.address, src.address),
         city = coalesce(tgt.city, src.city)
   where id = tgt.id;

  -- Fiches déjà absorbées par la source : rattachées directement à la cible (un seul niveau).
  update public.customers set merged_into_id = tgt.id where merged_into_id = src.id;
  update public.customers
     set merged_into_id = tgt.id, merged_at = now(), merged_by = auth.uid()
   where id = src.id;
end;
$$;

revoke all on function public.merge_customers(uuid, uuid) from public;
grant execute on function public.merge_customers(uuid, uuid) to authenticated;

-- Fiche principale et fiches absorbées, pour regrouper l'historique (FA-113).
create index customers_merged_into_idx on public.customers (merged_into_id) where merged_into_id is not null;

-- ---------------------------------------------------------------------
-- Paiements : preuve exigée pour confirmer (section 14.2)
-- ---------------------------------------------------------------------

create function private.require_payment_proof()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'confirmed' and old.status = 'pending'
     and new.proof_path is null and nullif(btrim(coalesce(new.external_reference, '')), '') is null then
    raise exception 'Confirmation impossible sans justificatif ni référence de transaction'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger payments_require_proof
  before update on public.payments
  for each row execute function private.require_payment_proof();

-- Justificatifs : compartiment privé, chemin « <id du paiement>/<fichier> ».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 4194304,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "justificatifs paiements : lecture" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs'
         and exists (select 1 from public.payments p where p.proof_path = name));
create policy "justificatifs paiements : ajout" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-proofs' and private.has_role('super_admin', 'sales', 'accountant'));
-- Seul un fichier orphelin (paiement non enregistré) peut être retiré, par son auteur.
create policy "justificatifs paiements : retrait d'un orphelin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-proofs'
         and owner = (select auth.uid())
         and not exists (select 1 from public.payments p where p.proof_path = name));

-- ---------------------------------------------------------------------
-- File d'attente des e-mails (FA-136 à FA-138)
-- ---------------------------------------------------------------------

create table private.email_outbox (
  id uuid primary key default gen_random_uuid(),
  template text not null check (template ~ '^[a-z_]+$'),
  -- null : notification interne, adressée aux destinataires configurés côté serveur.
  recipient text check (recipient ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_outbox_due_idx on private.email_outbox (next_attempt_at)
  where status in ('pending', 'failed');
alter table private.email_outbox enable row level security;

create function private.enqueue_email(template text, recipient text, payload jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.email_outbox (template, recipient, payload)
  values (template, nullif(lower(btrim(recipient)), ''), payload);
$$;

-- Tentatives maximales avant abandon d'un e-mail.
create function private.email_max_attempts()
returns smallint
language sql
immutable
set search_path = ''
as $$ select 5::smallint $$;

-- Réservation de lots par l'expéditeur (service_role uniquement) : verrou « skip locked »,
-- un e-mail n'est jamais pris par deux envois simultanés. Un envoi interrompu (« sending »
-- depuis plus de 10 minutes) est repris.
create function public.claim_email_batch(batch_size integer default 20)
returns table (id uuid, template text, recipient text, payload jsonb, attempts smallint)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with due as (
    select o.id from private.email_outbox o
    where ((o.status in ('pending', 'failed') and o.next_attempt_at <= now())
           or (o.status = 'sending' and o.next_attempt_at <= now() - interval '10 minutes'))
      and o.attempts < private.email_max_attempts()
    order by o.created_at
    limit least(greatest(batch_size, 1), 100)
    for update skip locked
  )
  update private.email_outbox o
     set status = 'sending', attempts = o.attempts + 1, next_attempt_at = now()
    from due
   where o.id = due.id
  returning o.id, o.template, o.recipient, o.payload, o.attempts;
end;
$$;

-- Résultat d'un envoi : en cas d'échec, nouvel essai différé (1, 4, 9, 16 minutes...).
create function public.complete_email(email_id uuid, succeeded boolean, error_message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.email_outbox
     set status = case when succeeded then 'sent' else 'failed' end,
         sent_at = case when succeeded then now() end,
         last_error = case when succeeded then null else left(error_message, 500) end,
         next_attempt_at = case when succeeded then next_attempt_at
                                else now() + make_interval(mins => attempts * attempts) end
   where id = email_id;
  -- Conservation limitée : les e-mails envoyés sont purgés après 30 jours.
  delete from private.email_outbox where status = 'sent' and sent_at < now() - interval '30 days';
end;
$$;

revoke all on function public.claim_email_batch(integer) from public;
revoke all on function public.complete_email(uuid, boolean, text) from public;
grant execute on function public.claim_email_batch(integer) to service_role;
grant execute on function public.complete_email(uuid, boolean, text) to service_role;

-- Montant d'une opération, avec le nombre de décimales de sa devise.
create function private.money_payload(amount_minor bigint, currency char(3))
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'amount_minor', amount_minor::text,
    'currency', currency,
    'decimals', (select c.decimals from public.currencies c where c.code = currency)
  );
$$;

-- Nouveau message du formulaire de contact → notification interne.
create function private.notify_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.channel = 'web_form' and new.direction = 'inbound' then
    perform private.enqueue_email('contact_received', null, jsonb_build_object(
      'message_id', new.id,
      'name', new.sender_name,
      'phone', new.sender_phone_e164,
      'email', new.sender_email,
      'subject', new.subject,
      'body', new.body));
  end if;
  return new;
end;
$$;

create trigger messages_notify
  after insert on public.messages
  for each row execute function private.notify_message();

-- Paiements : enregistré → interne (à confirmer) ; confirmé → client ; remboursement → client.
create function private.payment_context(p public.payments)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'payment_id', p.id,
    'reference', p.reference,
    'method', p.method,
    'operation', coalesce(r.reference, s.reference),
    'customer_name', c.first_name || ' ' || c.last_name,
    'customer_email', c.email
  ) || private.money_payload(p.amount_minor, p.currency_code)
  from public.customers c
  left join public.reservations r on r.id = p.reservation_id
  left join public.sales s on s.id = p.sale_id
  where c.id = coalesce(r.customer_id, s.customer_id);
$$;

create function private.notify_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ctx jsonb := coalesce(private.payment_context(new), '{}');
begin
  if tg_op = 'INSERT' then
    perform private.enqueue_email('payment_recorded', null, ctx);
  elsif new.status = 'confirmed' and old.status <> 'confirmed' and ctx ->> 'customer_email' is not null then
    perform private.enqueue_email('payment_confirmed', ctx ->> 'customer_email', ctx);
  end if;
  return new;
end;
$$;

create trigger payments_notify
  after insert or update of status on public.payments
  for each row execute function private.notify_payment();

create function private.notify_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ctx jsonb;
begin
  select private.payment_context(p) into ctx from public.payments p where p.id = new.payment_id;
  ctx := ctx || jsonb_build_object('refund_reference', new.reference, 'reason', new.reason)
             || jsonb_build_object('refund', private.money_payload(new.amount_minor, new.currency_code));
  perform private.enqueue_email('refund_recorded', null, ctx);
  if ctx ->> 'customer_email' is not null then
    perform private.enqueue_email('refund_recorded', ctx ->> 'customer_email', ctx);
  end if;
  return new;
end;
$$;

create trigger refunds_notify
  after insert on public.refunds
  for each row execute function private.notify_refund();

-- Réservations (FA-138) : demande reçue, puis chaque changement de statut notable.
create function private.notify_reservation()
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
           'vehicle', concat_ws(' ', b.name, m.name, v.version, v.year::text),
           'vehicle_reference', v.reference,
           'expires_at', new.expires_at)
         || private.money_payload(new.deposit_amount_minor, new.currency_code),
         c.email
    into ctx, customer_email
    from public.customers c, public.vehicles v
    join public.brands b on b.id = v.brand_id
    join public.vehicle_models m on m.id = v.model_id
   where c.id = new.customer_id and v.id = new.vehicle_id;

  if tg_op = 'INSERT' then
    perform private.enqueue_email('reservation_received', null, ctx);
    if customer_email is not null then
      perform private.enqueue_email('reservation_received', customer_email, ctx);
    end if;
  elsif new.status in ('awaiting_payment', 'confirmed', 'refused', 'cancelled', 'expired')
        and customer_email is not null then
    perform private.enqueue_email('reservation_' || new.status, customer_email, ctx);
  end if;
  return new;
end;
$$;

create trigger reservations_notify_insert
  after insert on public.reservations
  for each row execute function private.notify_reservation();
create trigger reservations_notify_status
  after update of status on public.reservations
  for each row when (new.status is distinct from old.status)
  execute function private.notify_reservation();
