import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { BrokerageStatusBadge } from "@/components/brokerage/brokerage-status-badge";
import { CriteriaList } from "@/components/brokerage/criteria-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCustomer } from "@/features/auth/session";
import {
  brokerageKindLabels,
  brokerageStatusLabels,
  proposalStatusLabels,
} from "@/features/brokerage/labels";
import { getBrokerageRequest } from "@/features/brokerage/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatDate, formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Ma demande" };

/**
 * FA-200 : suivi d'une demande de courtage ou d'importation (FA-246) : critères, propositions,
 * historique.
 */
export default function MyBrokeragePage({ params }: PageProps<"/compte/courtage/[id]">) {
  return (
    <div className="grid gap-6">
      <p className="text-sm">
        <Link href="/compte" className="underline underline-offset-4">
          ← Mon espace
        </Link>
      </p>
      <Suspense fallback={<div className="bg-muted h-96 animate-pulse rounded-md" />}>
        <BrokerageContent params={params} />
      </Suspense>
    </div>
  );
}

async function BrokerageContent({ params }: Pick<PageProps<"/compte/courtage/[id]">, "params">) {
  const { id } = await params;
  await requireCustomer(`/compte/courtage/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  // Sans `staff` : ni commission, ni échanges internes, ni noms de l'équipe.
  const r = await getBrokerageRequest(id);
  if (!r) notFound();

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-brand-black text-2xl font-semibold tracking-tight sm:text-3xl">
            {[r.brand, r.model].filter(Boolean).join(" ") ||
              (r.kind === "import" ? "Importation de véhicule" : "Recherche de véhicule")}
          </h1>
          <p className="text-brand-gray-dark/70 mt-1 text-sm">
            {brokerageKindLabels[r.kind]} · demande {r.reference} · envoyée le{" "}
            {formatDate(r.created_at)}
          </p>
        </div>
        <BrokerageStatusBadge status={r.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Vos critères</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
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
              <CardTitle>Nos propositions</CardTitle>
            </CardHeader>
            <CardContent>
              {r.proposals.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Notre équipe recherche les véhicules qui vous correspondent.
                </p>
              ) : (
                <ul className="divide-y">
                  {r.proposals.map((p) => (
                    <li key={p.id} className="grid gap-1 py-3 text-sm">
                      <p className="text-muted-foreground text-xs">
                        {proposalStatusLabels[p.status]} · {formatDate(p.created_at)}
                      </p>
                      <p className="whitespace-pre-line">{p.description}</p>
                      {p.price_minor !== null && p.currency_code ? (
                        <p className="font-semibold">
                          {formatPaymentAmount(p.price_minor, p.currency_code)}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {r.status === "proposal_sent" ? (
                <p className="mt-3 text-sm">
                  Pour donner suite, répondez-nous par WhatsApp ou par téléphone.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Historique</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3 text-sm">
              {r.history.map((h) => (
                <li key={h.id} className="grid gap-0.5">
                  <p className="font-medium">{brokerageStatusLabels[h.new_status]}</p>
                  <p className="text-muted-foreground text-xs">{formatDateTime(h.changed_at)}</p>
                  {h.comment ? <p className="whitespace-pre-line">{h.comment}</p> : null}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
