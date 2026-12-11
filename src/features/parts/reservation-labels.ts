import { lineTotalMinor } from "@/utils/money";

/**
 * Réservations de pièces détachées (FA-256) : statuts, mode de remise et montant total.
 * Le stock est déduit à la confirmation et rendu à l'annulation ou à l'expiration (en base).
 */
export const PART_RESERVATION_STATUSES = [
  "pending",
  "confirmed",
  "fulfilled",
  "cancelled",
  "expired",
] as const;
export type PartReservationStatus = (typeof PART_RESERVATION_STATUSES)[number];

export const partReservationStatusLabels: Record<PartReservationStatus, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  fulfilled: "Remise",
  cancelled: "Annulée",
  expired: "Expirée",
};

export const PART_FULFILMENTS = ["pickup", "delivery"] as const;
export type PartFulfilment = (typeof PART_FULFILMENTS)[number];

export const partFulfilmentLabels: Record<PartFulfilment, string> = {
  pickup: "Retrait au point de vente",
  delivery: "Livraison",
};

export function isPartReservationStatus(value: string): value is PartReservationStatus {
  return (PART_RESERVATION_STATUSES as readonly string[]).includes(value);
}

/** Réservation encore ouverte (à traiter, ou stock retenu). */
export function isOpenPartReservation(status: PartReservationStatus): boolean {
  return status === "pending" || status === "confirmed";
}

/**
 * Total à régler : prix unitaire × quantité, plus les frais de livraison s'ils sont fixés.
 * `null` tant que le prix unitaire n'est pas connu (prix sur demande, non encore confirmé).
 */
export function partReservationTotalMinor(r: {
  unit_price_minor: number | string | null;
  quantity: number;
  delivery_fee_minor: number | string | null;
}): bigint | null {
  if (r.unit_price_minor === null) return null;
  const items = lineTotalMinor(BigInt(r.unit_price_minor), r.quantity);
  return items + (r.delivery_fee_minor === null ? 0n : BigInt(r.delivery_fee_minor));
}

/**
 * Date limite saisie (jour, AAAA-MM-JJ) → fin de journée à Dakar (UTC+0, sans heure d'été).
 * `null` si la date est invalide.
 */
export function deadlineFromDay(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T23:59:59Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day
    ? null
    : date.toISOString();
}
