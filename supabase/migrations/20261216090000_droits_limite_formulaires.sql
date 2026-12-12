-- FA-270 (suite de l'audit BUG-007) : la limitation de débit des formulaires publics n'est plus
-- exécutable que par son propriétaire.
--
-- `private.enforce_form_rate_limit` était exécutable par PUBLIC (droit par défaut de Postgres).
-- Le schéma `private` n'étant pas publié par l'API, elle n'était pas appelable par HTTP, mais
-- n'importe quel rôle connecté à la base pouvait l'appeler directement. Ses seuls appelants sont
-- les cinq fonctions `public.submit_*`, toutes `security definer` et propriété de `postgres` :
-- elles l'exécutent avec les droits du propriétaire et ne sont pas affectées.

revoke all on function private.enforce_form_rate_limit(text, text, text)
  from public, anon, authenticated, service_role;
