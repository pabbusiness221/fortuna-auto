-- =====================================================================
-- Migration : garde-fous des comptes administratifs (Sprint 3)
-- Tickets  : FA-049, FA-053, FA-052
-- Objet    : - il reste toujours au moins un super administrateur actif : ni rétrogradation,
--              ni désactivation du dernier, quel que soit le contexte (même service_role) ;
--            - le rôle d'un compte désactivé ne peut pas être modifié (réactiver d'abord).
-- Tables   : public.profiles (trigger profiles_guard_privileges, fonction remplacée)
-- RLS      : inchangée.
-- =====================================================================

-- Nombre de super administrateurs actifs autres que `excluded` (lecture hors RLS).
create function private.other_active_super_admins(excluded uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.profiles
  where role = 'super_admin' and is_active and id <> excluded;
$$;

create or replace function private.guard_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and not private.is_trusted_context()
     and not private.has_role('super_admin') then
    raise exception 'Seul un super administrateur peut modifier un rôle ou une activation'
      using errcode = '42501';
  end if;

  if new.role is distinct from old.role and not old.is_active and not new.is_active then
    raise exception 'Compte désactivé : réactivez-le avant de modifier son rôle'
      using errcode = '42501';
  end if;

  if old.role = 'super_admin' and old.is_active
     and (new.role <> 'super_admin' or not new.is_active)
     and private.other_active_super_admins(old.id) = 0 then
    raise exception 'Il doit rester au moins un super administrateur actif'
      using errcode = '42501';
  end if;

  return new;
end;
$$;
