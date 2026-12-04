-- =====================================================================
-- Migration : administration des véhicules (Sprint 4)
-- Tickets  : FA-057, FA-058 (photos, couverture), FA-059 (documents), FA-066 (historique),
--            FA-185 (masquage des coûts), FA-149 (images servies par CDN)
-- Objet    : - compartiments Supabase Storage et leurs politiques ;
--            - types de documents ; facture d'achat visible des seuls rôles « coûts » ;
--            - photos et documents d'un véhicule archivé figés ;
--            - fonctions de couverture et d'ordre des photos (atomiques, droits de l'appelant) ;
--            - vue de liste de l'administration (droits de l'appelant : la RLS s'applique).
-- Choix    : photos dans un compartiment PUBLIC (affichage rapide par CDN, chemins non
--            devinables) : une photo n'est pas une donnée privée. Documents dans un compartiment
--            PRIVÉ : accès par URL signée de courte durée uniquement.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Compartiments Storage
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('vehicle-images', 'vehicle-images', true, 4194304, array['image/webp']),
  ('vehicle-documents', 'vehicle-documents', false, 4194304,
   array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Premier dossier du chemin = identifiant d'un véhicule existant et non archivé.
create function private.storage_vehicle_is_editable(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vehicles v
    where v.id::text = (storage.foldername(object_name))[1]
      and v.publication_status <> 'archived'
  );
$$;

create policy "photos véhicules : lecture personnel" on storage.objects
  for select to authenticated
  using (bucket_id = 'vehicle-images' and private.is_staff());
create policy "photos véhicules : ajout" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vehicle-images'
              and private.has_role('super_admin', 'manager')
              and private.storage_vehicle_is_editable(name));
create policy "photos véhicules : suppression" on storage.objects
  for delete to authenticated
  using (bucket_id = 'vehicle-images' and private.has_role('super_admin', 'manager'));

-- Un document n'est lisible que si sa fiche l'est (la RLS de vehicle_documents s'applique
-- dans la sous-requête) : la facture d'achat reste invisible du Commercial.
create policy "documents véhicules : lecture" on storage.objects
  for select to authenticated
  using (bucket_id = 'vehicle-documents'
         and (private.has_role('super_admin', 'manager')
              or exists (select 1 from public.vehicle_documents d where d.storage_path = name)));
create policy "documents véhicules : ajout" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vehicle-documents'
              and private.has_role('super_admin', 'manager')
              and private.storage_vehicle_is_editable(name));
create policy "documents véhicules : suppression" on storage.objects
  for delete to authenticated
  using (bucket_id = 'vehicle-documents' and private.has_role('super_admin', 'manager'));

-- ---------------------------------------------------------------------
-- Documents : types, confidentialité de la facture d'achat (FA-185)
-- ---------------------------------------------------------------------

alter table public.vehicle_documents
  add constraint vehicle_documents_type_check check (document_type in (
    'registration', 'technical_inspection', 'inspection_report', 'customs',
    'purchase_invoice', 'other')),
  add constraint vehicle_documents_invoice_private_check
    check (not (document_type = 'purchase_invoice' and is_public));

drop policy "véhicules : lecture personnel" on public.vehicle_documents;
create policy "documents véhicule : lecture personnel" on public.vehicle_documents
  for select to authenticated
  using (private.is_staff()
         and (document_type <> 'purchase_invoice'
              or private.has_role('super_admin', 'manager', 'accountant')));

-- ---------------------------------------------------------------------
-- Photos et documents d'un véhicule archivé : figés (comme la fiche)
-- ---------------------------------------------------------------------

create function private.guard_vehicle_media()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target uuid := coalesce(new.vehicle_id, old.vehicle_id);
begin
  if not private.is_trusted_context() and exists (
    select 1 from public.vehicles v
    where v.id = target and v.publication_status = 'archived'
  ) then
    raise exception 'Véhicule archivé : photos et documents non modifiables'
      using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger vehicle_images_guard_archived
  before insert or update or delete on public.vehicle_images
  for each row execute function private.guard_vehicle_media();
create trigger vehicle_documents_guard_archived
  before insert or update or delete on public.vehicle_documents
  for each row execute function private.guard_vehicle_media();

-- ---------------------------------------------------------------------
-- Couverture et ordre des photos (FA-057, FA-058) : une seule transaction, droits de
-- l'appelant (security invoker) : la RLS et les triggers s'appliquent normalement.
-- ---------------------------------------------------------------------

create function public.set_vehicle_cover(image_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target uuid;
begin
  select vehicle_id into target from public.vehicle_images where id = image_id;
  if target is null then
    raise exception 'Photo introuvable' using errcode = 'P0002';
  end if;
  update public.vehicle_images set is_cover = false where vehicle_id = target and is_cover;
  update public.vehicle_images set is_cover = true where id = image_id;
  if not found then
    raise exception 'Modification refusée' using errcode = '42501';
  end if;
end;
$$;

-- `ordered_ids` doit contenir exactement les photos du véhicule, dans le nouvel ordre.
create function public.reorder_vehicle_images(target_vehicle uuid, ordered_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select array_agg(id order by id) from public.vehicle_images where vehicle_id = target_vehicle)
     is distinct from (select array_agg(x order by x) from unnest(ordered_ids) x) then
    raise exception 'La liste ne correspond pas aux photos du véhicule' using errcode = '22023';
  end if;
  update public.vehicle_images i
  set position = o.ord - 1
  from unnest(ordered_ids) with ordinality as o (id, ord)
  where i.id = o.id and i.position is distinct from o.ord - 1;
end;
$$;

revoke all on function public.set_vehicle_cover(uuid) from public, anon;
revoke all on function public.reorder_vehicle_images(uuid, uuid[]) from public, anon;
grant execute on function public.set_vehicle_cover(uuid) to authenticated;
grant execute on function public.reorder_vehicle_images(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Liste de l'administration (FA-054, FA-055) : une ligne par véhicule, avec marque, modèle,
-- couverture et texte de recherche. security_invoker : la RLS des tables s'applique.
-- ---------------------------------------------------------------------

create view public.vehicles_admin_list
with (security_invoker = true)
as
select
  v.id,
  v.reference,
  v.brand_id,
  b.name as brand_name,
  m.name as model_name,
  v.version,
  v.year,
  v.condition,
  v.price_minor,
  v.currency_code,
  v.publication_status,
  v.commercial_status,
  v.is_featured,
  v.updated_at,
  cover.storage_path as cover_image_path,
  (select count(*) from public.vehicle_images i where i.vehicle_id = v.id)::integer as image_count,
  lower(concat_ws(' ', v.reference, b.name, m.name, v.version, v.color, v.year::text))
    as search_text
from public.vehicles v
join public.brands b on b.id = v.brand_id
join public.vehicle_models m on m.id = v.model_id
left join public.vehicle_images cover on cover.vehicle_id = v.id and cover.is_cover;

revoke all on public.vehicles_admin_list from anon;
grant select on public.vehicles_admin_list to authenticated;
