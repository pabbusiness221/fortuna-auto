/**
 * Valeurs d'entreprise PROVISOIRES (section 1.1 et 1.1 bis du cahier des charges).
 *
 * À partir du Sprint 2, ces informations seront lues depuis la table
 * `business_settings` (configurées une seule fois par l'administrateur).
 * Ce fichier ne sert que de valeur de repli pendant l'initialisation.
 *
 * ⚠ Toute valeur marquée `PROVISOIRE` doit être fournie ou confirmée par le
 * propriétaire avant la mise en production (FA-208).
 */
export const PROVISOIRE = "PROVISOIRE – à fournir par le propriétaire";

export const businessDefaults = {
  name: "FORTUNA AUTO",
  slogan: "Roulez vers un avenir meilleur",
  activities: ["Vente", "Courtage", "Importation"],
  /** Format E.164 (FA-184). À confirmer avant la mise en production (section 1.1). */
  phoneE164: "+221781813043",
  legalName: PROVISOIRE,
  ninea: PROVISOIRE,
  rccm: PROVISOIRE,
  address: PROVISOIRE,
  openingHours: PROVISOIRE,
  waveAccount: PROVISOIRE,
  orangeMoneyAccount: PROVISOIRE,
} as const;
