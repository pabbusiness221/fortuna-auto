import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { IssueDocumentButton } from "@/components/admin/documents/issue-document-button";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentStatusBadge } from "@/components/admin/payments/payment-status-badge";
import { SaleClosePanel, SaleEditForm } from "@/components/admin/sales/sale-forms";
import { SalePaymentBadge, SaleStatusBadge } from "@/components/sales/sale-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import { paymentMethodLabels } from "@/features/payments/labels";
import { remainingMinor, salePaymentState } from "@/features/sales/labels";
import { computeSaleMargin } from "@/features/sales/margin";
import {
  getBillingSettings,
  getSale,
  getSaleCosts,
  listSaleResponsibles,
} from "@/features/sales/queries";
import { formatDate, formatDateTime, todayInDakar } from "@/utils/dates";
import { SALE_CURRENCIES, minorToDecimalString } from "@/utils/money";

export const metadata: Metadata = { title: "Vente" };

/** FA-115 à FA-120, FA-123 : détail, encaissements, marge, finalisation et facture. */
export default async function SalePage({ params }: PageProps<"/admin/ventes/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/ventes/${id}`, "sales", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const sale = await getSale(id, { staff: true });
  if (!sale) notFound();

  const canManage = can(user.role, "sales", "full");
  const canSeeCosts = can(user.role, "vehicle_costs", "read");
  const canRecordPayment = can(user.role, "payments_record", "create");
  const [staff, settings, costs] = await Promise.all([
    canManage && sale.status === "draft" ? listSaleResponsibles() : Promise.resolve([]),
    canManage && sale.status === "draft" ? getBillingSettings() : Promise.resolve(null),
    canSeeCosts ? getSaleCosts(sale) : Promise.resolve([]),
  ]);

  const amount = (minor: number | bigint) => formatPaymentAmount(minor, sale.currency_code);
  const left = remainingMinor(sale.sale_price_minor, sale.paid_minor);
  const state = salePaymentState(sale.sale_price_minor, sale.paid_minor);
  const margin = canSeeCosts
    ? computeSaleMargin({ priceMinor: sale.sale_price_minor, currency: sale.currency_code }, costs)
    : null;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/ventes" className="underline underline-offset-4">
          ← Ventes
        </Link>
      </p>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title={`${sale.reference} · ${amount(sale.sale_price_minor)}`}
          description={`${sale.vehicle_label ?? "Véhicule"} · vendu le ${formatDate(sale.sale_date)}`}
        />
        <div className="flex flex-wrap gap-2">
          {sale.status !== "cancelled" ? <SalePaymentBadge state={state} /> : null}
          <SaleStatusBadge status={sale.status} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Vente</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <Item label="Client">
                <Link
                  href={`/admin/clients/${sale.customer_id}`}
                  className="underline underline-offset-4"
                >
                  {sale.customer_name} ({sale.customer_reference})
                </Link>
              </Item>
              <Item label="Véhicule">
                <Link
                  href={`/admin/vehicules/${sale.vehicle_id}`}
                  className="underline underline-offset-4"
                >
                  {sale.vehicle_label} ({sale.vehicle_reference})
                </Link>
              </Item>
              <Item label="Responsable">{sale.responsible ?? "—"}</Item>
              {sale.origins.reservation ? (
                <Item label="Réservation">
                  <Link
                    href={`/admin/reservations/${sale.reservation_id}`}
                    className="underline underline-offset-4"
                  >
                    {sale.origins.reservation}
                  </Link>
                </Item>
              ) : null}
              {sale.origins.import ? (
                <Item label="Importation">
                  <Link
                    href={`/admin/importations/${sale.import_id}`}
                    className="underline underline-offset-4"
                  >
                    {sale.origins.import}
                  </Link>
                </Item>
              ) : null}
              {sale.origins.brokerage ? (
                <Item label="Courtage">
                  <Link
                    href={`/admin/courtage/${sale.brokerage_request_id}`}
                    className="underline underline-offset-4"
                  >
                    {sale.origins.brokerage}
                  </Link>
                </Item>
              ) : null}
              {sale.finalized_at ? (
                <Item label="Finalisée">{formatDateTime(sale.finalized_at)}</Item>
              ) : null}
              {sale.cancelled_at ? (
                <Item label="Annulée">
                  {formatDateTime(sale.cancelled_at)} · {sale.cancel_reason}
                </Item>
              ) : null}
              {sale.notes ? <Item label="Notes">{sale.notes}</Item> : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Encaissements</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <dl className="grid grid-cols-[1fr_auto] gap-2 text-sm tabular-nums">
              <dt>Prix de vente</dt>
              <dd className="text-right font-medium">{amount(sale.sale_price_minor)}</dd>
              {sale.reservation_id ? (
                <>
                  <dt>Acompte de la réservation</dt>
                  <dd className="text-right">{amount(sale.deposit_paid_minor)}</dd>
                </>
              ) : null}
              <dt>Total encaissé (confirmé, net des remboursements)</dt>
              <dd className="text-right">{amount(sale.paid_minor)}</dd>
              <dt className="font-semibold">Reste à payer</dt>
              <dd className="text-right font-semibold">{amount(left)}</dd>
            </dl>
            {sale.payments.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun paiement sur la vente.</p>
            ) : (
              <ul className="divide-y text-sm">
                {sale.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link
                      href={`/admin/paiements/${p.id}`}
                      className="underline underline-offset-4"
                    >
                      {p.reference} · {formatPaymentAmount(p.amount_minor, p.currency_code)}
                      {p.converted_amount_minor !== null
                        ? ` (${amount(p.converted_amount_minor)})`
                        : ""}{" "}
                      · {paymentMethodLabels[p.method]} · {formatDate(p.paid_at)}
                    </Link>
                    <PaymentStatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            )}
            {canRecordPayment && sale.status !== "cancelled" ? (
              <Button variant="secondary" className="justify-self-start" asChild>
                <Link href={`/admin/paiements/nouveau?operation=${sale.reference}`}>
                  Enregistrer un paiement
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>

        {margin ? (
          <Card>
            <CardHeader>
              <CardTitle>Marge estimée</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              {costs.length === 0 ? (
                <p className="text-muted-foreground">
                  Aucun coût connu : renseignez le prix d&apos;achat du véhicule ou le dossier
                  d&apos;importation.
                </p>
              ) : (
                <dl className="grid grid-cols-[1fr_auto] gap-2 tabular-nums">
                  {costs.map((c, i) => (
                    <CostRow key={`${c.kind}-${i}`} label={c.label}>
                      {formatPaymentAmount(BigInt(c.amountMinor), c.currency)}
                      {c.currency !== sale.currency_code ? " (non converti)" : ""}
                    </CostRow>
                  ))}
                  <dt className="font-semibold">Coût de revient</dt>
                  <dd className="text-right font-semibold">{amount(margin.costMinor)}</dd>
                  <dt className="font-semibold">Marge</dt>
                  <dd className="text-right font-semibold">
                    {amount(margin.marginMinor)}
                    {margin.marginRateBp !== null
                      ? ` (${(margin.marginRateBp / 100).toLocaleString("fr-SN")} %)`
                      : ""}
                  </dd>
                </dl>
              )}
              {!margin.complete ? (
                <p className="text-amber-900">
                  Marge incomplète : prix d&apos;achat inconnu ou coût sans taux de conversion vers{" "}
                  {sale.currency_code}.
                </p>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <div className="grid content-start gap-6">
          {canManage && sale.status === "draft" && settings ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Finalisation</CardTitle>
                </CardHeader>
                <CardContent>
                  <SaleClosePanel
                    saleId={sale.id}
                    fullyPaid={left === 0n}
                    requireFullPayment={settings.requireFullPayment}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Corriger la vente</CardTitle>
                </CardHeader>
                <CardContent>
                  <SaleEditForm
                    saleId={sale.id}
                    staff={staff}
                    today={todayInDakar()}
                    defaults={{
                      price: minorToDecimalString(
                        sale.sale_price_minor,
                        SALE_CURRENCIES[sale.currency_code].decimals,
                      ),
                      currency: sale.currency_code,
                      saleDate: sale.sale_date,
                      responsibleId: sale.responsible_id,
                      notes: sale.notes,
                    }}
                  />
                </CardContent>
              </Card>
            </>
          ) : null}

          {sale.status === "finalized" ? (
            <Card>
              <CardHeader>
                <CardTitle>Facture</CardTitle>
              </CardHeader>
              <CardContent>
                {sale.invoice ? (
                  <Link
                    href={`/admin/documents/${sale.invoice.id}`}
                    className="text-sm underline underline-offset-4"
                  >
                    Facture {sale.invoice.number}
                  </Link>
                ) : canManage ? (
                  <IssueDocumentButton kind="sales_invoice" targetId={sale.id} />
                ) : (
                  <p className="text-muted-foreground text-sm">Facture non encore émise.</p>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </>
  );
}

function CostRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-right">{children}</dd>
    </>
  );
}
