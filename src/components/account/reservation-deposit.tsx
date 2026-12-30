import { formatPaymentAmount, refundState } from "@/features/payments/format";
import {
  paymentMethodLabels,
  paymentStatusLabels,
  refundStateLabels,
} from "@/features/payments/labels";
import {
  confirmedPaidMinor,
  confirmedRefundedMinor,
  type ReservationDetail,
} from "@/features/reservations/queries";
import { depositRemainingMinor, showsDepositRemaining } from "@/features/reservations/rules";
import { formatDate, formatDateTime } from "@/utils/dates";

/** Acompte vu par le client (FA-087) : versements, remboursements (FA-285) et reste à verser. */
export function ReservationDeposit({
  reservation,
}: {
  reservation: Pick<
    ReservationDetail,
    | "status"
    | "deposit_amount_minor"
    | "currency_code"
    | "payment_due_at"
    | "expires_at"
    | "payments"
  >;
}) {
  const amount = (minor: number | bigint) => formatPaymentAmount(minor, reservation.currency_code);
  const paid = confirmedPaidMinor(reservation.payments);
  const refunded = confirmedRefundedMinor(reservation.payments);
  const left = depositRemainingMinor(reservation.deposit_amount_minor, paid);

  return (
    <>
      <dl className="grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-6">
        <dt className="text-brand-gray-dark/70">Montant</dt>
        <dd className="font-semibold">{amount(reservation.deposit_amount_minor)}</dd>
        <dt className="text-brand-gray-dark/70">Reçu et confirmé</dt>
        <dd>{amount(paid + refunded)}</dd>
        {refunded > 0n ? (
          <>
            <dt className="text-brand-gray-dark/70">Remboursé</dt>
            <dd className="font-semibold">{amount(refunded)}</dd>
          </>
        ) : null}
        {showsDepositRemaining(reservation.status, left) ? (
          <>
            <dt className="text-brand-gray-dark/70">Reste à verser</dt>
            <dd>{amount(left)}</dd>
          </>
        ) : null}
        {reservation.status === "awaiting_payment" && reservation.payment_due_at ? (
          <>
            <dt className="text-brand-gray-dark/70">À verser avant le</dt>
            <dd>{formatDateTime(reservation.payment_due_at)}</dd>
          </>
        ) : null}
        {reservation.status === "confirmed" && reservation.expires_at ? (
          <>
            <dt className="text-brand-gray-dark/70">Véhicule réservé jusqu&apos;au</dt>
            <dd>{formatDateTime(reservation.expires_at)}</dd>
          </>
        ) : null}
      </dl>
      {reservation.payments.length > 0 ? (
        <ul className="divide-y border-t">
          {reservation.payments.map((p) => {
            const state = refundState(p);
            return (
              <li key={p.id} className="grid gap-1 py-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    {formatPaymentAmount(p.amount_minor, p.currency_code)} ·{" "}
                    {paymentMethodLabels[p.method]} · {formatDate(p.paid_at)}
                  </span>
                  <span className="text-brand-gray-dark/70">
                    {state ? refundStateLabels[state] : paymentStatusLabels[p.status]}
                  </span>
                </div>
                {p.refunds.map((r, i) => (
                  <p key={i} className="text-brand-gray-dark/70">
                    Remboursement de {formatPaymentAmount(r.amount_minor, p.currency_code)} le{" "}
                    {formatDate(r.refunded_at)}
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );
}
