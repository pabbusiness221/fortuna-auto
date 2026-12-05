import { CommercialDocument } from "@/components/documents/commercial-document";
import type { ReservationDetail } from "@/features/reservations/queries";
import { confirmedPaidMinor } from "@/features/reservations/queries";
import { formatDateTime } from "@/utils/dates";
import { PURCHASE_CURRENCIES } from "@/utils/money";

/**
 * FA-088 : confirmation de réservation, générée à partir des données en base (jamais saisie).
 * Le numéro est la référence de la réservation ; la numérotation continue des documents
 * commerciaux arrive avec la facturation (Sprint 9).
 */
export function ReservationConfirmation({
  reservation,
  customer,
}: {
  reservation: ReservationDetail;
  customer: { name: string; phoneE164?: string; email?: string; address?: string };
}) {
  return (
    <CommercialDocument
      kind="reservation_confirmation"
      number={reservation.reference}
      issuedAt={new Date(reservation.confirmed_at ?? reservation.created_at)}
      customer={customer}
      currency={
        PURCHASE_CURRENCIES[reservation.currency_code as keyof typeof PURCHASE_CURRENCIES] ?? {
          code: reservation.currency_code,
          decimals: 0,
        }
      }
      lines={[
        {
          label: `Acompte de réservation – ${reservation.vehicle_label ?? "Véhicule"} (réf. ${reservation.vehicle_reference ?? "—"})`,
          quantity: 1,
          unitMinor: reservation.deposit_amount_minor,
        },
      ]}
      paidMinor={confirmedPaidMinor(reservation.payments)}
      notes={
        reservation.expires_at
          ? `Véhicule réservé jusqu'au ${formatDateTime(reservation.expires_at)}.`
          : undefined
      }
    />
  );
}
