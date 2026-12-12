-- Simulation minimale de l'environnement Supabase pour les tests PGlite (tests/db).
-- Reproduit : rôles d'API, droits par défaut du schéma public, schéma auth et auth.uid().
-- N'est JAMAIS appliqué sur une vraie base Supabase.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

grant usage on schema public to anon, authenticated, service_role;

-- Droits par défaut d'un projet Supabase récent sur les objets créés dans public, relevés sur
-- fortuna-auto-dev (pg_default_acl, 05/12/2026) : ni lecture ni écriture pour les rôles de
-- l'API, aucune séquence, et pas d'EXECUTE public sur les fonctions. Les migrations doivent
-- donc tout accorder explicitement (20261205091200_privileges_api.sql).
alter default privileges in schema public grant truncate, references, trigger on tables
  to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public;

-- Schéma des extensions de Supabase (pgcrypto y est installée).
create schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Même définition que Supabase : identifiant lu dans les claims JWT de la requête.
create function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;

-- Supabase Storage (sous-ensemble utilisé par les migrations : compartiments, objets, foldername).
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant select on storage.buckets to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;

-- Même définition que Supabase : dossiers du chemin, sans le nom de fichier.
create function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  parts text[];
begin
  select string_to_array(name, '/') into parts;
  return parts[1:array_length(parts, 1) - 1];
end;
$$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;
