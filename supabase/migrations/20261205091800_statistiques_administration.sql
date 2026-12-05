-- =====================================================================
-- Migration : statistiques et administration (Sprint 10)
-- Tickets  : FA-125 à FA-131 (tableau de bord, filtres par période), FA-134 (paramètres,
--            témoignages), FA-135 (journal d'activité), section 5
-- Objet    :
--   - public.dashboard_figures(du, au) : indicateurs du tableau de bord en un seul appel.
--     Fonction SECURITY INVOKER : chaque requête passe par la RLS du rôle connecté, un rôle
--     ne compte donc jamais que ce qu'il a le droit de lire. Les montants restent groupés
--     par devise (section 5 : aucune addition de devises sans conversion explicite) et sont
--     rendus en texte (bigint exact, jamais arrondi par un nombre JSON).
--   - Témoignages : jamais supprimés (archivage), modification journalisée.
-- Tables   : testimonials (colonnes archived_at, updated_at ; politiques remplacées)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Indicateurs du tableau de bord
-- ---------------------------------------------------------------------

create function public.dashboard_figures(period_from date, period_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not private.is_staff() then
    raise exception 'Accès réservé au personnel' using errcode = '42501';
  end if;
  if period_from is null or period_to is null or period_from > period_to then
    raise exception 'Période invalide' using errcode = '22023';
  end if;
  if period_to - period_from > 3660 then
    raise exception 'Période limitée à dix ans' using errcode = '22023';
  end if;

  select jsonb_build_object(
    -- Stock (FA-126) : véhicules non archivés, par statut commercial.
    'stock', (
      select jsonb_build_object(
        'total', count(*),
        'in_import', count(*) filter (where v.commercial_status = 'in_import'),
        'available', count(*) filter (where v.commercial_status = 'available'),
        'reserved', count(*) filter (where v.commercial_status = 'reserved'),
        'sold', count(*) filter (where v.commercial_status = 'sold'),
        'unavailable', count(*) filter (where v.commercial_status = 'unavailable'),
        'published', count(*) filter (where v.publication_status = 'published'))
      from public.vehicles v
      where v.publication_status <> 'archived'),
    'imports_in_progress', (
      select count(*) from public.imports i
      where i.status not in ('handed_over', 'closed', 'cancelled')),
    'brokerage_open', (
      select count(*) from public.brokerage_requests b
      where b.status in ('new', 'in_progress', 'proposal_sent', 'negotiating', 'accepted')),
    -- Réservations (FA-127).
    'reservations', (
      select jsonb_build_object(
        'pending', count(*) filter (where r.status in ('pending', 'under_review', 'awaiting_payment')),
        'confirmed', count(*) filter (where r.status = 'confirmed'),
        'created', count(*) filter (
          where (r.created_at at time zone 'Africa/Dakar')::date between period_from and period_to))
      from public.reservations r),
    'new_customers', (
      select count(*) from public.customers c
      where c.merged_into_id is null
        and (c.created_at at time zone 'Africa/Dakar')::date between period_from and period_to),
    -- Ventes (FA-128) : chiffre d'affaires des ventes finalisées, à la date de vente.
    'sales', (
      select jsonb_build_object(
        'finalized', count(*) filter (
          where s.status = 'finalized' and s.sale_date between period_from and period_to),
        'drafts', count(*) filter (where s.status = 'draft'))
      from public.sales s),
    'revenue', (
      select coalesce(jsonb_agg(jsonb_build_object('currency', x.currency_code, 'amount', x.total::text)
                                order by x.currency_code), '[]'::jsonb)
      from (select s.currency_code, sum(s.sale_price_minor)::bigint as total
            from public.sales s
            where s.status = 'finalized' and s.sale_date between period_from and period_to
            group by s.currency_code) x),
    'monthly_revenue', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'month', x.month, 'currency', x.currency_code, 'amount', x.total::text, 'count', x.n)
             order by x.month, x.currency_code), '[]'::jsonb)
      from (select to_char(s.sale_date, 'YYYY-MM') as month, s.currency_code,
                   sum(s.sale_price_minor)::bigint as total, count(*) as n
            from public.sales s
            where s.status = 'finalized' and s.sale_date between period_from and period_to
            group by 1, 2) x),
    -- Acomptes reçus : paiements confirmés des réservations, nets des remboursements,
    -- dans la devise de la réservation (contre-valeur au taux figé sur le paiement).
    'deposits', (
      select coalesce(jsonb_agg(jsonb_build_object('currency', x.currency_code, 'amount', x.total::text)
                                order by x.currency_code), '[]'::jsonb)
      from (select r.currency_code, sum(private.payment_net_minor(p))::bigint as total
            from public.payments p
            join public.reservations r on r.id = p.reservation_id
            where p.status = 'confirmed'
              and (p.paid_at at time zone 'Africa/Dakar')::date between period_from and period_to
            group by r.currency_code) x),
    -- Paiements en attente de confirmation, dans leur devise d'origine.
    'pending_payments', (
      select jsonb_build_object(
        'count', (select count(*) from public.payments p where p.status = 'pending'),
        'amounts', coalesce(jsonb_agg(jsonb_build_object('currency', x.currency_code, 'amount', x.total::text)
                                      order by x.currency_code), '[]'::jsonb))
      from (select p.currency_code, sum(p.amount_minor)::bigint as total
            from public.payments p where p.status = 'pending'
            group by p.currency_code) x),
    -- Dépenses générales (FA-129), hors annulées : contre-valeur si convertie.
    'expenses', (
      select coalesce(jsonb_agg(jsonb_build_object('currency', x.currency, 'amount', x.total::text)
                                order by x.currency), '[]'::jsonb)
      from (select coalesce(e.converted_currency_code, e.currency_code) as currency,
                   sum(coalesce(e.converted_amount_minor, e.amount_minor))::bigint as total
            from public.expenses e
            where e.cancelled_at is null and e.incurred_on between period_from and period_to
            group by 1) x),
    -- Dépenses des dossiers d'importation.
    'import_expenses', (
      select coalesce(jsonb_agg(jsonb_build_object('currency', x.currency, 'amount', x.total::text)
                                order by x.currency), '[]'::jsonb)
      from (select coalesce(e.converted_currency_code, e.currency_code) as currency,
                   sum(coalesce(e.converted_amount_minor, e.amount_minor))::bigint as total
            from public.import_expenses e
            where e.incurred_on between period_from and period_to
            group by 1) x)
  ) into result;

  return result;
