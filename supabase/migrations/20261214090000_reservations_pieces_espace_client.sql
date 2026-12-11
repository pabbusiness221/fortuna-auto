-- =====================================================================
-- AXIS AUTO — Réservations de pièces dans l'espace client (FA-258)
-- =====================================================================
-- Le client ne lit pas la table des pièces (réservée au personnel) : la réservation garde un
-- instantané du nom et de la référence de la pièce, comme celles des véhicules. Il reste
-- affiché tel que réservé, même si la fiche est renommée, dépubliée ou archivée.

alter table public.part_reservations
  add column part_label text,
  add column part_reference text;

create function private.snapshot_part_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select p.name, p.reference
    into new.part_label, new.part_reference
    from public.spare_parts p
   where p.id = new.spare_part_id;
  return new;
end;
$$;

revoke all on function private.snapshot_part_reservation() from public;

-- Exécuté avant le trigger de notification (après insertion) : le nom figure aussi au journal.
create trigger part_reservations_snapshot_part
  before insert on public.part_reservations
  for each row execute function private.snapshot_part_reservation();

update public.part_reservations r
   set part_label = p.name,
       part_reference = p.reference
  from public.spare_parts p
 where p.id = r.spare_part_id and r.part_label is null;

alter table public.part_reservations
  alter column part_label set not null,
  alter column part_reference set not null;
