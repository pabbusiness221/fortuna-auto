import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { CancelReservationForm } from "@/components/account/cancel-reservation-form";
import { ReservationDeposit } from "@/components/account/reservation-deposit";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCustomer } from "@/features/auth/session";
import { customerCanCancel, reservationStatusLabels } from "@/features/reservations/labels";
import { getReservation } from "@/features/reservations/queries";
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
      <Suspense fallback={<div className="bg-muted h-96 animate-pulse rounded-md" />}>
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

  const hasConfirmation = reservation.status === "confirmed" || reservation.status === "completed";

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-brand-black text-2xl font-semibold tracking-tight sm:text-3xl">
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
            <ReservationDeposit reservation={reservation} />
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
