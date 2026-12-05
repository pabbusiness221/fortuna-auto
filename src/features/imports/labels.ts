/** Importation (section 4.7) : étapes, dépenses et zones, identiques aux types SQL. */

/** Étapes dans l'ordre du suivi ; « Annulé » est un statut final hors parcours. */
export const IMPORT_STEPS = [
  "request_received",
  "vehicle_search",
  "commercial_proposal",
  "customer_validation",
  "vehicle_purchase",
  "shipping_preparation",
  "international_transport",
  "arrived_senegal",
  "customs_clearance",
  "preparation",
  "available_at_showroom",
  "handed_over",
  "closed",
] as const;
export const IMPORT_STATUSES = [...IMPORT_STEPS, "cancelled"] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

export const importStatusLabels: Record<ImportStatus, string> = {
  request_received: "Demande reçue",
  vehicle_search: "Recherche du véhicule",
  commercial_proposal: "Proposition commerciale",
  customer_validation: "Validation par le client",
  vehicle_purchase: "Achat du véhicule",
  shipping_preparation: "Préparation à l'expédition",
  international_transport: "Transport international",
  arrived_senegal: "Arrivée au Sénégal",
  customs_clearance: "Dédouanement",
  preparation: "Préparation",
  available_at_showroom: "Mise à disposition au point de vente",
  handed_over: "Remise au client",
  closed: "Dossier clôturé",
  cancelled: "Dossier annulé",
};

export function isImportStatus(value: unknown): value is ImportStatus {
  return typeof value === "string" && (IMPORT_STATUSES as readonly string[]).includes(value);
}

export function stepIndex(status: ImportStatus): number {
  return (IMPORT_STEPS as readonly string[]).indexOf(status);
}

/**
 * Étapes atteignables depuis `status` (copie de `private.guard_import_status`) : toute étape
 * ultérieure (les étapes facultatives se sautent), la clôture après la mise à disposition,
 * l'annulation tant que le dossier est ouvert. Le contexte affine les règles de la base.
 */
export function nextImportStatuses(
  status: ImportStatus,
  context: { hasVehicle: boolean; hasCustomer: boolean },
): ImportStatus[] {
  if (status === "closed" || status === "cancelled") return [];
  const current = stepIndex(status);
  const purchase = stepIndex("vehicle_purchase");
  const forward = IMPORT_STEPS.filter((s, i) => {
    if (i <= current) return false;
    if (s === "closed") return status === "available_at_showroom" || status === "handed_over";
    if (s === "handed_over" && !context.hasCustomer) return false;
    if (i > purchase && !context.hasVehicle) return false;
    return true;
  });
  return [...forward, "cancelled"];
}

export function isImportOpen(status: ImportStatus): boolean {
  return status !== "closed" && status !== "cancelled";
}

export const EXPENSE_CATEGORIES = [
  "transport",
  "insurance",
  "customs",
  "transit",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  transport: "Frais de transport",
  insurance: "Frais d'assurance",
  customs: "Frais de douane",
  transit: "Frais de transit",
  other: "Autres dépenses",
};

export const WORLD_REGIONS = ["europe", "asia", "america", "middle_east", "africa"] as const;
export type WorldRegion = (typeof WORLD_REGIONS)[number];

export const worldRegionLabels: Record<WorldRegion, string> = {
  europe: "Europe",
  asia: "Asie",
  america: "Amérique",
  middle_east: "Moyen-Orient (dont Émirats arabes unis)",
  africa: "Afrique",
};

export const IMPORT_DOCUMENTS_BUCKET = "import-documents";

/** Types de documents proposés (texte libre en base). */
export const IMPORT_DOCUMENT_TYPES = [
  "Facture d'achat",
  "Certificat d'immatriculation",
  "Connaissement (BL)",
  "Déclaration en douane",
  "Quittance de douane",
  "Attestation d'assurance",
  "Contrôle technique",
  "Autre",
] as const;

/** Code de la règle d'âge maximal reconnue par le contrôle du dossier (FA-190). */
export const MAX_AGE_RULE = "max_vehicle_age_years";
