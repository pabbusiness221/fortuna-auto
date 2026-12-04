/**
 * États d'un véhicule (section 4.2) : trois axes indépendants.
 * Les valeurs techniques seront reprises à l'identique par les types énumérés
 * PostgreSQL du Sprint 2 ; les transitions seront exécutées côté serveur.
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
