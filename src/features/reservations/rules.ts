import { MIN_FILL_MS } from "@/schemas/contact";
import type { ReservationRequestOutput } from "@/schemas/reservation";

import { isActiveReservation, type ReservationStatus } from "./labels";

/** Règles pures des réservations, testées unitairement. */

/** Envoi trop rapide ou champ piège rempli : comportement de robot (FA-188). */
export function looksAutomatedReservation(
  input: Pick<ReservationRequestOutput, "website" | "elapsedMs">,
): boolean {
  return input.website !== "" || input.elapsedMs < MIN_FILL_MS;
}

/** Durée de validité lisible : « 72 heures », « 3 jours ». */
export function formatHours(hours: number): string {
  if (hours % 24 === 0) {
    const days = hours / 24;
    return `${days} jour${days > 1 ? "s" : ""}`;
  }
  return `${hours} heure${hours > 1 ? "s" : ""}`;
}

/** Montant encore dû sur l'acompte (jamais négatif). */
export function depositRemainingMinor(depositMinor: number | bigint, paidMinor: bigint): bigint {
  const left = BigInt(depositMinor) - paidMinor;
  return left > 0n ? left : 0n;
}

/**
 * FA-285 : une réservation close ne réclame plus rien. Sans cela, un acompte remboursé
 * redevenait « à verser ».
 */
export function showsDepositRemaining(status: ReservationStatus, leftMinor: bigint): boolean {
  return isActiveReservation(status) || leftMinor === 0n;
}
