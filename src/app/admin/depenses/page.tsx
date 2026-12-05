import type { Metadata } from "next";
import Link from "next/link";

import { CancelExpenseButton, ExpenseForm } from "@/components/admin/expenses/expense-forms";
import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { totalsByCurrency } from "@/features/expenses/labels";
import {
  EXPENSES_PAGE_SIZE,
  listExpenseCategories,
  listExpenses,
} from "@/features/expenses/queries";
import { listCurrencies, listExchangeRates } from "@/features/imports/reference-queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { EXPENSE_SUGGESTIONS, expenseListSchema } from "@/schemas/expense";
import { formatDate, todayInDakar } from "@/utils/dates";

export const metadata: Metadata = { title: "Dépenses" };

/** FA-181, FA-129 : dépenses générales, totaux par devise, saisie et annulation motivée. */
export default async function ExpensesPage({ searchParams }: PageProps<"/admin/depenses">) {
  const user = await requirePermission("/admin/depenses", "expenses", "read");
  const filters = expenseListSchema.parse(await searchParams);
  const canEdit = can(user.role, "expenses", "full");
  const [{ rows, total, amounts }, categories, currencies, rates] = await Promise.all([
    listExpenses(filters),
    listExpenseCategories(),
    canEdit ? listCurrencies() : Promise.resolve([]),
    canEdit ? listExchangeRates() : Promise.resolve([]),
  ]);
  const pages = Math.max(1, Math.ceil(total / EXPENSES_PAGE_SIZE));
  const totals = [...totalsByCurrency(amounts)];
  const suggestions = [...new Set([...EXPENSE_SUGGESTIONS, ...categories])];

  return (
    <>
      <PageHeader
        title="Dépenses"
        description="Dépenses générales de l'entreprise. Les dépenses d'importation se saisissent dans chaque dossier."
      />

      {canEdit ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Nouvelle dépense</CardTitle>
          </CardHeader>
          <CardContent>
            <ExpenseForm
              currencies={currencies.filter((c) => c.isActive).map((c) => c.code)}
              rates={rates}
              categories={suggestions}
              today={todayInDakar()}
            />
          </CardContent>
        </Card>
      ) : null}

      <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="mois">
          Mois
        </label>
        <Input id="mois" name="mois" type="month" defaultValue={filters.mois} className="w-44" />
        <label className="sr-only" htmlFor="categorie">
          Catégorie
        </label>
        <NativeSelect
          id="categorie"
          name="categorie"
          defaultValue={filters.categorie ?? ""}
          className="w-56"
        >
          <option value="">Catégorie : toutes</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="annulees"
            value="1"
            defaultChecked={filters.annulees}
            className="accent-brand-gold size-4"
          />
          Afficher les dépenses annulées
        </label>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/depenses">Réinitialiser</Link>
        </Button>
      </form>

      <section aria-label="Totaux par devise" className="mb-4 flex flex-wrap gap-3">
        {totals.length === 0 ? (
          <p className="text-muted-foreground text-sm">Aucune dépense sur cette sélection.</p>
        ) : (
          totals.map(([code, sum]) => (
            <p key={code} className="rounded-lg border bg-white px-4 py-2 text-sm tabular-nums">
              Total {code} : <span className="font-semibold">{formatPaymentAmount(sum, code)}</span>
            </p>
          ))
        )}
      </section>

      {rows.length === 0 ? null : (
        <ul className="grid gap-2">
          {rows.map((e) => (
            <li
              key={e.id}
              className="grid gap-2 rounded-xl border bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-start"
            >
              <div className="min-w-0 text-sm">
                <p className="font-semibold">
                  {e.category} · {formatPaymentAmount(Number(e.amount_minor), e.currency_code)}
                  {e.converted_amount_minor !== null && e.converted_currency_code
                    ? ` (${formatPaymentAmount(Number(e.converted_amount_minor), e.converted_currency_code)})`
                    : ""}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatDate(e.incurred_on)} · saisie par {e.author?.full_name ?? "—"}
                  {e.vehicle ? (
                    <>
                      {" · "}
                      <Link
                        href={`/admin/vehicules/${e.vehicle.id}`}
                        className="underline underline-offset-4"
                      >
                        {e.vehicle.reference}
                      </Link>
                    </>
                  ) : null}
                  {e.proof_path ? (
                    <>
                      {" · "}
                      <a
                        href={`/admin/depenses/justificatifs/${e.id}`}
                        target="_blank"
                        rel="noopener"
                        className="underline underline-offset-4"
                      >
                        justificatif
                      </a>
                    </>
                  ) : null}
                </p>
                {e.description ? <p className="mt-1">{e.description}</p> : null}
                {e.cancelled_at ? (
                  <p className="mt-1 text-xs text-red-900">
                    Annulée le {formatDate(e.cancelled_at)} : {e.cancel_reason}
                  </p>
                ) : null}
              </div>
              {e.cancelled_at ? (
                <Badge variant="outline" className="border-zinc-500/40 bg-zinc-100 text-zinc-700">
                  Annulée
                </Badge>
              ) : canEdit ? (
                <CancelExpenseButton expenseId={e.id} />
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/depenses"
        params={{ ...filters, annulees: filters.annulees ? "1" : undefined }}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
