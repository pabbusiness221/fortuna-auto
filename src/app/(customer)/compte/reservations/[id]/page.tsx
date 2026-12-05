import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { CancelReservationForm } from "@/components/account/cancel-reservation-form";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCustomer } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import { paymentMethodLabels, paymentStatusLabels } from "@/features/payments/labels";
import { customerCanCancel, reservationStatusLabels } from "@/features/reservations/labels";
import { confirmedPaidMinor, getReservation } from "@/features/reservations/queries";
import { depositRemainingMinor } from "@/features/reservations/rules";
import { formatDate, formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Ma réservation" };

/** FA-199, FA-087 : suivi d'une réservation par le client (statut, paiements, historique). */
export default function MyReservationPage({ params }: PageProps<"/compte/reservations/[id]">) {
  return (
    <div className="grid gap-6">
      <p className="text-sm">
        <Link href="/compte" className="underline underline-offset-4">
          ← Mes réservations
        </Link>
      </p>
      <Suspense fallback={<div className="bg-muted h-96 animate-pulse rounded-2xl" />}>
        <ReservationContent params={params} />
      </Suspense>
    </div>
  );
}

async function ReservationContent({
  params,
}: Pick<PageProps<"/compte/reservations/[id]">, "params">) {
  const { id } = await params;
  await requireCustomer(`/compte/reservations/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  // RLS : un client n'obtient que ses propres réservations (FA-202).
  const reservation = await getReservation(id);
  if (!reservation) notFound();

  const amount = (minor: number | bigint) => formatPaymentAmount(minor, reservation.currency_code);
  const paid = confirmedPaidMinor(reservation.payments);
  const left = depositRemainingMinor(reservation.deposit_amount_minor, paid);
  const hasConfirmation = reservation.status === "confirmed" || reservation.status === "completed";

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display-wide text-brand-black text-2xl font-black tracking-tight sm:text-3xl">
            {reservation.vehicle_label ?? "Véhicule"}
          </h1>
          <p className="text-brand-gray-dark/70 mt-1 text-sm">
            Réservation {reservation.reference} · demandée le {formatDate(reservation.created_at)}
          </p>
        </div>
        <ReservationStatusBadge status={reservation.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Acompte</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <dl className="grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <dt className="text-brand-gray-dark/70">Montant</dt>
              <dd className="font-semibold">{amount(reservation.deposit_amount_minor)}</dd>
              <dt className="text-brand-gray-dark/70">Reçu et confirmé</dt>
              <dd>{amount(paid)}</dd>
              <dt className="text-brand-gray-dark/70">Reste à verser</dt>
              <dd>{amount(left)}</dd>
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
                {reservation.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      {amount(p.amount_minor)} · {paymentMethodLabels[p.method]} ·{" "}
                      {formatDate(p.paid_at)}
                    </span>
                    <span className="text-brand-gray-dark/70">{paymentStatusLabels[p.status]}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-brand-gray-dark/70 text-xs">
              Le paiement se fait auprès de notre équipe : aucun paiement n&apos;est demandé en
              ligne. Un versement apparaît ici dès qu&apos;il est enregistré, puis confirmé après
              vérification.
            </p>
            {hasConfirmation ? (
              <Link
                href={`/compte/reservations/${reservation.id}/confirmation`}
                className="font-medium underline underline-offset-4"
              >
                Voir la confirmation de réservation
              </Link>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Historique</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              {reservation.history.map((h) => (
                <li key={h.id} className="border-brand-gold border-l-2 pl-3">
                  <p className="font-medium">{reservationStatusLabels[h.new_status]}</p>
                  <p className="text-brand-gray-dark/70 text-xs">{formatDateTime(h.changed_at)}</p>
                  {h.comment ? <p className="mt-1">{h.comment}</p> : null}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      {customerCanCancel(reservation.status) ? (
        <Card>
          <CardHeader>
            <CardTitle>Annuler la demande</CardTitle>
          </CardHeader>
          <CardContent>
            <CancelReservationForm reservationId={reservation.id} />
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
