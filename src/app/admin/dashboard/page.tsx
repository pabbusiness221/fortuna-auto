import type { Metadata } from "next";

import {
  AmountTile,
  DashboardSection,
  MonthlyRevenueChart,
  StatTile,
} from "@/components/admin/dashboard/dashboard-widgets";
import { PeriodFilter } from "@/components/admin/dashboard/period-filter";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS, can, canSeeCosts } from "@/features/auth/permissions";
import { requireStaff } from "@/features/auth/session";
import { EXPORT_LABELS, EXPORT_PERMISSIONS, EXPORT_TYPES } from "@/features/dashboard/csv";
import { monthlySeries } from "@/features/dashboard/figures";
import { resolvePeriod, periodQuery } from "@/features/dashboard/period";
import { getPartsStock } from "@/features/dashboard/parts-stock-queries";
import { getDashboardFigures, getMarginReport } from "@/features/dashboard/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatDate, todayInDakar } from "@/utils/dates";
import { formatNumber } from "@/utils/number";

export const metadata: Metadata = { title: "Tableau de bord" };

/** « 1 pièce », « 2 pièces » : accord du mot avec le nombre. */
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

const percent = (bp: number | null) =>
  bp === null ? "—" : `${formatNumber(bp / 100, { maximumFractionDigits: 1 })} %`;

/**
 * Tableau de bord (section 5, FA-125 à FA-132). Chaque bloc n'apparaît qu'avec la permission
 * correspondante ; la base filtre de son côté chaque comptage (RLS). Coûts et marges : rôles
 * autorisés seulement (FA-185).
 */
