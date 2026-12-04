-- =====================================================================
-- Migration : journal d'activité
-- Tickets  : FA-182 (triggers d'audit), section 10, 14.3
-- Objet    : journal alimenté par des triggers en base (indépendant du code applicatif).
--            Lecture réservée au Super administrateur ; aucune modification ni suppression.
-- =====================================================================

create table public.activity_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  -- Rôle de base de données (authenticated, service_role, postgres...).
  db_role text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb
);
create index activity_logs_occurred_idx on public.activity_logs (occurred_at desc);
create index activity_logs_record_idx on public.activity_logs (table_name, record_id);
create index activity_logs_actor_idx on public.activity_logs (actor_id, occurred_at desc);

create trigger activity_logs_immutable
  before update or delete on public.activity_logs
  for each row execute function private.forbid_change();

create function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.activity_logs (actor_id, actor_role, db_role, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    private.app_role(),
    -- session_user/current_user est le propriétaire ici (security definer) : rôle réel via le JWT.
    coalesce(nullif(current_setting('role', true), 'none'), session_user),
    tg_op,
    tg_table_name,
    coalesce(row_data ->> 'id', row_data ->> 'vehicle_id', row_data ->> 'import_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

-- Tables sensibles journalisées (opérations financières, accès, données clients, stock).
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'business_settings', 'import_rules', 'exchange_rates',
    'vehicles', 'vehicle_private', 'vehicle_documents',
    'customers', 'customer_notes', 'reservations',
    'imports', 'import_financials', 'import_expenses',
    'brokerage_requests', 'brokerage_proposals',
    'sales', 'payments', 'refunds', 'expenses', 'commercial_documents'
  ]
  loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function private.log_activity()',
      t || '_log_activity', t);
  end loop;
end;
$$;

alter table public.activity_logs enable row level security;
