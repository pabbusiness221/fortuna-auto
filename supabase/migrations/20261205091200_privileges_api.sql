-- =====================================================================
-- Migration : privilèges explicites des rôles de l'API
-- Tickets  : FA-178 (vues publiques), FA-194 (aucune donnée privée pour l'anonyme), FA-053
-- Constat  : les projets Supabase récents n'accordent plus automatiquement SELECT, INSERT,
--            UPDATE et DELETE aux rôles `authenticated` et `service_role` sur les nouvelles
--            tables du schéma public (constaté sur fortuna-auto-dev le 05/12/2026 : seuls
--            TRUNCATE, REFERENCES, TRIGGER et MAINTAIN étaient accordés). Sans cette migration,
--            toute l'administration et le script create-admin sont refusés.
-- Choix    : privilèges accordés EXPLICITEMENT, sans « default privileges » : chaque future
--            migration qui crée une table ou une vue accorde ses propres droits. Le rôle `anon`
--            ne reçoit rien ici (ses droits restent ceux de 20261205090800_rls.sql).
--            La RLS décide toujours des lignes visibles et modifiables.
-- =====================================================================

-- Personnel et clients connectés : lecture et écriture, filtrées par la RLS.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tâches serveur identifiées (clé service_role) : accès complet, sans RLS.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Historiques et journal : alimentés uniquement par triggers (rappel de 20261205090800_rls.sql).
revoke insert, update, delete on public.activity_logs, public.vehicle_history,
  public.reservation_history, public.import_status_history from authenticated;

-- Vues : lecture seule. Les vues publiques s'exécutent avec les droits de leur propriétaire :
-- une vue mono-table (témoignages, paramètres) serait modifiable en contournant la RLS si
-- l'écriture y était accordée.
revoke insert, update, delete on public.vehicles_public, public.vehicle_images_public,
  public.vehicle_documents_public, public.testimonials_public, public.business_settings_public,
  public.vehicles_admin_list from authenticated, service_role;
