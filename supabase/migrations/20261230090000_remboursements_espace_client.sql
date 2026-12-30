-- =====================================================================
-- AXIS AUTO — Remboursements dans l'espace client (FA-285)
-- =====================================================================
-- La table `refunds` reste réservée au personnel : elle contient le motif et l'auteur du
-- remboursement. Un client remboursé voyait donc encore son acompte entier. Cette fonction lui
-- donne seulement le montant et la date, pour ses propres réservations (même règle que
-- « paiements : lecture »). Aucune table ni donnée modifiée.

create function public.reservation_refunds(target_reservation uuid)
returns table (payment_id uuid, amount_minor bigint, refunded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.payment_id, f.amount_minor, f.refunded_at
  from public.reservations r
  join public.payments p on p.reservation_id = r.id
  join public.refunds f on f.payment_id = p.id
  where r.id = target_reservation
    and (private.is_staff() or private.is_own_customer(r.customer_id))
  order by f.refunded_at, f.id;
$$;

-- `anon` explicitement : une base Supabase locale ouvre par défaut toute nouvelle fonction aux
-- visiteurs, et `from public` ne retire pas ce droit.
revoke all on function public.reservation_refunds(uuid) from public, anon;
grant execute on function public.reservation_refunds(uuid) to authenticated;
