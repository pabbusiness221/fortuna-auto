import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/admin/page-header";
import { PartReservationActions } from "@/components/admin/parts/part-reservation-actions";
import { PartReservationStatusBadge } from "@/components/parts/part-reservation-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import {
  partFulfilmentLabels,
  partReservationTotalMinor,
} from "@/features/parts/reservation-labels";
import { getPartReservation } from "@/features/parts/reservation-queries";
import { formatDate, formatDateTime } from "@/utils/dates";
import { minorToDecimalString, SALE_CURRENCIES } from "@/utils/money";

export const metadata: Metadata = { title: "Réservation de pièce" };

/** FA-256 : détail d'une réservation de pièce et son traitement. */
export default async function PartReservationPage({
  params,
}: PageProps<"/admin/reservations-pieces/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/reservations-pieces/${id}`, "reservations", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const r = await getPartReservation(id);
  if (!r) notFound();

  const amount = (minor: number | bigint) => formatPaymentAmount(minor, r.currency_code);
  const total = partReservationTotalMinor(r);
  const canWrite = can(user.role, "reservations", "full");
  const customer = r.customer;
  const decimals = SALE_CURRENCIES[r.currency_code as keyof typeof SALE_CURRENCIES]?.decimals ?? 0;
  const deadlineLabel = r.fulfilment === "delivery" ? "Livraison au plus tard" : "À retirer avant";

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/reservations-pieces" className="underline underline-offset-4">
          ← Réservations de pièces
        </Link>
      </p>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title={`${r.reference} · ${r.part?.name ?? "Pièce"}`}
          description={`Demandée le ${formatDateTime(r.created_at)}`}
        />
        <PartReservationStatusBadge status={r.status} />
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
              <Item label="Pièce">
                {r.part ? (
                  <Link
                    href={`/admin/pieces/${r.part.id}`}
                    className="underline underline-offset-4"
                  >
                    {r.part.name} ({r.part.reference})
                  </Link>
                ) : (
                  "—"
                )}
              </Item>
              <Item label="Quantité">{r.quantity}</Item>
              <Item label="Stock actuel">{r.part ? r.part.stock_quantity : "—"}</Item>
              {r.stock_deducted > 0 ? <Item label="Stock retenu">{r.stock_deducted}</Item> : null}
              <Item label="Remise">{partFulfilmentLabels[r.fulfilment]}</Item>
              {r.fulfilment === "delivery" ? (
                <Item label="Adresse">
                  {[r.delivery_address, r.delivery_city].filter(Boolean).join(", ")}
                </Item>
              ) : null}
              <Item label="Prix unitaire">
                {r.unit_price_minor === null ? "Sur demande" : amount(r.unit_price_minor)}
              </Item>
              {r.fulfilment === "delivery" ? (
                <Item label="Frais de livraison">
                  {r.delivery_fee_minor === null ? "À fixer" : amount(r.delivery_fee_minor)}
                </Item>
              ) : null}
              <Item label="Total">
                {total === null ? "À confirmer" : amount(total)}
                {r.fulfilment === "delivery" && r.delivery_fee_minor === null && total !== null
                  ? " (hors livraison)"
                  : ""}
              </Item>
              {r.expires_at ? <Item label={deadlineLabel}>{formatDate(r.expires_at)}</Item> : null}
              {r.comment ? (
                <Item label="Commentaire">
                  <span className="whitespace-pre-line">{r.comment}</span>
                </Item>
              ) : null}
              {r.status_reason ? <Item label="Motif">{r.status_reason}</Item> : null}
              <Item label="Conditions acceptées">{formatDateTime(r.terms_accepted_at)}</Item>
              {r.confirmed_at ? (
                <Item label="Confirmée le">{formatDateTime(r.confirmed_at)}</Item>
              ) : null}
              {r.closed_at ? <Item label="Close le">{formatDateTime(r.closed_at)}</Item> : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Traitement</CardTitle>
          </CardHeader>
          <CardContent>
            {canWrite ? (
              <PartReservationActions
                reservationId={r.id}
                status={r.status}
                fulfilment={r.fulfilment}
                currency={r.currency_code}
                defaultUnitPrice={
                  r.unit_price_minor === null
                    ? ""
                    : minorToDecimalString(BigInt(r.unit_price_minor), decimals)
                }
                stock={r.part?.stock_quantity ?? 0}
                quantity={r.quantity}
              />
            ) : (
              <p className="text-muted-foreground text-sm">Lecture seule.</p>
            )}
          </CardContent>
        </Card>
      </div>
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