end;
$$;

comment on function public.dashboard_figures(date, date) is
  'Indicateurs du tableau de bord (section 5). SECURITY INVOKER : la RLS du rôle connecté filtre chaque comptage.';

revoke all on function public.dashboard_figures(date, date) from public, anon;
grant execute on function public.dashboard_figures(date, date) to authenticated;

-- Index des agrégats par période (requêtes du tableau de bord et des exports).
create index if not exists payments_paid_at_idx on public.payments (paid_at);
create index if not exists import_expenses_incurred_idx on public.import_expenses (incurred_on);

-- ---------------------------------------------------------------------
-- Témoignages (section 4.1 point 12, gestion depuis l'administration) : archivés, jamais
-- supprimés ; seuls les témoignages publiés et non archivés sont visibles du public.
-- ---------------------------------------------------------------------

alter table public.testimonials
  add column archived_at timestamptz,
  add column updated_at timestamptz not null default now(),
  add constraint testimonials_body_length check (length(body) <= 1000),
  add constraint testimonials_author_length check (length(trim(author_name)) between 2 and 120),
  add constraint testimonials_archived_unpublished check (archived_at is null or not is_published);

create trigger testimonials_set_updated_at
  before update on public.testimonials
  for each row execute function private.set_updated_at();

create trigger testimonials_forbid_delete
  before delete on public.testimonials
  for each row execute function private.forbid_change();

create trigger testimonials_log_activity
  after insert or update or delete on public.testimonials
  for each row execute function private.log_activity();

drop policy "témoignages : gestion" on public.testimonials;
create policy "témoignages : ajout" on public.testimonials
  for insert to authenticated with check (private.has_role('super_admin', 'manager'));
create policy "témoignages : modification" on public.testimonials
  for update to authenticated
  using (private.has_role('super_admin', 'manager')) with check (private.has_role('super_admin', 'manager'));
revoke delete on public.testimonials from authenticated;

create or replace view public.testimonials_public
with (security_barrier = true) as
select t.id, t.author_name, t.author_city, t.body, t.rating, t.position
from public.testimonials t
where t.is_published and t.archived_at is null;
