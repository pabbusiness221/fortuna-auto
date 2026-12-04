/** Types de documents d'un véhicule (contrainte vehicle_documents_type_check). */
export const VEHICLE_DOCUMENT_TYPES = [
  "registration",
  "technical_inspection",
  "inspection_report",
  "customs",
  "purchase_invoice",
  "other",
] as const;
export type VehicleDocumentType = (typeof VEHICLE_DOCUMENT_TYPES)[number];

export const vehicleDocumentTypeLabels: Record<VehicleDocumentType, string> = {
  registration: "Carte grise",
  technical_inspection: "Contrôle technique",
  inspection_report: "Rapport d'inspection",
  customs: "Documents de dédouanement",
  purchase_invoice: "Facture d'achat (interne)",
  other: "Autre",
};

/** Documents jamais publiables, visibles des seuls rôles autorisés à voir les coûts (FA-185). */
export const COST_DOCUMENT_TYPES: readonly VehicleDocumentType[] = ["purchase_invoice"];
