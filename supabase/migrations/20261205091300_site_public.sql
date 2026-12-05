-- =====================================================================
-- Migration : site public (Sprint 5)
-- Tickets  : FA-026 (contact), FA-188 (anti-spam et limitation des requêtes),
--            FA-069 (documents publiables d'une fiche), FA-178 (vues publiques)
-- Objet    : - formulaire de contact : fonction SQL à privilèges limités (search_path fixé),
--              seule porte d'entrée des visiteurs non connectés vers la table `messages` ;
--            - limitation des envois par client, par téléphone et globale, paramétrable ;
--            - lecture anonyme des seuls documents publiables d'un véhicule publié.
-- Choix    : le captcha (Turnstile) et le champ piège sont vérifiés par le serveur Next avant
--            l'appel. Un appel direct à l'API contourne ces deux contrôles, mais reste soumis
--            aux limites ci-dessous (par téléphone et globale), qui bornent le volume de spam.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Limites des formulaires publics (⚠ valeurs par défaut, paramétrables)
-- ---------------------------------------------------------------------

create table private.form_rate_limits (
  form text primary key check (form ~ '^[a-z_]+$'),
  window_seconds integer not null check (window_seconds > 0),
  -- Par client : empreinte (HMAC) de l'adresse IP, calculée par le serveur.
  max_per_client integer not null check (max_per_client > 0),
  max_per_phone integer not null check (max_per_phone > 0),
  -- Plafond tous visiteurs confondus : protège contre les envois massifs distribués.
  max_global integer not null check (max_global > 0),
  updated_at timestamptz not null default now()
);
comment on table private.form_rate_limits is
  'Limites d''envoi des formulaires publics par fenêtre glissante (FA-188).';

insert into private.form_rate_limits (form, window_seconds, max_per_client, max_per_phone, max_global)
values ('contact', 3600, 5, 3, 60);

-- Traces minimales des envois : empreinte du client et téléphone, purgées après 24 heures.
create table private.form_submissions (
  id bigint generated always as identity primary key,
  form text not null references private.form_rate_limits (form),
  client_key text not null,
  phone_e164 public.phone_e164,
  created_at timestamptz not null default now()
);
create index form_submissions_form_created_idx on private.form_submissions (form, created_at desc);
create index form_submissions_client_idx on private.form_submissions (form, client_key, created_at desc);
create index form_submissions_phone_idx on private.form_submissions (form, phone_e164, created_at desc);

alter table private.form_rate_limits enable row level security;
alter table private.form_submissions enable row level security;

-- Enregistre un envoi ou lève une erreur 429 (code PT429 : PostgREST répond HTTP 429).
create function private.enforce_form_rate_limit(form_code text, client text, phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rules private.form_rate_limits;
  since timestamptz;
begin
  select * into rules from private.form_rate_limits where form = form_code;
  if not found then
    raise exception 'Formulaire inconnu : %', form_code using errcode = '22023';
  end if;

  -- Sérialise les envois d'un même formulaire : les compteurs ne peuvent pas être dépassés
  -- par des requêtes simultanées.
  perform pg_advisory_xact_lock(hashtext('form_rate_limit:' || form_code));

  delete from private.form_submissions where created_at < now() - interval '24 hours';

  since := now() - make_interval(secs => rules.window_seconds);
  if (select count(*) from private.form_submissions s
      where s.form = form_code and s.created_at >= since) >= rules.max_global
     or (select count(*) from private.form_submissions s
         where s.form = form_code and s.client_key = client and s.created_at >= since)
        >= rules.max_per_client
     or (phone is not null and (select count(*) from private.form_submissions s
         where s.form = form_code and s.phone_e164 = phone and s.created_at >= since)
        >= rules.max_per_phone) then
    raise exception 'Trop de demandes : réessayez plus tard' using errcode = 'PT429';
  end if;

  insert into private.form_submissions (form, client_key, phone_e164)
  values (form_code, client, phone);
end;
$$;

-- ---------------------------------------------------------------------
-- Formulaire de contact (FA-026)
-- ---------------------------------------------------------------------

create function public.submit_contact_message(
  sender_name text,
  sender_phone text,
  sender_email text,
  subject text,
  body text,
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
  clean_subject text := nullif(btrim(coalesce(subject, '')), '');
  clean_body text := btrim(coalesce(body, ''));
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
  if clean_subject is not null and length(clean_subject) > 150 then
    raise exception 'Objet trop long' using errcode = '22023';
  end if;
  if length(clean_body) not between 10 and 3000 then
    raise exception 'Message invalide' using errcode = '22023';
  end if;
  if client_key is null or client_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;

  perform private.enforce_form_rate_limit('contact', client_key, sender_phone);

  insert into public.messages (channel, direction, sender_name, sender_phone_e164, sender_email,
                               subject, body)
  values ('web_form', 'inbound', clean_name, sender_phone, clean_email, clean_subject, clean_body);
end;
$$;

revoke all on function public.submit_contact_message(text, text, text, text, text, text)
  from public;
grant execute on function public.submit_contact_message(text, text, text, text, text, text)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Documents publiables (FA-069, section 4.4) : lecture anonyme limitée aux fichiers listés par
-- la vue publique (véhicule publié et document marqué publiable).
-- ---------------------------------------------------------------------

create policy "documents véhicules : lecture publique" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'vehicle-documents'
         and exists (select 1 from public.vehicle_documents_public d where d.storage_path = name));
