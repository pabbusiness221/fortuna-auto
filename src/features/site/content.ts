/**
 * Contenus éditoriaux du site public tirés du cahier des charges (sections 3.1, 4.6, 4.7, 4.10).
 * Aucun chiffre, délai ni engagement qui n'y figure pas.
 */

/** Étapes de suivi d'une importation (section 4.7), dans l'ordre de l'énumération `import_status`. */
export const IMPORT_STEPS = [
  { status: "request_received", label: "Demande reçue" },
  { status: "vehicle_search", label: "Recherche du véhicule" },
  { status: "commercial_proposal", label: "Proposition commerciale" },
  { status: "customer_validation", label: "Validation par le client" },
  { status: "vehicle_purchase", label: "Achat du véhicule" },
  { status: "shipping_preparation", label: "Préparation à l'expédition" },
  { status: "international_transport", label: "Transport international" },
  { status: "arrived_senegal", label: "Arrivée au Sénégal" },
  { status: "customs_clearance", label: "Dédouanement" },
  { status: "preparation", label: "Préparation" },
  { status: "available_at_showroom", label: "Mise à disposition au point de vente" },
  { status: "handed_over", label: "Remise au client" },
  { status: "closed", label: "Clôture du dossier" },
] as const;

/** Zones d'importation (section 4.7). */
export const IMPORT_REGIONS = ["Europe", "Asie", "Amérique", "Émirats arabes unis"] as const;

/** Critères d'une demande de courtage (section 4.6). */
export const BROKERAGE_CRITERIA = [
  "Marque et modèle souhaités",
  "Année minimum et maximum",
  "Budget et devise",
  "État souhaité : neuf ou occasion",
  "Carburant et transmission",
  "Pays de provenance souhaité",
] as const;