export default async function DashboardPage({ searchParams }: PageProps<"/admin/dashboard">) {
  const user = await requireStaff("/admin/dashboard");
  const period = resolvePeriod(await searchParams, todayInDakar());
  const role = user.role;
  const showCosts = canSeeCosts(role);
  const showParts = can(role, "vehicles");
  const [figures, margins, partsStock] = await Promise.all([
    getDashboardFigures(period),
    showCosts && can(role, "sales") ? getMarginReport(period) : Promise.resolve(null),
    showParts ? getPartsStock() : Promise.resolve(null),
  ]);
  const exports = EXPORT_TYPES.filter((t) => can(role, EXPORT_PERMISSIONS[t]));
  const query = periodQuery(period);

  return (
    <>
      <PageHeader
        title={`Bonjour${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`}
        description={`Connecté en tant que ${ROLE_LABELS[role]} · du ${formatDate(period.from)} au ${formatDate(period.to)}.`}
      />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <PeriodFilter period={period} />
        {exports.length > 0 ? (
          <div className="flex flex-wrap gap-2" aria-label="Exporter la période (Excel)">
            {exports.map((t) => (
              <Button key={t} variant="outline" size="sm" asChild>
                <a href={`/admin/exports/${t}?${query}`} download>
                  Exporter {EXPORT_LABELS[t].toLowerCase()} (Excel)
                </a>
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {period.corrected ? (
        <p
          role="status"
          className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm"
        >
          Dates invalides (ou période de plus de dix ans) : le mois en cours est affiché.
        </p>
      ) : null}

      {!figures ? (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm">
          Indicateurs momentanément indisponibles. Réessayez dans un instant.
        </p>
      ) : (
        <>
          {can(role, "vehicles") ? (
            <DashboardSection title="Stock">
              <StatTile
                label="Véhicules (hors archives)"
                value={figures.stock.total}
                href="/admin/vehicules"
              />
              <StatTile
                label="Disponibles"
                value={figures.stock.available}
                hint={`${figures.stock.published} publiés sur le site`}
              />
              <StatTile label="Réservés" value={figures.stock.reserved} />
              <StatTile label="Vendus" value={figures.stock.sold} />
              <StatTile label="En transit (importation)" value={figures.stock.inImport} />
              <StatTile label="Indisponibles" value={figures.stock.unavailable} />
            </DashboardSection>
          ) : null}

          {showParts ? (
            partsStock ? (
              <DashboardSection title="Stock des pièces détachées">
                <StatTile
                  label="Pièces (hors archives)"
                  value={partsStock.references}
                  hint={`${plural(partsStock.published, "publiée")} sur le site`}
                  href="/admin/pieces"
                />
                <StatTile
                  label="Unités en stock"
                  value={partsStock.units}
                  hint={`Réparties sur ${plural(partsStock.inStock, "pièce")}`}
                />
                <StatTile
                  label="Pièces sans stock"
                  value={partsStock.outOfStock}
                  hint={`${partsStock.onOrder} sur commande · ${plural(partsStock.soldOut, "épuisée")}`}
                />
                <StatTile
                  label="Unités réservées"
                  value={partsStock.reservedUnits}
                  hint="Réservations confirmées, à remettre au client"
                  href={can(role, "reservations") ? "/admin/reservations-pieces" : undefined}
                />
              </DashboardSection>
            ) : (
              <p
                role="alert"
                className="mb-8 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm"
              >
                Stock des pièces détachées momentanément indisponible. Réessayez dans un instant.
              </p>
            )
          ) : null}

          <DashboardSection title="Activité commerciale">
            {can(role, "reservations") ? (
              <>
                <StatTile
                  label="Réservations à traiter"
                  value={figures.reservations.pending}
                  hint="En attente, en vérification ou en attente de paiement"
                  href="/admin/reservations"
                />
                <StatTile
                  label="Réservations confirmées"
                  value={figures.reservations.confirmed}
                  hint={`${figures.reservations.created} reçues sur la période`}
                />
              </>
            ) : null}
            {can(role, "imports") ? (
              <StatTile
                label="Importations en cours"
                value={figures.importsInProgress}
                href="/admin/importations"
              />
            ) : null}
            {can(role, "brokerage") ? (
              <StatTile
                label="Demandes de courtage ouvertes"
                value={figures.brokerageOpen}
                href="/admin/courtage"
              />
            ) : null}
            {can(role, "customers") ? (
              <StatTile
                label="Nouveaux clients"
                value={figures.newCustomers}
                hint="Sur la période"
                href="/admin/clients"
              />
            ) : null}
            {can(role, "sales") ? (
              <StatTile
                label="Ventes finalisées"
                value={figures.sales.finalized}
                hint={`${figures.sales.drafts} vente(s) en cours`}
                href="/admin/ventes"
              />
            ) : null}
          </DashboardSection>

          {can(role, "sales") || can(role, "payments_record") || can(role, "expenses") ? (
            <DashboardSection title="Finances (par devise, jamais additionnées)">
              {can(role, "sales") ? (
                <AmountTile
                  label="Chiffre d'affaires"
                  amounts={figures.revenue}
                  hint="Ventes finalisées, à la date de vente"
                />
              ) : null}
              {can(role, "payments_record") ? (
                <>
                  <AmountTile
                    label="Acomptes reçus"
                    amounts={figures.deposits}
                    hint="Confirmés, nets des remboursements"
                  />
                  <AmountTile
                    label="Paiements en attente"
                    amounts={figures.pendingPayments.amounts}
                    hint={`${figures.pendingPayments.count} paiement(s) à confirmer`}
                  />
                </>
              ) : null}
              {can(role, "expenses") ? (
                <AmountTile
                  label="Dépenses générales"
                  amounts={figures.expenses}
                  hint="Hors dépenses annulées"
                />
              ) : null}
              {showCosts ? (
                <AmountTile label="Dépenses d'importation" amounts={figures.importExpenses} />
              ) : null}
            </DashboardSection>
          ) : null}

          {margins ? (
            <section aria-label="Marges estimées" className="mb-8">
              <h2 className="text-muted-foreground mb-3 text-xs font-bold tracking-[0.2em] uppercase">
                Coût de revient et marges estimées
              </h2>
              {margins.totals.length === 0 ? (
                <p className="text-muted-foreground rounded-xl border bg-white p-4 text-sm">
                  Aucune vente finalisée sur la période.
                </p>
              ) : (
                <div
                  className="overflow-x-auto rounded-xl border bg-white"
                  tabIndex={0}
                  role="region"
                  aria-label="Tableau des marges estimées"
                >
                  <table className="w-full text-left text-sm tabular-nums">
                    <thead>
                      <tr className="border-b">
                        <th scope="col" className="p-3">
                          Devise
                        </th>
                        <th scope="col" className="p-3 text-right">
                          Chiffre d&apos;affaires
                        </th>
                        <th scope="col" className="p-3 text-right">
                          Coût de revient
                        </th>
                        <th scope="col" className="p-3 text-right">
                          Marge
                        </th>
                        <th scope="col" className="p-3 text-right">
                          Taux
                        </th>
                        <th scope="col" className="p-3 text-right">
                          Ventes comptées
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {margins.totals.map((t) => (
                        <tr key={t.currency} className="border-b last:border-0">
                          <th scope="row" className="p-3">
                            {t.currency}
                          </th>
                          <td className="p-3 text-right">
                            {formatPaymentAmount(t.revenueMinor, t.currency)}
                          </td>
                          <td className="p-3 text-right">
                            {formatPaymentAmount(t.costMinor, t.currency)}
                          </td>
                          <td className="p-3 text-right font-semibold">
                            {formatPaymentAmount(t.marginMinor, t.currency)}
                          </td>
                          <td className="p-3 text-right">{percent(t.marginRateBp)}</td>
                          <td className="p-3 text-right">
                            {t.counted}
                            {t.incomplete > 0
                              ? ` (+ ${t.incomplete} incomplète${t.incomplete > 1 ? "s" : ""})`
                              : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-muted-foreground mt-2 text-xs">
                Estimation : prix d&apos;achat ou coût du dossier d&apos;importation au taux figé,
                plus les dépenses rattachées au véhicule. Une vente sans coût d&apos;achat connu ou
                non convertible est exclue des totaux.
                {margins.truncated
                  ? " Calcul limité aux 200 ventes les plus récentes : réduisez la période."
                  : ""}
              </p>
            </section>
          ) : null}

          {can(role, "sales") ? (
            <section aria-label="Chiffre d'affaires mensuel" className="mb-8">
              <h2 className="text-muted-foreground mb-3 text-xs font-bold tracking-[0.2em] uppercase">
                Évolution mensuelle
              </h2>
              <MonthlyRevenueChart
                series={monthlySeries(figures.monthlyRevenue, period.from, period.to)}
              />
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
