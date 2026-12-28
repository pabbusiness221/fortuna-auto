import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  DocumentUploadForm,
  DocumentVisibilityToggle,
  ExpenseForm,
  FinancialsForm,
  ImportForm,
  ImportStatusPanel,
} from "@/components/admin/imports/import-forms";
import { PageHeader } from "@/components/admin/page-header";
import { CriteriaList } from "@/components/brokerage/criteria-list";
import { ImportStatusBadge } from "@/components/imports/import-status-badge";
import { ImportTimeline } from "@/components/imports/import-timeline";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { computeImportCosts } from "@/features/imports/costs";
import {
  EXPENSE_CATEGORIES,
  expenseCategoryLabels,
  importStatusLabels,
  isImportOpen,
  nextImportStatuses,
} from "@/features/imports/labels";
import { getImport } from "@/features/imports/queries";
import {
  listCurrencies,
  listExchangeRates,
  listImportRules,
  listOriginCountries,
  listSuppliers,
} from "@/features/imports/reference-queries";
import { ageLimitExceeded, rulesInForce, ruleValueLabel } from "@/features/imports/rules";
import { formatPercentBp } from "@/features/brokerage/commission";
import { formatDate, formatDateTime, todayInDakar } from "@/utils/dates";
import { formatMoney, minorToDecimalString } from "@/utils/money";

export const metadata: Metadata = { title: "Dossier d'importation" };

/**
 * FA-096 à FA-106, FA-189, FA-190 : dossier d'importation. Les coûts (achat, dépenses, marge)
 * ne sont lus qu'avec le droit « coûts » ; le client ne voit que les étapes et ses documents.
 */
