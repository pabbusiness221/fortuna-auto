import { CommercialDocument } from "@/components/documents/commercial-document";
import type { ReservationDetail } from "@/features/reservations/queries";
import { confirmedPaidMinor, confirmedRefundedMinor } from "@/features/reservations/queries";
import { depositRemainingMinor, showsDepositRemaining } from "@/features/reservations/rules";
import type { PublicSettings } from "@/features/site/settings";
import { formatDateTime } from "@/utils/dates";
import { PURCHASE_CURRENCIES } from "@/utils/money";

/**
 * FA-088 : confirmation de réservation, générée à partir des données en base (jamais saisie).
 * Le numéro est la référence de la réservation ; la numérotation continue des documents
 * commerciaux arrive avec la facturation (Sprint 9). Les coordonnées de l'entreprise viennent des
 * paramètres ; une mention légale non remplie est omise (FA-282).
 */
export function ReservationConfirmation({
  reservation,
  customer,
  settings,
}: {
  reservation: ReservationDetail;
  customer: { name: string; phoneE164?: string; email?: string; address?: string };
  settings: PublicSettings;
}) {
  const paid = confirmedPaidMinor(reservation.payments);
  const refunded = confirmedRefundedMinor(reservation.payments);
  const left = depositRemainingMinor(reservation.deposit_amount_minor, paid);

  return (
    <CommercialDocument
      kind="reservation_confirmation"
      company={{
        name: settings.companyName,
        slogan: settings.slogan,
        legalName: settings.legalName,
        legalForm: settings.legalForm,
        ninea: settings.ninea,
        rccm: settings.rccm,
        address: settings.address,
        phoneE164: settings.phoneE164,
        phoneSecondaryE164: settings.phoneSecondaryE164,
      }}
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
      paidMinor={paid + refunded}
      refundedMinor={refunded}
      showRemaining={showsDepositRemaining(reservation.status, left)}
      notes={
        reservation.expires_at
          ? `Véhicule réservé jusqu'au ${formatDateTime(reservation.expires_at)}.`
          : undefined
      }
    />
  );
}
