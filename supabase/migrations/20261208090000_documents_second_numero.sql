-- FA-249 : les documents commerciaux (devis, factures, reçus) affichent aussi le second numéro
-- de l'entreprise. Seuls les documents émis à partir de maintenant le portent : les documents
-- déjà émis gardent leur instantané figé, sans modification.

create or replace function private.company_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.business_settings;
  missing text[] := '{}';
begin
  select * into s from public.business_settings;
  if nullif(btrim(coalesce(s.legal_name, '')), '') is null then missing := array_append(missing, 'raison sociale'); end if;
  if nullif(btrim(coalesce(s.ninea, '')), '') is null then missing := array_append(missing, 'NINEA'); end if;
  if nullif(btrim(coalesce(s.rccm, '')), '') is null then missing := array_append(missing, 'RCCM'); end if;
  if nullif(btrim(coalesce(s.address, '')), '') is null then missing := array_append(missing, 'adresse'); end if;
  if cardinality(missing) > 0 then
    raise exception 'Mentions légales à compléter dans les paramètres de facturation : %',
      array_to_string(missing, ', ') using errcode = '23514';
  end if;
  return jsonb_build_object(
    'name', s.company_name, 'slogan', s.slogan, 'legal_name', s.legal_name,
    'legal_form', s.legal_form, 'ninea', s.ninea, 'rccm', s.rccm, 'address', s.address,
    'phone_e164', s.phone_e164, 'phone_secondary_e164', s.phone_secondary_e164,
    'email', s.contact_email);
end;
$$;
