import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { IssueDocumentButton } from "@/components/admin/documents/issue-document-button";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentReview } from "@/components/admin/payments/payment-review";
import { PaymentStatusBadge } from "@/components/admin/payments/payment-status-badge";
import { RefundForm } from "@/components/admin/payments/refund-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { findDocumentFor } from "@/features/documents/queries";
import { formatPaymentAmount, refundableMinor } from "@/features/payments/format";
import { paymentMethodLabels } from "@/features/payments/labels";
import { getPayment } from "@/features/payments/queries";
import { formatDate, formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Paiement" };

/** FA-192, FA-121 : détail, preuve, confirmation ou rejet, remboursements. */
export default async function PaymentPage({ params }: PageProps<"/admin/paiements/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/paiements/${id}`, "payments_record", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const payment = await getPayment(id);
  if (!payment) notFound();

  const canReview = can(user.role, "payments_confirm", "full");
  // FA-122 : reçu numéroté d'un paiement confirmé.
  const receipt =
    payment.status === "confirmed" ? await findDocumentFor("payment_id", payment.id) : null;
  const operation = payment.reservation ?? payment.sale;
  const left = refundableMinor(payment);
  const amount = (minor: number | bigint) => formatPaymentAmount(minor, payment.currency_code);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/paiements" className="underline underline-offset-4">
          ← Paiements
        </Link>
      </p>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title={`${payment.reference} · ${amount(payment.amount_minor)}`}
          description={`${paymentMethodLabels[payment.method]} · payé le ${formatDate(payment.paid_at)}`}
        />
        <PaymentStatusBadge status={payment.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Détail</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <Item label={payment.reservation ? "Réservation" : "Vente"}>
                {operation?.reference ?? "—"}
              </Item>
              <Item label="Client">
                {operation?.customer ? (
                  <Link
                    href={`/admin/clients/${operation.customer.id}`}
                    className="underline underline-offset-4"
                  >
                    {operation.customer.first_name} {operation.customer.last_name} (
                    {operation.customer.reference})
                  </Link>
                ) : (
                  "—"
                )}
              </Item>
              {payment.converted_amount_minor !== null && operation ? (
                <Item label="Contre-valeur (taux figé)">
                  {formatPaymentAmount(payment.converted_amount_minor, operation.currency_code)}
                </Item>
              ) : null}
              <Item label="Référence de transaction">{payment.external_reference ?? "—"}</Item>
              <Item label="Justificatif">
                {payment.proof_path ? (
                  <a
                    href={`/admin/paiements/justificatifs/${payment.id}`}
                    target="_blank"
                    rel="noopener"
                    className="underline underline-offset-4"
                  >
                    Ouvrir le justificatif
                  </a>
                ) : (
                  "Aucun"
                )}
              </Item>
              <Item label="Enregistré">
                {formatDateTime(payment.recorded_at)} par {payment.recorder?.full_name ?? "—"}
              </Item>
              {payment.confirmed_at ? (
                <Item label="Confirmé">
                  {formatDateTime(payment.confirmed_at)} par {payment.confirmer?.full_name ?? "—"}
                </Item>
              ) : null}
              {payment.rejected_reason ? (
                <Item label="Motif du rejet">{payment.rejected_reason}</Item>
              ) : null}
              {payment.notes ? <Item label="Notes">{payment.notes}</Item> : null}
            </dl>
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          {canReview && payment.status === "pending" ? (
            <Card>
              <CardHeader>
                <CardTitle>Vérification</CardTitle>
              </CardHeader>
              <CardContent>
                <PaymentReview
                  paymentId={payment.id}
                  hasProof={payment.proof_path !== null || payment.external_reference !== null}
                />
              </CardContent>
            </Card>
          ) : null}

          {payment.status === "confirmed" && (receipt || canReview) ? (
            <Card>
              <CardHeader>
                <CardTitle>Reçu</CardTitle>
              </CardHeader>
              <CardContent>
                {receipt ? (
                  <Link
                    href={`/admin/documents/${receipt.id}`}
                    className="text-sm underline underline-offset-4"
                  >
                    Reçu {receipt.number}
                  </Link>
                ) : (
                  <IssueDocumentButton kind="payment_receipt" targetId={payment.id} />
                )}
              </CardContent>
            </Card>
          ) : null}

          {payment.status === "confirmed" ? (
            <Card>
              <CardHeader>
                <CardTitle>Remboursements</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {payment.refunds.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Aucun remboursement.</p>
                ) : (
                  <ul className="divide-y text-sm">
                    {payment.refunds.map((r) => (
                      <li key={r.id} className="grid gap-1 py-3">
                        <p className="font-medium">
                          {r.reference} · {amount(r.amount_minor)} · {paymentMethodLabels[r.method]}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {formatDateTime(r.refunded_at)} · validé par{" "}
                          {r.validator?.full_name ?? "—"}
                        </p>
                        <p>{r.reason}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {canReview && left > 0n ? (
                  <RefundForm
                    paymentId={payment.id}
                    maxLabel={amount(left)}
                    defaultMethod={payment.method}
                  />
                ) : null}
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
