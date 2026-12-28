import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  AssignForm,
  BrokerageStatusPanel,
  CommissionForm,
  ConvertPanel,
  ExchangeForm,
  ProposalAnswer,
  ProposalForm,
} from "@/components/admin/brokerage/brokerage-forms";
import { PageHeader } from "@/components/admin/page-header";
import { BrokerageStatusBadge } from "@/components/brokerage/brokerage-status-badge";
import { CriteriaList } from "@/components/brokerage/criteria-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { commissionLabel, formatPercentBp } from "@/features/brokerage/commission";
import {
  acceptsProposals,
  brokerageKindLabels,
  brokerageStatusLabels,
  channelLabels,
  directionLabels,
  proposalStatusLabels,
} from "@/features/brokerage/labels";
import { getBrokerageRequest, listBrokerageAssignees } from "@/features/brokerage/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatDate, formatDateTime } from "@/utils/dates";
import { SALE_CURRENCIES, minorToDecimalString } from "@/utils/money";

export const metadata: Metadata = { title: "Demande de courtage" };

/**
 * FA-091 à FA-097 : fiche d'une demande de courtage. La commission et les échanges ne sont lus
 * que par le personnel ; les écritures exigent l'accès complet au courtage.
 */
export default async function BrokerageDetailPage({ params }: PageProps<"/admin/courtage/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/courtage/${id}`, "brokerage", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const request = await getBrokerageRequest(id, { staff: true });
  if (!request) notFound();
  const canWrite = can(user.role, "brokerage", "full");
  const assignees = canWrite ? await listBrokerageAssignees() : [];

  const r = request;
  const open = acceptsProposals(r.status);
  const c = r.commission;
  const commissionCurrency = SALE_CURRENCIES[c?.currency_code ?? "XOF"];
  const commissionText = c
    ? c.commission_type === "fixed" && c.fixed_minor !== null
      ? commissionLabel({ type: "fixed", fixedMinor: c.fixed_minor, currency: commissionCurrency })
      : c.percent_bp !== null
        ? commissionLabel({
            type: "percent",
            percentBp: c.percent_bp,
            currency: commissionCurrency,
          })
        : "—"
    : "Non définie";

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/courtage" className="underline underline-offset-4">
          ← Courtage
        </Link>
      </p>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title={`Demande ${r.reference}`}
          description={`${brokerageKindLabels[r.kind]} · reçue le ${formatDate(r.created_at)} · responsable : ${r.assigneeName ?? "non attribuée"}`}
        />
        <BrokerageStatusBadge status={r.status} />
      </div>

      {r.converted_import || r.converted_reservation ? (
        <p
          role="status"
          className="border-brand-gold bg-brand-gold/10 mb-6 rounded-md border px-4 py-3 text-sm"
        >
          Demande transformée en{" "}
          {r.converted_import ? (
            <Link
              href={`/admin/importations/${r.converted_import.id}`}
              className="font-medium underline"
            >
              importation {r.converted_import.reference}
            </Link>
          ) : r.converted_reservation ? (
            <Link
              href={`/admin/reservations/${r.converted_reservation.id}`}
              className="font-medium underline"
            >
              réservation {r.converted_reservation.reference}
            </Link>
          ) : null}
          .
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Client et critères</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {r.customer ? (
                <p className="text-sm">
                  <Link href={`/admin/clients/${r.customer.id}`} className="font-medium underline">
                    {r.customer.reference} · {r.customer.first_name} {r.customer.last_name}
                  </Link>{" "}
                  · {r.customer.phone_e164}
                  {r.customer.email ? ` · ${r.customer.email}` : ""}
                </p>
              ) : null}
              <CriteriaList
                brand={r.brand}
                model={r.model}
                yearMin={r.year_min}
                yearMax={r.year_max}
                budgetMinor={r.budget_minor}
                budgetCurrency={r.budget_currency}
                condition={r.condition}
                fuel={r.fuel}
                transmission={r.transmission}
                country={r.desired_origin_country}
              />
              {r.comments ? <p className="text-sm whitespace-pre-line">{r.comments}</p> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Propositions ({r.proposals.length})</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {r.proposals.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucune proposition.</p>
              ) : (
                <ul className="divide-y">
                  {r.proposals.map((p) => (
                    <li key={p.id} className="grid gap-2 py-3 text-sm">
                      <p className="text-muted-foreground text-xs">
                        {proposalStatusLabels[p.status]} · {formatDateTime(p.created_at)}
                        {p.vehicle ? ` · ${p.vehicle.reference}` : ""}
                      </p>
                      <p className="whitespace-pre-line">{p.description}</p>
                      {p.price_minor !== null && p.currency_code ? (
                        <p className="font-semibold">
                          {formatPaymentAmount(p.price_minor, p.currency_code)}
                        </p>
                      ) : null}
                      {canWrite && p.status === "proposed" && open ? (
                        <ProposalAnswer requestId={r.id} proposalId={p.id} />
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {canWrite && open ? <ProposalForm requestId={r.id} /> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Échanges avec le client ({r.exchanges.length})</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {canWrite ? <ExchangeForm requestId={r.id} /> : null}
              {r.exchanges.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucun échange consigné.</p>
              ) : (
                <ul className="divide-y">
                  {r.exchanges.map((e) => (
                    <li key={e.id} className="grid gap-1 py-3 text-sm">
                      <p className="text-muted-foreground text-xs">
                        {channelLabels[e.channel]} · {directionLabels[e.direction]} ·{" "}
                        {formatDateTime(e.created_at)}
                        {e.author ? ` · ${e.author}` : ""}
                      </p>
                      <p className="whitespace-pre-line">{e.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          {canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>Statut</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-6">
                <BrokerageStatusPanel requestId={r.id} status={r.status} />
                <AssignForm requestId={r.id} assignedTo={r.assigned_to} assignees={assignees} />
              </CardContent>
            </Card>
          ) : null}

          {canWrite && r.status === "accepted" ? (
            <Card className="border-brand-gold">
              <CardHeader>
                <CardTitle>Transformer la demande</CardTitle>
              </CardHeader>
              <CardContent>
                <ConvertPanel requestId={r.id} />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Commission</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <p className="text-sm">
                {commissionText}
                <span className="text-muted-foreground block text-xs">
                  Information interne, jamais visible du client.
                </span>
              </p>
              {canWrite ? (
                <CommissionForm
                  requestId={r.id}
                  defaults={{
                    type: c?.commission_type ?? "",
                    amount:
                      c?.fixed_minor !== null && c?.fixed_minor !== undefined
                        ? minorToDecimalString(c.fixed_minor, commissionCurrency.decimals)
                        : "",
                    percent:
                      c?.percent_bp !== null && c?.percent_bp !== undefined
                        ? formatPercentBp(c.percent_bp).replace(/\s?%$/, "")
                        : "",
                    currency: c?.currency_code ?? "XOF",
                  }}
                />
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Historique</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="grid gap-3 text-sm">
                {r.history.map((h) => (
                  <li key={h.id} className="grid gap-0.5">
                    <p className="font-medium">{brokerageStatusLabels[h.new_status]}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(h.changed_at)}
                      {h.author ? ` · ${h.author}` : ""}
                    </p>
                    {h.comment ? <p className="whitespace-pre-line">{h.comment}</p> : null}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
