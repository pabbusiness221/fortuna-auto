/**
 * États d'un véhicule (section 4.2) : trois axes indépendants.
 * Valeurs identiques aux types énumérés PostgreSQL ; les transitions sont exécutées et
 * contrôlées en base (trigger private.guard_vehicle_states). Les tables de transitions
 * ci-dessous servent à l'interface ; un test vérifie qu'elles reproduisent le trigger.
 */

export const COMMERCIAL_STATUSES = [
  "in_import",
  "available",
  "reserved",
  "sold",
  "unavailable",
] as const;
export type CommercialStatus = (typeof COMMERCIAL_STATUSES)[number];

export const PUBLICATION_STATUSES = ["draft", "published", "unpublished", "archived"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/** Information interne : jamais exposée publiquement (vue `vehicles_public`). */
export const COMMERCIAL_ORIGINS = ["own_stock", "brokerage", "customer_order"] as const;
export type CommercialOrigin = (typeof COMMERCIAL_ORIGINS)[number];

export const commercialStatusLabels: Record<CommercialStatus, string> = {
  in_import: "En cours d'importation",
  available: "Disponible",
  reserved: "Réservé",
  sold: "Vendu",
  unavailable: "Indisponible",
};

export const publicationStatusLabels: Record<PublicationStatus, string> = {
  draft: "Brouillon",
  published: "Publié",
  unpublished: "Dépublié",
  archived: "Archivé",
};

export const commercialOriginLabels: Record<CommercialOrigin, string> = {
  own_stock: "Stock propre",
  brokerage: "Courtage",
  customer_order: "Commandé par un client",
};

/** Transitions de publication autorisées (archivage définitif). */
export const PUBLICATION_TRANSITIONS: Record<PublicationStatus, readonly PublicationStatus[]> = {
  draft: ["published", "archived"],
  published: ["unpublished", "archived"],
  unpublished: ["published", "archived"],
  archived: [],
};

/**
 * Transitions commerciales autorisées. Phase 1 : « Réservé » et « Vendu » se règlent encore à la
 * main ; ils seront pilotés par les réservations (Sprint 7) et les ventes (Sprint 9).
 */
export const COMMERCIAL_TRANSITIONS: Record<CommercialStatus, readonly CommercialStatus[]> = {
  in_import: ["available", "unavailable"],
  available: ["reserved", "unavailable"],
  unavailable: ["available"],
  reserved: ["sold", "available"],
  sold: [],
};

/** Libellé de l'action menant à un statut de publication. */
export const publicationActionLabels: Record<PublicationStatus, string> = {
  draft: "Repasser en brouillon",
  published: "Publier",
  unpublished: "Dépublier",
  archived: "Archiver",
};

export const VEHICLE_CONDITIONS = ["new", "used"] as const;
export type VehicleCondition = (typeof VEHICLE_CONDITIONS)[number];
export const conditionLabels: Record<VehicleCondition, string> = { new: "Neuf", used: "Occasion" };

export const FUEL_TYPES = [
  "petrol",
  "diesel",
  "hybrid",
  "plug_in_hybrid",
  "electric",
  "other",
] as const;
export type FuelType = (typeof FUEL_TYPES)[number];
export const fuelLabels: Record<FuelType, string> = {
  petrol: "Essence",
  diesel: "Diesel",
  hybrid: "Hybride",
  plug_in_hybrid: "Hybride rechargeable",
  electric: "Électrique",
  other: "Autre",
};

export const TRANSMISSIONS = ["automatic", "manual"] as const;
export type Transmission = (typeof TRANSMISSIONS)[number];
export const transmissionLabels: Record<Transmission, string> = {
  automatic: "Automatique",
  manual: "Manuelle",
};
