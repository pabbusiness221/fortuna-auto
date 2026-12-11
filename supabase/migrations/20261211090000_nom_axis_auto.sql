-- =====================================================================
-- Migration : nouveau nom commercial AXIS AUTO
-- Tickets  : FA-253 (changement de nom : FORTUNA AUTO devient AXIS AUTO)
-- Objet    : le nom commercial des paramètres de l'entreprise passe à « AXIS AUTO » s'il porte
--            encore l'ancien nom. Un nom déjà modifié dans l'administration n'est pas touché.
--            Les documents déjà émis gardent le nom figé à leur émission (company_snapshot).
-- Tables   : public.business_settings (company_name).
-- RLS      : inchangée.
-- =====================================================================

update public.business_settings
set company_name = 'AXIS AUTO'
where company_name = 'FORTUNA AUTO';
