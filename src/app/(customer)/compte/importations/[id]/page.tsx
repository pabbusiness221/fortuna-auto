import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { CriteriaList } from "@/components/brokerage/criteria-list";
import { ImportStatusBadge } from "@/components/imports/import-status-badge";
import { ImportTimeline } from "@/components/imports/import-timeline";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireCustomer } from "@/features/auth/session";
import { importStatusLabels } from "@/features/imports/labels";
import { getImport } from "@/features/imports/queries";
import { formatDate, formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Mon importation" };

/** FA-200 : suivi d'un dossier d'importation par le client (étapes, documents, sans coûts). */
export default function MyImportPage({ params }: PageProps<"/compte/importations/[id]">) {
  return (
    <div className="grid gap-6">
      <p className="text-sm">
        <Link href="/compte" className="underline underline-offset-4">
          ← Mon espace
        </Link>
      </p>
      <Suspense fallback={<div className="bg-muted h-96 animate-pulse rounded-2xl" />}>
        <ImportContent params={params} />
      </Suspense>
    </div>
  );
}

async function ImportContent({ params }: Pick<PageProps<"/compte/importations/[id]">, "params">) {
  const { id } = await params;
  await requireCustomer(`/compte/importations/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  // RLS : le client ne lit que ses dossiers et leurs documents visibles ; aucun coût demandé.
  const file = await getImport(id);
  if (!file) notFound();

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display-wide text-brand-black text-2xl font-black tracking-tight sm:text-3xl">
            {[file.requested_brand, file.requested_model].filter(Boolean).join(" ") ||
              "Importation"}
          </h1>
          <p className="text-brand-gray-dark/70 mt-1 text-sm">
            Dossier {file.reference} · ouvert le {formatDate(file.created_at)}
          </p>
        </div>
        <ImportStatusBadge status={file.status} />
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Suivi</CardTitle>
          </CardHeader>
          <CardContent>
            <ImportTimeline status={file.status} history={file.history} />
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Votre demande</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <CriteriaList
                brand={file.requested_brand}
                model={file.requested_model}
                yearMin={file.requested_year_min}
                yearMax={file.requested_year_max}
                budgetMinor={file.requested_budget_minor}
                budgetCurrency={file.requested_budget_currency}
                country={file.purchase_country}
                countryLabelText="Pays d'achat"
              />
              {file.customer_notes ? (
                <p className="text-sm whitespace-pre-line">{file.customer_notes}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Documents</CardTitle>
            </CardHeader>
            <CardContent>
              {file.documents.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucun document pour le moment.</p>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {file.documents.map((d) => (
                    <li key={d.id}>
                      <a
                        href={`/documents/importations/${d.id}`}
                        target="_blank"
                        rel="noopener"
                        className="font-medium underline underline-offset-4"
                      >
                        {d.title}
                      </a>
                      <span className="text-muted-foreground text-xs">
                        {" "}
                        · {d.document_type} · {formatDate(d.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Historique</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="grid gap-3 text-sm">
                {file.history.map((h) => (
                  <li key={h.id} className="grid gap-0.5">
                    <p className="font-medium">{importStatusLabels[h.new_status]}</p>
                    <p className="text-muted-foreground text-xs">{formatDateTime(h.changed_at)}</p>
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
