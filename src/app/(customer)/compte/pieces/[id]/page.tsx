import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PartReservationStatusBadge } from "@/components/parts/part-reservation-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMyPartReservation, type MyPartReservation } from "@/features/account/queries";
import { requireCustomer } from "@/features/auth/session";
import {
  partFulfilmentLabels,
  partReservationTotalMinor,
} from "@/features/parts/reservation-labels";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Ma réservation de pièce" };

/** FA-258 : suivi d'une réservation de pièce détachée par le client. */
export default function MyPartReservationPage({ params }: PageProps<"/compte/pieces/[id]">) {
  return (
    <div className="grid gap-6">
      <p className="text-sm">
        <Link href="/compte#mes-pieces" className="underline underline-offset-4">
          ← Mes réservations de pièces
        </Link>
      </p>
      <Suspense fallback={<div className="bg-muted h-96 animate-pulse rounded-md" />}>
        <PartReservationContent params={params} />
      </Suspense>
    </div>
  );
}

async function PartReservationContent({
  params,
}: Pick<PageProps<"/compte/pieces/[id]">, "params">) {
  const { id } = await params;
  await requireCustomer(`/compte/pieces/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  // RLS : un client n'obtient que ses propres réservations.
  const r = await getMyPartReservation(id);
  if (!r) notFound();

  const amount = (minor: number | bigint) => formatPaymentAmount(minor, r.currency_code);
  const delivery = r.fulfilment === "delivery";
  const total = !delivery || r.delivery_fee_minor !== null ? partReservationTotalMinor(r) : null;

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-brand-black text-2xl font-semibold tracking-tight sm:text-3xl">
            {r.part_label}
          </h1>
          <p className="text-brand-gray-dark/70 mt-1 text-sm">
            Réservation {r.reference} · demandée le {formatDate(r.created_at)}
          </p>
        </div>
        <PartReservationStatusBadge status={r.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Ma réservation</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <dt className="text-brand-gray-dark/70">Pièce</dt>
              <dd>
                {r.part_label}{" "}
                <span className="text-brand-gray-dark/70">(réf. {r.part_reference})</span>
              </dd>
              <dt className="text-brand-gray-dark/70">Quantité</dt>
              <dd>{r.quantity}</dd>
              <dt className="text-brand-gray-dark/70">Remise</dt>
              <dd>{partFulfilmentLabels[r.fulfilment]}</dd>
              {delivery ? (
                <>
                  <dt className="text-brand-gray-dark/70">Adresse</dt>
                  <dd>{[r.delivery_address, r.delivery_city].filter(Boolean).join(", ")}</dd>
                </>
              ) : null}
              <dt className="text-brand-gray-dark/70">Prix unitaire</dt>
              <dd>{r.unit_price_minor === null ? "Sur demande" : amount(r.unit_price_minor)}</dd>
              {delivery ? (
                <>
                  <dt className="text-brand-gray-dark/70">Frais de livraison</dt>
                  <dd>
                    {r.delivery_fee_minor === null
                      ? "Fixés à la confirmation"
                      : r.delivery_fee_minor === 0
                        ? "Offerts"
                        : amount(r.delivery_fee_minor)}
                  </dd>
                </>
              ) : null}
              {total !== null ? (
                <>
                  <dt className="text-brand-gray-dark/70">Total</dt>
                  <dd className="font-semibold">{amount(total)}</dd>
                </>
              ) : null}
              {r.comment ? (
                <>
                  <dt className="text-brand-gray-dark/70">Mon commentaire</dt>
                  <dd className="whitespace-pre-line">{r.comment}</dd>
                </>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Suivi</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <p>{followUp(r)}</p>
            {r.status_reason && r.status === "cancelled" ? (
              <p className="text-brand-gray-dark/80">Motif : {r.status_reason}</p>
            ) : null}
            <p className="text-brand-gray-dark/70 text-xs">
              Le paiement se fait auprès de notre équipe : aucun paiement n&apos;est demandé en
              ligne.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/** Où en est la réservation, en une phrase pour le client. */
function followUp(r: MyPartReservation): string {
  const delivery = r.fulfilment === "delivery";
  switch (r.status) {
    case "pending":
      return `Un conseiller vérifie votre demande et vous recontacte pour confirmer le prix${
        delivery ? ", les frais de livraison" : ""
      } et la date limite. La pièce n'est réservée qu'après cette confirmation.`;
    case "confirmed":
      return `La pièce vous est réservée${
        r.expires_at ? ` jusqu'au ${formatDate(r.expires_at)}` : ""
      }. ${
        delivery
          ? "Nous vous la livrons à l'adresse indiquée."
          : "Vous pouvez la retirer au point de vente."
      }`;
    case "fulfilled":
      return `La pièce vous a été remise${r.closed_at ? ` le ${formatDate(r.closed_at)}` : ""}.`;
    case "cancelled":
      return `Cette réservation a été annulée${r.closed_at ? ` le ${formatDate(r.closed_at)}` : ""}.`;
    case "expired":
      return "La date limite est passée : la pièce n'est plus réservée. Contactez-nous si vous en avez toujours besoin.";
  }
}
