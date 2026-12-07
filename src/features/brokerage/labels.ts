/** Courtage (section 4.6) : statuts, transitions et propositions, identiques aux types SQL. */

export const BROKERAGE_STATUSES = [
  "new",
  "in_progress",
  "proposal_sent",
  "negotiating",
  "accepted",
  "refused",
  "converted",
  "cancelled",
] as const;
export type BrokerageStatus = (typeof BROKERAGE_STATUSES)[number];

export const brokerageStatusLabels: Record<BrokerageStatus, string> = {
  new: "Nouvelle",
  in_progress: "Recherche en cours",
  proposal_sent: "Proposition envoyée",
  negotiating: "En négociation",
  accepted: "Acceptée",
  refused: "Refusée",
  converted: "Transformée",
  cancelled: "Annulée",
};

/**
 * Type de demande (FA-246), identique au type SQL `brokerage_kind` : recherche d'un véhicule
 * ou importation sur demande. Même circuit de traitement ; le type sert au tri et aux libellés.
 */
export const BROKERAGE_KINDS = ["search", "import"] as const;
export type BrokerageKind = (typeof BROKERAGE_KINDS)[number];

export const brokerageKindLabels: Record<BrokerageKind, string> = {
  search: "Recherche",
  import: "Importation",
};

export function isBrokerageKind(value: unknown): value is BrokerageKind {
  return typeof value === "string" && (BROKERAGE_KINDS as readonly string[]).includes(value);
}

export function isBrokerageStatus(value: unknown): value is BrokerageStatus {
  return typeof value === "string" && (BROKERAGE_STATUSES as readonly string[]).includes(value);
}

/**
 * Transitions : copie de `private.guard_brokerage_status` (la base reste l'arbitre).
 * « Transformée » n'est posée que par la transformation en importation ou en réservation.
 */
const TRANSITIONS: Record<BrokerageStatus, BrokerageStatus[]> = {
  new: ["in_progress", "proposal_sent", "refused", "cancelled"],
  in_progress: ["proposal_sent", "negotiating", "refused", "cancelled"],
  proposal_sent: ["in_progress", "negotiating", "accepted", "refused", "cancelled"],
  negotiating: ["in_progress", "proposal_sent", "accepted", "refused", "cancelled"],
  accepted: ["converted", "cancelled"],
  refused: [],
  converted: [],
  cancelled: [],
};

export function brokerageTransitions(status: BrokerageStatus): BrokerageStatus[] {
  return TRANSITIONS[status];
}

/** Statuts proposés en action manuelle (sans « Transformée »). */
export function manualBrokerageStatuses(status: BrokerageStatus): BrokerageStatus[] {
  return TRANSITIONS[status].filter((s) => s !== "converted");
}

export const brokerageActionLabels: Partial<Record<BrokerageStatus, string>> = {
  in_progress: "Lancer la recherche",
  proposal_sent: "Marquer « proposition envoyée »",
  negotiating: "Passer en négociation",
  accepted: "Accepter la demande",
  refused: "Refuser",
  cancelled: "Annuler",
};

/** Une demande accepte de nouvelles propositions tant qu'elle n'est ni acceptée ni close. */
export function acceptsProposals(status: BrokerageStatus): boolean {
  return ["new", "in_progress", "proposal_sent", "negotiating"].includes(status);
}

export const PROPOSAL_STATUSES = ["proposed", "accepted", "rejected"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const proposalStatusLabels: Record<ProposalStatus, string> = {
  proposed: "Proposée",
  accepted: "Acceptée",
  rejected: "Écartée",
};

export const COMMISSION_TYPES = ["fixed", "percent"] as const;
export type CommissionType = (typeof COMMISSION_TYPES)[number];

export const MESSAGE_CHANNELS = ["whatsapp", "phone", "email", "in_person", "other"] as const;
export type ExchangeChannel = (typeof MESSAGE_CHANNELS)[number];

export const channelLabels: Record<ExchangeChannel | "web_form", string> = {
  web_form: "Site",
  whatsapp: "WhatsApp",
  phone: "Téléphone",
  email: "E-mail",
  in_person: "En agence",
  other: "Autre",
};

export const MESSAGE_DIRECTIONS = ["inbound", "outbound", "internal"] as const;
export type ExchangeDirection = (typeof MESSAGE_DIRECTIONS)[number];

export const directionLabels: Record<ExchangeDirection, string> = {
  inbound: "Reçu du client",
  outbound: "Envoyé au client",
  internal: "Note interne",
};
