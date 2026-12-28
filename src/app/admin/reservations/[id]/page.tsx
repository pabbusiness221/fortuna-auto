import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { IssueDocumentButton } from "@/components/admin/documents/issue-document-button";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentStatusBadge } from "@/components/admin/payments/payment-status-badge";
import { ReservationStatusActions } from "@/components/admin/reservations/status-actions";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { findDocumentFor } from "@/features/documents/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { paymentMethodLabels } from "@/features/payments/labels";
import { reservationStatusLabels } from "@/features/reservations/labels";
import { confirmedPaidMinor, getReservation } from "@/features/reservations/queries";
import { depositRemainingMinor } from "@/features/reservations/rules";
import { formatDate, formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Réservation" };

/** FA-083 à FA-087 : détail, acompte, paiements liés, statut et historique. */
export default async function ReservationPage({ params }: PageProps<"/admin/reservations/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/reservations/${id}`, "reservations", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const reservation = await getReservation(id, { withAuthors: true });
  if (!reservation) notFound();

  const amount = (minor: number | bigint) => formatPaymentAmount(minor, reservation.currency_code);
  const paid = confirmedPaidMinor(reservation.payments);
  const left = depositRemainingMinor(reservation.deposit_amount_minor, paid);
  const canWrite = can(user.role, "reservations", "full");
  const canRecordPayment = can(user.role, "payments_record", "full");
  const hasConfirmation = reservation.status === "confirmed" || reservation.status === "completed";
  const customer = reservation.customer;
  // FA-206 : confirmation numérotée, émise une fois la réservation confirmée.
  const numbered = hasConfirmation ? await findDocumentFor("reservation_id", reservation.id) : null;
  const canSell = reservation.status === "confirmed" && can(user.role, "sales", "create");

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/reservations" className="underline underline-offset-4">
          ← Réservations
        </Link>
      </p>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title={`${reservation.reference} · ${reservation.vehicle_label ?? "Véhicule"}`}
          description={`Demandée le ${formatDateTime(reservation.created_at)}`}
        />
        <ReservationStatusBadge status={reservation.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Détail</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <Item label="Client">
                {customer ? (
                  <Link
                    href={`/admin/clients/${customer.id}`}
                    className="underline underline-offset-4"
                  >
                    {customer.first_name} {customer.last_name} ({customer.reference})
                  </Link>
                ) : (
                  "—"
                )}
              </Item>
              <Item label="Contact">
                {customer ? [customer.phone_e164, customer.email].filter(Boolean).join(" · ") : "—"}
              </Item>
              <Item label="Véhicule">
                <Link
                  href={`/admin/vehicules/${reservation.vehicle_id}`}
                  className="underline underline-offset-4"
                >
                  {reservation.vehicle_label ?? "Véhicule"} ({reservation.vehicle_reference ?? "—"})
                </Link>
              </Item>
              <Item label="Conditions acceptées">
                {formatDateTime(reservation.terms_accepted_at)}
              </Item>
              {reservation.payment_due_at ? (
                <Item label="Acompte attendu avant">
                  {formatDateTime(reservation.payment_due_at)}
                </Item>
              ) : null}
              {reservation.confirmed_at ? (
                <Item label="Confirmée">{formatDateTime(reservation.confirmed_at)}</Item>
              ) : null}
              {reservation.expires_at ? (
                <Item label="Réservé jusqu'au">{formatDateTime(reservation.expires_at)}</Item>
              ) : null}
              {reservation.comment ? <Item label="Commentaire">{reservation.comment}</Item> : null}
            </dl>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          {canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>Statut</CardTitle>
              </CardHeader>
              <CardContent>
                <ReservationStatusActions
                  reservationId={reservation.id}
                  status={reservation.status}
                  depositCovered={left === 0n}
                />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Acompte</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <dl className="grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-6">
                <Item label="Montant">{amount(reservation.deposit_amount_minor)}</Item>
                <Item label="Encaissé et confirmé">{amount(paid)}</Item>
                <Item label="Reste à encaisser">{amount(left)}</Item>
              </dl>
              {reservation.payments.length === 0 ? (
                <p className="text-muted-foreground">Aucun paiement enregistré.</p>
              ) : (
                <ul className="divide-y">
                  {reservation.payments.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <Link
                        href={`/admin/paiements/${p.id}`}
                        className="underline underline-offset-4"
                      >
                        {p.reference} · {amount(p.amount_minor)} · {paymentMethodLabels[p.method]} ·{" "}
                        {formatDate(p.paid_at)}
                      </Link>
                      <PaymentStatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {canRecordPayment && left > 0n ? (
                  <Button variant="secondary" asChild>
                    <Link href={`/admin/paiements/nouveau?operation=${reservation.reference}`}>
                      Enregistrer un paiement
                    </Link>
                  </Button>
                ) : null}
                {hasConfirmation ? (
                  <Button variant="outline" asChild>
                    <Link href={`/admin/reservations/${reservation.id}/confirmation`}>
                      Récapitulatif imprimable
                    </Link>
                  </Button>
                ) : null}
                {numbered ? (
                  <Button variant="outline" asChild>
                    <Link href={`/admin/documents/${numbered.id}`}>
                      Confirmation {numbered.number}
                    </Link>
                  </Button>
                ) : null}
                {canSell ? (
                  <Button asChild>
                    <Link
                      href={`/admin/ventes/nouveau?${new URLSearchParams({
                        reservation: reservation.reference,
                        client: customer?.reference ?? "",
                        vehicule: reservation.vehicle_reference ?? "",
                        devise: reservation.currency_code,
                      }).toString()}`}
                    >
                      Créer la vente
                    </Link>
                  </Button>
                ) : null}
              </div>
              {hasConfirmation && !numbered ? (
                <IssueDocumentButton kind="reservation_confirmation" targetId={reservation.id} />
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Historique</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-3 text-sm">
            {reservation.history.map((h) => (
              <li key={h.id} className="border-brand-gold border-l-2 pl-3">
                <p className="font-medium">
                  {h.old_status ? `${reservationStatusLabels[h.old_status]} → ` : ""}
                  {reservationStatusLabels[h.new_status]}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatDateTime(h.changed_at)}
                  {h.author ? ` · ${h.author}` : h.changed_by ? "" : " · automatique ou client"}
                </p>
                {h.comment ? <p className="mt-1">{h.comment}</p> : null}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}
