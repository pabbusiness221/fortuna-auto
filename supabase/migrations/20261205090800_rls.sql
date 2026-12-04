-- =====================================================================
-- Migration : droits et politiques RLS
-- Tickets  : FA-042, FA-178, FA-185 (matrice en base), FA-194 (aucune donnée privée pour anon)
-- Objet    : traduction en base de la matrice de la section 10 (⚠ À valider, n° 6).
--            Rôles applicatifs : super_admin, manager (Gestionnaire), sales (Commercial),
--            accountant (Comptable), customer (Client) – lus dans profiles.role.
-- Principes:
--   - anon : AUCUN droit sur les tables, sauf référentiels publics ; lecture des vues publiques.
--   - authenticated : droits SQL standard, filtrés par les politiques ci-dessous.
--   - Les historiques et le journal ne s'écrivent que par trigger (security definer).
--   - service_role contourne la RLS : réservé aux tâches serveur identifiées.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Droits SQL
-- ---------------------------------------------------------------------

-- Supabase accorde par défaut tous les droits sur le schéma public à anon et authenticated.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Référentiels publics (aucune colonne sensible).
grant select on public.currencies, public.brands, public.vehicle_models, public.vehicle_categories
  to anon;

-- Vues publiques : lecture seule. Certaines vues mono-table seraient sinon modifiables
-- au travers des droits de leur propriétaire.
revoke all on public.vehicles_public, public.vehicle_images_public, public.vehicle_documents_public,
  public.testimonials_public, public.business_settings_public from anon, authenticated;
grant select on public.vehicles_public, public.vehicle_images_public, public.vehicle_documents_public,
  public.testimonials_public, public.business_settings_public to anon, authenticated;

-- Écriture réservée aux triggers.
revoke insert, update, delete on public.activity_logs, public.vehicle_history,
  public.reservation_history, public.import_status_history from authenticated;

-- ---------------------------------------------------------------------
-- Référentiels et administration
-- ---------------------------------------------------------------------

create policy "référentiel : lecture publique" on public.currencies
  for select to anon, authenticated using (true);
create policy "référentiel : gestion super admin" on public.currencies
  for all to authenticated
  using (private.has_role('super_admin')) with check (private.has_role('super_admin'));

create policy "rôles : lecture connectés" on public.roles
  for select to authenticated using (true);
create policy "permissions : lecture connectés" on public.permissions
  for select to authenticated using (true);
create policy "matrice : lecture connectés" on public.role_permissions
  for select to authenticated using (true);
create policy "matrice : gestion super admin" on public.role_permissions
  for all to authenticated
  using (private.has_role('super_admin')) with check (private.has_role('super_admin'));

create policy "profils : lecture du sien ou par le personnel" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.is_staff());
create policy "profils : modification du sien ou super admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or private.has_role('super_admin'))
  with check (id = (select auth.uid()) or private.has_role('super_admin'));

create policy "taux : lecture personnel financier" on public.exchange_rates
  for select to authenticated using (private.has_role('super_admin', 'manager', 'accountant'));
create policy "taux : saisie comptable" on public.exchange_rates
  for insert to authenticated with check (private.has_role('super_admin', 'accountant'));

create policy "paramètres : lecture personnel" on public.business_settings
  for select to authenticated using (private.is_staff());
create policy "paramètres : modification super admin" on public.business_settings
  for update to authenticated
  using (private.has_role('super_admin')) with check (private.has_role('super_admin'));

create policy "règles import : lecture personnel" on public.import_rules
  for select to authenticated using (private.is_staff());
create policy "règles import : gestion" on public.import_rules
  for all to authenticated
  using (private.has_role('super_admin', 'manager')) with check (private.has_role('super_admin', 'manager'));

create policy "journal : lecture super admin" on public.activity_logs
  for select to authenticated using (private.has_role('super_admin'));

