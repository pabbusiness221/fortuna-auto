-- =====================================================================
-- Migration : demandes de pièces détachées
-- Tickets  : FA-254 (nouveau service : vente de pièces détachées)
-- Objet    : formulaire public « Pièces détachées ». Une demande est un message du site
--            (public.messages), typé « parts », traité dans « Demandes du site » comme les
--            messages de contact : même circuit, même notification interne.
-- Tables   : public.messages (colonne kind, défaut « contact » pour l'existant) ;
--            private.form_rate_limits (limites du formulaire « parts »).
-- Fonctions: public.submit_parts_request (rôle anonyme, SECURITY DEFINER, valide les champs et
--            applique la limitation de débit) ; private.notify_message (transmet le type).
-- RLS      : aucune politique ajoutée (lecture déjà couverte par « messages : lecture personnel »).
-- =====================================================================

create type public.message_kind as enum ('contact', 'parts');

alter table public.messages
  add column kind public.message_kind not null default 'contact';

comment on column public.messages.kind is
  'Type de message du site : contact (formulaire de contact) ou parts (demande de pièce détachée).';

-- Mêmes limites que le formulaire de contact.
insert into private.form_rate_limits (form, window_seconds, max_per_client, max_per_phone, max_global)
values ('parts', 3600, 5, 3, 60);

create function public.submit_parts_request(
  sender_name text,
  sender_phone text,
  sender_email text,
  vehicle text,
  part text,
  details text,
  client_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := btrim(coalesce(sender_name, ''));
  clean_email text := nullif(lower(btrim(coalesce(sender_email, ''))), '');
  clean_vehicle text := btrim(coalesce(vehicle, ''));
  clean_part text := btrim(coalesce(part, ''));
  clean_details text := nullif(btrim(coalesce(details, '')), '');
begin
  if length(clean_name) not between 2 and 120 then
    raise exception 'Nom invalide' using errcode = '22023';
  end if;
  if sender_phone is null or sender_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Téléphone invalide' using errcode = '22023';
  end if;
  if clean_email is not null
     and (length(clean_email) > 254 or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if length(clean_vehicle) not between 2 and 150 then
    raise exception 'Indiquez le véhicule concerné' using errcode = '22023';
  end if;
  if length(clean_part) not between 2 and 150 then
    raise exception 'Indiquez la pièce recherchée' using errcode = '22023';
  end if;
  if clean_details is not null and length(clean_details) > 2000 then
    raise exception 'Précisions trop longues' using errcode = '22023';
  end if;
  if client_key is null or client_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;

  perform private.enforce_form_rate_limit('parts', client_key, sender_phone);

  insert into public.messages (channel, direction, kind, sender_name, sender_phone_e164,
                               sender_email, subject, body)
  values ('web_form', 'inbound', 'parts', clean_name, sender_phone, clean_email,
          left('Pièce : ' || clean_part, 150),
          'Véhicule : ' || clean_vehicle || E'\nPièce recherchée : ' || clean_part
            || coalesce(E'\n\n' || clean_details, ''));
end;
$$;

revoke all on function public.submit_parts_request(text, text, text, text, text, text, text)
  from public;
grant execute on function public.submit_parts_request(text, text, text, text, text, text, text)
  to anon, authenticated, service_role;

-- Notification interne : le type permet d'adapter l'objet et le texte de l'e-mail.
create or replace function private.notify_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.channel = 'web_form' and new.direction = 'inbound' then
    perform private.enqueue_email('contact_received', null, jsonb_build_object(
      'message_id', new.id,
      'kind', new.kind,
      'name', new.sender_name,
      'phone', new.sender_phone_e164,
      'email', new.sender_email,
      'subject', new.subject,
      'body', new.body));
  end if;
  return new;
end;
$$;
