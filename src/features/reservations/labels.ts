/** Statuts de réservation (section 4.5), identiques à l'énumération SQL. */
export const RESERVATION_STATUSES = [
  "pending",
  "under_review",
  "awaiting_payment",
  "confirmed",
  "refused",
  "cancelled",
  "expired",
  "completed",
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const reservationStatusLabels: Record<ReservationStatus, string> = {
  pending: "En attente",
  under_review: "En vérification",
  awaiting_payment: "En attente de paiement",
  confirmed: "Confirmée",
  refused: "Refusée",
  cancelled: "Annulée",
  expired: "Expirée",
  completed: "Terminée",
};

export function isReservationStatus(value: unknown): value is ReservationStatus {
  return typeof value === "string" && (RESERVATION_STATUSES as readonly string[]).includes(value);
}

/**
 * Transitions manuelles autorisées depuis chaque statut : copie de `private.guard_reservation`
 * (la base reste l'arbitre). « Expirée » n'est posée que par la tâche planifiée.
 */
const TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  pending: ["under_review", "awaiting_payment", "refused", "cancelled"],
  under_review: ["awaiting_payment", "refused", "cancelled"],
  awaiting_payment: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  refused: [],
  cancelled: [],
  expired: [],
  completed: [],
};

export function nextStatuses(status: ReservationStatus): ReservationStatus[] {
  return TRANSITIONS[status];
}

/** Libellé du bouton qui mène à chaque statut. */
export const statusActionLabels: Partial<Record<ReservationStatus, string>> = {
  under_review: "Passer en vérification",
  awaiting_payment: "Accepter : demander l'acompte",
  confirmed: "Confirmer la réservation",
  refused: "Refuser",
  cancelled: "Annuler",
  completed: "Marquer comme terminée",
};

/** Le client peut annuler lui-même tant que la réservation n'est pas confirmée (FA-085). */
export function customerCanCancel(status: ReservationStatus): boolean {
  return status === "pending" || status === "under_review" || status === "awaiting_payment";
}

/** Réservation encore en cours (bloque une nouvelle demande du même client). */
export function isActiveReservation(status: ReservationStatus): boolean {
  return ["pending", "under_review", "awaiting_payment", "confirmed"].includes(status);
}