create policy "notifications : lecture des siennes" on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
create policy "notifications : marquer comme lue" on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Véhicules : Total SA + Gestionnaire, Lecture Commercial + Comptable (section 10)
-- ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['brands', 'vehicle_models', 'vehicle_categories'] loop
    execute format('create policy "référentiel : lecture publique" on public.%I
                      for select to anon, authenticated using (true)', t);
    execute format('create policy "référentiel : gestion véhicules" on public.%I
                      for all to authenticated
                      using (private.has_role(''super_admin'', ''manager''))
                      with check (private.has_role(''super_admin'', ''manager''))', t);
  end loop;

  foreach t in array array['vehicles', 'vehicle_images', 'vehicle_documents'] loop
    execute format('create policy "véhicules : lecture personnel" on public.%I
                      for select to authenticated using (private.is_staff())', t);
    execute format('create policy "véhicules : création" on public.%I
                      for insert to authenticated
                      with check (private.has_role(''super_admin'', ''manager''))', t);
    execute format('create policy "véhicules : modification" on public.%I
                      for update to authenticated
                      using (private.has_role(''super_admin'', ''manager''))
                      with check (private.has_role(''super_admin'', ''manager''))', t);
  end loop;
end;
$$;

-- Suppression : brouillons uniquement, par le Super administrateur (sinon archivage).
create policy "véhicules : suppression des brouillons" on public.vehicles
  for delete to authenticated
  using (private.has_role('super_admin') and publication_status = 'draft');
create policy "photos : suppression" on public.vehicle_images
  for delete to authenticated using (private.has_role('super_admin', 'manager'));
create policy "documents véhicule : suppression" on public.vehicle_documents
  for delete to authenticated using (private.has_role('super_admin', 'manager'));

create policy "historique véhicule : lecture personnel" on public.vehicle_history
  for select to authenticated using (private.is_staff());

-- Coûts : Total SA + Comptable, Lecture Gestionnaire, Aucun Commercial (section 10).
create policy "données privées véhicule : lecture" on public.vehicle_private
  for select to authenticated using (private.has_role('super_admin', 'manager', 'accountant'));
-- Le Gestionnaire ne modifie que l'origine et les notes (trigger guard_vehicle_private).
create policy "données privées véhicule : modification" on public.vehicle_private
  for update to authenticated
  using (private.has_role('super_admin', 'manager', 'accountant'))
  with check (private.has_role('super_admin', 'manager', 'accountant'));

-- ---------------------------------------------------------------------
-- Clients : Total SA + Commercial, Lecture Gestionnaire + Comptable, Client : son profil
-- ---------------------------------------------------------------------

create policy "clients : lecture" on public.customers
  for select to authenticated
  using (private.is_staff() or profile_id = (select auth.uid()));
create policy "clients : création" on public.customers
  for insert to authenticated with check (private.has_role('super_admin', 'sales'));
create policy "clients : modification" on public.customers
  for update to authenticated
  using (private.has_role('super_admin', 'sales')) with check (private.has_role('super_admin', 'sales'));

create policy "notes clients : lecture personnel" on public.customer_notes
  for select to authenticated using (private.is_staff());
create policy "notes clients : rédaction" on public.customer_notes
  for insert to authenticated with check (private.has_role('super_admin', 'sales'));

create policy "messages : lecture personnel" on public.messages
  for select to authenticated using (private.is_staff());
create policy "messages : saisie" on public.messages
  for insert to authenticated with check (private.has_role('super_admin', 'sales'));
create policy "messages : traitement" on public.messages
  for update to authenticated
  using (private.has_role('super_admin', 'sales')) with check (private.has_role('super_admin', 'sales'));

-- ---------------------------------------------------------------------
-- Réservations : Total SA + Gestionnaire + Commercial, Lecture Comptable, Client : les siennes
-- ---------------------------------------------------------------------

create policy "réservations : lecture" on public.reservations
  for select to authenticated
  using (private.is_staff() or customer_id = private.current_customer_id());
create policy "réservations : création" on public.reservations
  for insert to authenticated with check (private.has_role('super_admin', 'manager', 'sales'));
create policy "réservations : modification" on public.reservations
  for update to authenticated
  using (private.has_role('super_admin', 'manager', 'sales'))
  with check (private.has_role('super_admin', 'manager', 'sales'));

create policy "historique réservations : lecture" on public.reservation_history
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.reservations r
    where r.id = reservation_id and r.customer_id = private.current_customer_id()));

-- ---------------------------------------------------------------------
-- Courtage : Total SA + Commercial, Lecture Gestionnaire + Comptable, Client : ses demandes
-- ---------------------------------------------------------------------

create policy "courtage : lecture" on public.brokerage_requests
  for select to authenticated
  using (private.is_staff() or customer_id = private.current_customer_id());
create policy "courtage : création" on public.brokerage_requests
  for insert to authenticated with check (private.has_role('super_admin', 'sales'));
create policy "courtage : modification" on public.brokerage_requests
  for update to authenticated
  using (private.has_role('super_admin', 'sales')) with check (private.has_role('super_admin', 'sales'));

create policy "propositions : lecture" on public.brokerage_proposals
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.brokerage_requests b
    where b.id = request_id and b.customer_id = private.current_customer_id()));
create policy "propositions : création" on public.brokerage_proposals
  for insert to authenticated with check (private.has_role('super_admin', 'sales'));
create policy "propositions : modification" on public.brokerage_proposals
  for update to authenticated
  using (private.has_role('super_admin', 'sales')) with check (private.has_role('super_admin', 'sales'));

-- ---------------------------------------------------------------------
-- Importations : Total SA + Gestionnaire, Lecture Commercial + Comptable,
-- Client : ses dossiers, sans coûts internes (import_financials, import_expenses exclus)
-- ---------------------------------------------------------------------

create policy "importations : lecture" on public.imports
  for select to authenticated
  using (private.is_staff() or customer_id = private.current_customer_id());
create policy "importations : création" on public.imports
  for insert to authenticated with check (private.has_role('super_admin', 'manager'));
create policy "importations : modification" on public.imports
  for update to authenticated
  using (private.has_role('super_admin', 'manager')) with check (private.has_role('super_admin', 'manager'));

create policy "étapes import : lecture" on public.import_status_history
  for select to authenticated
  using (private.is_staff() or exists (
    select 1 from public.imports i
    where i.id = import_id and i.customer_id = private.current_customer_id()));

create policy "documents import : lecture" on public.import_documents
  for select to authenticated
  using (private.is_staff() or (is_customer_visible and exists (
    select 1 from public.imports i
    where i.id = import_id and i.customer_id = private.current_customer_id())));
create policy "documents import : ajout" on public.import_documents
  for insert to authenticated with check (private.has_role('super_admin', 'manager'));
create policy "documents import : modification" on public.import_documents
  for update to authenticated
  using (private.has_role('super_admin', 'manager')) with check (private.has_role('super_admin', 'manager'));

-- Coûts d'importation : Total SA + Comptable, Lecture Gestionnaire.
create policy "finances import : lecture" on public.import_financials
  for select to authenticated using (private.has_role('super_admin', 'manager', 'accountant'));
create policy "finances import : modification" on public.import_financials
  for update to authenticated
  using (private.has_role('super_admin', 'accountant')) with check (private.has_role('super_admin', 'accountant'));

-- Dépenses : Total SA + Comptable, Lecture Gestionnaire, Aucun Commercial.
create policy "dépenses import : lecture" on public.import_expenses
  for select to authenticated using (private.has_role('super_admin', 'manager', 'accountant'));
create policy "dépenses import : saisie" on public.import_expenses
  for insert to authenticated with check (private.has_role('super_admin', 'accountant'));
create policy "dépenses import : correction" on public.import_expenses
  for update to authenticated
  using (private.has_role('super_admin', 'accountant')) with check (private.has_role('super_admin', 'accountant'));
create policy "dépenses import : suppression super admin" on public.import_expenses
  for delete to authenticated using (private.has_role('super_admin'));

create policy "dépenses : lecture" on public.expenses
  for select to authenticated using (private.has_role('super_admin', 'manager', 'accountant'));
create policy "dépenses : saisie" on public.expenses
  for insert to authenticated with check (private.has_role('super_admin', 'accountant'));
create policy "dépenses : correction" on public.expenses
  for update to authenticated
  using (private.has_role('super_admin', 'accountant')) with check (private.has_role('super_admin', 'accountant'));
create policy "dépenses : suppression super admin" on public.expenses
  for delete to authenticated using (private.has_role('super_admin'));

-- ---------------------------------------------------------------------
-- Ventes : Total SA + Comptable, Création Commercial, Lecture Gestionnaire, Client : ses achats
-- ---------------------------------------------------------------------

create policy "ventes : lecture" on public.sales
  for select to authenticated
  using (private.is_staff() or customer_id = private.current_customer_id());
create policy "ventes : création" on public.sales
  for insert to authenticated with check (private.has_role('super_admin', 'accountant', 'sales'));
create policy "ventes : modification" on public.sales
  for update to authenticated
  using (private.has_role('super_admin', 'accountant')) with check (private.has_role('super_admin', 'accountant'));

-- ---------------------------------------------------------------------
-- Paiements : enregistrement SA + Commercial + Comptable (« En attente ») ;
-- confirmation et remboursement SA + Comptable (contrôlé aussi par trigger).
-- ---------------------------------------------------------------------

create policy "paiements : lecture" on public.payments
  for select to authenticated
  using (
    private.is_staff()
    or exists (select 1 from public.reservations r
               where r.id = reservation_id and r.customer_id = private.current_customer_id())
    or exists (select 1 from public.sales s
               where s.id = sale_id and s.customer_id = private.current_customer_id())
  );
create policy "paiements : enregistrement" on public.payments
  for insert to authenticated
  with check (private.has_role('super_admin', 'sales', 'accountant') and status = 'pending');
create policy "paiements : confirmation" on public.payments
  for update to authenticated
  using (private.has_role('super_admin', 'accountant'))
  with check (private.has_role('super_admin', 'accountant'));

create policy "remboursements : lecture personnel" on public.refunds
  for select to authenticated using (private.is_staff());
create policy "remboursements : validation" on public.refunds
  for insert to authenticated with check (private.has_role('super_admin', 'accountant'));

create policy "documents commerciaux : lecture" on public.commercial_documents
  for select to authenticated
  using (
    private.is_staff()
    or exists (select 1 from public.reservations r
               where r.id = reservation_id and r.customer_id = private.current_customer_id())
    or exists (select 1 from public.sales s
               where s.id = sale_id and s.customer_id = private.current_customer_id())
    or exists (select 1 from public.payments p
               left join public.reservations r on r.id = p.reservation_id
               left join public.sales s on s.id = p.sale_id
               where p.id = payment_id
                 and private.current_customer_id() in (r.customer_id, s.customer_id))
  );
create policy "documents commerciaux : émission" on public.commercial_documents
  for insert to authenticated with check (private.has_role('super_admin', 'accountant'));

-- ---------------------------------------------------------------------
-- Témoignages (gestion : SA + Gestionnaire ; public : vue testimonials_public)
-- ---------------------------------------------------------------------

create policy "témoignages : lecture personnel" on public.testimonials
  for select to authenticated using (private.is_staff());
create policy "témoignages : gestion" on public.testimonials
  for all to authenticated
  using (private.has_role('super_admin', 'manager')) with check (private.has_role('super_admin', 'manager'));
