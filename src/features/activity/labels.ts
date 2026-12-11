/**
 * Journal d'activité (FA-135, FA-182) : libellés et lecture des lignes écrites par les triggers
 * d'audit. Les tables suivies sont celles de la migration journal_activite (et témoignages,
 * pièces détachées FA-255).
 */

export const ACTIVITY_TABLES = [
  "profiles",
  "business_settings",
  "import_rules",
  "exchange_rates",
  "vehicles",
  "vehicle_private",
  "vehicle_documents",
  "spare_parts",
  "part_reservations",
  "customers",
  "customer_notes",
  "reservations",
  "imports",
  "import_financials",
  "import_expenses",
  "brokerage_requests",
  "brokerage_proposals",
  "sales",
  "payments",
  "refunds",
  "expenses",
  "commercial_documents",
  "testimonials",
] as const;
export type ActivityTable = (typeof ACTIVITY_TABLES)[number];

export const activityTableLabels: Record<ActivityTable, string> = {
  profiles: "Comptes",
  business_settings: "Paramètres",
  import_rules: "Règles d'importation",
  exchange_rates: "Taux de change",
  vehicles: "Véhicules",
  vehicle_private: "Données privées véhicule",
  vehicle_documents: "Documents véhicule",
  spare_parts: "Pièces détachées",
  part_reservations: "Réservations de pièces",
  customers: "Clients",
  customer_notes: "Notes clients",
  reservations: "Réservations",
  imports: "Importations",
  import_financials: "Finances d'importation",
  import_expenses: "Dépenses d'importation",
  brokerage_requests: "Courtage",
  brokerage_proposals: "Propositions de courtage",
  sales: "Ventes",
  payments: "Paiements",
  refunds: "Remboursements",
  expenses: "Dépenses",
  commercial_documents: "Documents commerciaux",
  testimonials: "Témoignages",
};

export const ACTIVITY_ACTIONS = ["INSERT", "UPDATE", "DELETE"] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export const activityActionLabels: Record<ActivityAction, string> = {
  INSERT: "Création",
  UPDATE: "Modification",
  DELETE: "Suppression",
};

export function isActivityTable(value: string): value is ActivityTable {
  return (ACTIVITY_TABLES as readonly string[]).includes(value);
}

export function tableLabel(table: string): string {
  return isActivityTable(table) ? activityTableLabels[table] : table;
}

/** Colonnes techniques mises à jour à chaque écriture : sans intérêt dans un résumé. */
const NOISE = new Set(["updated_at", "updated_by"]);

/** Valeur courte et lisible (jamais un objet complet affiché tel quel). */
export function displayValue(value: unknown, max = 80): string {
  if (value === null || value === undefined) return "∅";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

/** Champs modifiés entre l'ancienne et la nouvelle ligne (ordre des colonnes conservé). */
export function changedFields(oldData: unknown, newData: unknown): FieldChange[] {
  const before = oldData && typeof oldData === "object" ? (oldData as Record<string, unknown>) : {};
  const after = newData && typeof newData === "object" ? (newData as Record<string, unknown>) : {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys
    .filter((k) => !NOISE.has(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => ({ field: k, before: displayValue(before[k]), after: displayValue(after[k]) }));
}