export default async function ImportDetailPage({ params }: PageProps<"/admin/importations/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/importations/${id}`, "imports", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const canWrite = can(user.role, "imports", "full");
  const canReadCosts = can(user.role, "vehicle_costs", "read");
  const canEditCosts = can(user.role, "vehicle_costs", "full");

  const [file, currencies, rules, countries] = await Promise.all([
    getImport(id, { staff: true, costs: canReadCosts }),
    listCurrencies(),
    listImportRules(),
    listOriginCountries(),
  ]);
  if (!file) notFound();
  const [suppliers, rates] = canEditCosts
    ? await Promise.all([listSuppliers(), listExchangeRates()])
    : [[], []];

  const today = todayInDakar();
  const open = isImportOpen(file.status);
  const decimals = new Map(currencies.map((c) => [c.code, c.decimals]));
  const money = (minor: number | bigint, code: string) =>
    formatMoney(minor, { code, decimals: decimals.get(code) ?? 0 });
  const decimalOf = (minor: number | null, code: string | null) =>
    minor !== null && code ? minorToDecimalString(minor, decimals.get(code) ?? 0) : "";

  const ageLimit = ageLimitExceeded(rules, today, file.requested_year_min);
  const inForce = rulesInForce(rules, today);
  const options = canWrite
    ? nextImportStatuses(file.status, { hasVehicle: !!file.vehicle, hasCustomer: !!file.customer })
    : [];

  const f = file.financials;
  const ref = f?.reference_currency ?? "XOF";
  const costs = f
    ? computeImportCosts({
        referenceCurrency: ref,
        purchase: {
          amountMinor: f.purchase_price_minor,
          currency: f.purchase_currency_code,
          convertedMinor: f.purchase_converted_minor,
        },
        expenses: file.expenses.map((e) => ({
          category: e.category,
          amountMinor: e.amount_minor,
          currency: e.currency_code,
          convertedMinor: e.converted_amount_minor,
        })),
        proposedMinor: f.proposed_price_minor,
      })
    : null;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/importations" className="underline underline-offset-4">
          ← Importations
        </Link>
      </p>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title={`Dossier ${file.reference}`}
          description={`Ouvert le ${formatDate(file.created_at)}${file.brokerage ? ` · issu de la demande ${file.brokerage.reference}` : ""}`}
        />
        <ImportStatusBadge status={file.status} />
      </div>

      {ageLimit !== null ? (
        <p
          role="alert"
          className="mb-6 rounded-md border border-amber-600/40 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          Attention : l&apos;année minimale recherchée ({file.requested_year_min}) dépasse
          l&apos;âge maximal d&apos;importation en vigueur ({ageLimit} ans). Vérifiez la règle avant
          d&apos;acheter.
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Dossier</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <p className="text-sm">
                Client :{" "}
                {file.customer ? (
                  <Link
                    href={`/admin/clients/${file.customer.id}`}
                    className="font-medium underline"
                  >
                    {file.customer.reference} · {file.customer.first_name} {file.customer.last_name}
                  </Link>
                ) : (
                  "non défini"
                )}
                {file.vehicle ? (
                  <>
                    {" "}
                    · véhicule{" "}
                    <Link
                      href={`/admin/vehicules/${file.vehicle.id}`}
                      className="font-medium underline"
                    >
                      {file.vehicle.reference}
                    </Link>
                  </>
                ) : null}
                {file.brokerage ? (
                  <>
                    {" "}
                    · courtage{" "}
                    <Link
                      href={`/admin/courtage/${file.brokerage.id}`}
                      className="font-medium underline"
                    >
                      {file.brokerage.reference}
                    </Link>
                  </>
                ) : null}
              </p>
              {canWrite && open ? (
                <ImportForm
                  importId={file.id}
                  defaults={{
                    customerReference: file.customer?.reference ?? "",
                    vehicleReference: file.vehicle?.reference ?? "",
                    brand: file.requested_brand ?? "",
                    model: file.requested_model ?? "",
                    yearMin: file.requested_year_min?.toString() ?? "",
                    yearMax: file.requested_year_max?.toString() ?? "",
                    budget: decimalOf(file.requested_budget_minor, file.requested_budget_currency),
                    budgetCurrency: file.requested_budget_currency ?? "XOF",
                    purchaseCountry: file.purchase_country ?? "",
                    customerNotes: file.customer_notes ?? "",
                  }}
                  countries={countries}
                  currencies={currencies}
                />
              ) : (
                <>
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
                </>
              )}
            </CardContent>
          </Card>

          {canReadCosts ? (
            <Card>
              <CardHeader>
                <CardTitle>Coûts et marge ({ref})</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-5">
                {costs ? (
                  <dl className="grid gap-2 text-sm sm:grid-cols-[1fr_auto] sm:gap-x-6">
                    <dt className="text-muted-foreground">
                      Prix d&apos;achat
                      {f?.purchase_price_minor !== null &&
                      f?.purchase_currency_code &&
                      f.purchase_currency_code !== ref
                        ? ` (${money(f.purchase_price_minor, f.purchase_currency_code)}${f.rate ? `, 1 ${f.rate.base_currency} = ${f.rate.rate} ${f.rate.quote_currency} au ${f.rate.rate_date}` : ", sans taux"})`
                        : ""}
                    </dt>
                    <dd className="text-right">
                      {costs.purchaseMinor !== null ? money(costs.purchaseMinor, ref) : "—"}
                    </dd>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <div key={c} className="contents">
                        <dt className="text-muted-foreground">{expenseCategoryLabels[c]}</dt>
                        <dd className="text-right">{money(costs.byCategory[c], ref)}</dd>
                      </div>
                    ))}
                    <dt className="font-semibold">
                      Coût de revient{costs.complete ? "" : " (incomplet)"}
                    </dt>
                    <dd className="text-right font-semibold">{money(costs.totalMinor, ref)}</dd>
                    <dt className="text-muted-foreground">Prix proposé au client</dt>
                    <dd className="text-right">
                      {f?.proposed_price_minor !== null && f?.proposed_price_minor !== undefined
                        ? money(f.proposed_price_minor, ref)
                        : "—"}
                    </dd>
                    <dt className="font-semibold">Marge estimée</dt>
                    <dd className="text-right font-semibold">
                      {costs.marginMinor !== null ? money(costs.marginMinor, ref) : "—"}
                      {costs.marginRateBp !== null
                        ? ` (${formatPercentBp(costs.marginRateBp)})`
                        : ""}
                    </dd>
                  </dl>
                ) : null}
                {costs && costs.unconverted > 0 ? (
                  <p className="text-sm text-amber-900">
                    {costs.unconverted} montant{costs.unconverted > 1 ? "s" : ""} saisi
                    {costs.unconverted > 1 ? "s" : ""} dans une autre devise sans taux : non compté
                    {costs.unconverted > 1 ? "s" : ""} dans le total.
                  </p>
                ) : null}
                {canEditCosts && f ? (
                  <FinancialsForm
                    importId={file.id}
                    defaults={{
                      supplierId: f.supplier_id ?? "",
                      referenceCurrency: f.reference_currency,
                      purchaseAmount: decimalOf(f.purchase_price_minor, f.purchase_currency_code),
                      purchaseCurrency: f.purchase_currency_code ?? "",
                      purchaseRateId: f.purchase_exchange_rate_id ?? "",
                      proposedAmount: decimalOf(f.proposed_price_minor, ref),
                    }}
                    suppliers={suppliers}
                    currencies={currencies}
                    rates={rates}
                  />
                ) : f?.supplier ? (
                  <p className="text-sm">Fournisseur : {f.supplier.name}</p>
                ) : null}

                <h3 className="font-semibold">Dépenses ({file.expenses.length})</h3>
                {file.expenses.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Aucune dépense.</p>
                ) : (
                  <ul className="divide-y text-sm">
                    {file.expenses.map((e) => (
                      <li key={e.id} className="flex items-start justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <p className="font-medium">{expenseCategoryLabels[e.category]}</p>
                          <p className="text-muted-foreground text-xs">
                            {formatDate(e.incurred_on)}
                            {e.description ? ` · ${e.description}` : ""}
                            {e.rate
                              ? ` · 1 ${e.rate.base_currency} = ${e.rate.rate} ${e.rate.quote_currency}`
                              : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p>{money(e.amount_minor, e.currency_code)}</p>
                          {e.currency_code !== ref ? (
                            <p className="text-muted-foreground text-xs">
                              {e.converted_amount_minor !== null && e.converted_currency_code
                                ? money(e.converted_amount_minor, e.converted_currency_code)
                                : "non converti"}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {canEditCosts && open ? (
                  <ExpenseForm
                    importId={file.id}
                    currencies={currencies}
                    rates={rates}
                    today={today}
                  />
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Documents ({file.documents.length})</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {file.documents.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucun document.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {file.documents.map((d) => (
                    <li
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div className="min-w-0">
                        <a
                          href={`/documents/importations/${d.id}`}
                          target="_blank"
                          rel="noopener"
                          className="font-medium underline underline-offset-4"
                        >
                          {d.title}
                        </a>
                        <p className="text-muted-foreground text-xs">
                          {d.document_type} · {formatDate(d.created_at)} ·{" "}
                          {d.is_customer_visible ? "visible du client" : "interne"}
                        </p>
                      </div>
                      {canWrite ? (
                        <DocumentVisibilityToggle
                          importId={file.id}
                          documentId={d.id}
                          visible={d.is_customer_visible}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {canWrite && open ? <DocumentUploadForm importId={file.id} /> : null}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          {canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>Étape</CardTitle>
              </CardHeader>
              <CardContent>
                <ImportStatusPanel importId={file.id} options={options} />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Suivi</CardTitle>
            </CardHeader>
            <CardContent>
              <ImportTimeline status={file.status} history={file.history} />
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

          <Card>
            <CardHeader>
              <CardTitle>Règles d&apos;importation en vigueur</CardTitle>
            </CardHeader>
            <CardContent>
              {inForce.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Aucune règle renseignée. Ajoutez les règles officielles dans les paramètres.
                </p>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {inForce.map((r) => (
                    <li key={r.id}>
                      <span className="font-medium">{r.label}</span> : {ruleValueLabel(r.value)}
                      <span className="text-muted-foreground block text-xs">
                        Source : {r.source}
                        {r.verified_on ? ` · vérifiée le ${formatDate(r.verified_on)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
