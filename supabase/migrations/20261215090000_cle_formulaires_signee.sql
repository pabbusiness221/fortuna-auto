-- =====================================================================
-- Clé client signée des formulaires publics (FA-263, audit BUG-007).
--
-- Les cinq fonctions des formulaires publics (contact, demande de pièce, réservation de véhicule,
-- réservation de pièce, courtage / importation) sont appelables par le rôle `anon` : c'est
-- nécessaire, le site les appelle avec la clé publique. Mais un script pouvait les appeler
-- directement, sans passer par le site : ni captcha, ni champ piège, ni délai minimal, et une
-- clé client inventée à chaque appel. Il pouvait épuiser le plafond global d'envois et bloquer
-- les vrais visiteurs pendant une heure.
--
-- Désormais, la clé client (64 caractères hexadécimaux, format inchangé) est SIGNÉE par le
-- serveur du site :
--   clé = empreinte (32 car.) || signature (32 car.)
--   empreinte = HMAC-SHA256(secret, adresse IP), tronquée
--   signature = HMAC-SHA256(secret, 'form-key-v1:' || empreinte), tronquée
-- Le secret est RATE_LIMIT_SECRET (variable d'environnement Vercel), enregistré aussi dans
-- `private.form_signing_key`. La clé n'est jamais envoyée au navigateur : sans le secret,
-- impossible d'en fabriquer une valide.
--
-- Mise en service en deux temps, sans interruption des formulaires :
--   1. cette migration : tant que le secret n'est pas enregistré en base, toute clé au bon
--      format est acceptée, comme avant ;
--   2. après le déploiement du code qui signe les clés, enregistrement du secret (SQL ci-dessous,
--      exécuté par le propriétaire dans l'éditeur SQL de Supabase). La signature devient alors
--      obligatoire.
--
--   insert into private.form_signing_key (secret) values ('<valeur de RATE_LIMIT_SECRET>')
--   on conflict (singleton) do update set secret = excluded.secret, updated_at = now();
--
-- Vérification sans révéler le secret : `select private.form_signing_key_fingerprint();`
-- doit renvoyer la même empreinte que `node scripts/empreinte-cle-formulaires.mjs`.
-- =====================================================================

-- HMAC : pgcrypto, déjà installée par Supabase dans le schéma `extensions`.
create extension if not exists pgcrypto with schema extensions;

create table private.form_signing_key (
  singleton boolean primary key default true check (singleton),
  secret text not null check (length(secret) >= 32),
  updated_at timestamptz not null default now()
);
comment on table private.form_signing_key is
  'Secret de signature des clés client des formulaires publics (= RATE_LIMIT_SECRET). FA-263.';

alter table private.form_signing_key enable row level security;
revoke all on table private.form_signing_key from public;

-- Empreinte courte du secret (8 caractères) : permet de vérifier que la base et le site utilisent
-- le même secret, sans jamais l'afficher. Réservée au propriétaire (éditeur SQL).
create function private.form_signing_key_fingerprint()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(encode(extensions.hmac('form-key-fingerprint', k.secret, 'sha256'), 'hex'), 8)
    from private.form_signing_key k;
$$;
revoke all on function private.form_signing_key_fingerprint() from public;

-- Même limitation de débit qu'avant (FA-188), précédée de la vérification de la signature.
create or replace function private.enforce_form_rate_limit(form_code text, client text, phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rules private.form_rate_limits;
  since timestamptz;
  signing_secret text;
  client_id text := client;
begin
  if client is null or client !~ '^[a-f0-9]{64}$' then
    raise exception 'Requête invalide' using errcode = '22023';
  end if;

  select k.secret into signing_secret from private.form_signing_key k;
  if signing_secret is not null then
    if right(client, 32) <> left(
         encode(extensions.hmac('form-key-v1:' || left(client, 32), signing_secret, 'sha256'), 'hex'),
         32) then
      raise exception 'Requête invalide' using errcode = '22023';
    end if;
    -- Les envois sont comptés par empreinte d'adresse IP, sans la signature.
    client_id := left(client, 32);
  end if;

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
         where s.form = form_code and s.client_key = client_id and s.created_at >= since)
        >= rules.max_per_client
     or (phone is not null and (select count(*) from private.form_submissions s
         where s.form = form_code and s.phone_e164 = phone and s.created_at >= since)
        >= rules.max_per_phone) then
    raise exception 'Trop de demandes : réessayez plus tard' using errcode = 'PT429';
  end if;

  insert into private.form_submissions (form, client_key, phone_e164)
  values (form_code, client_id, phone);
end;
$$;
