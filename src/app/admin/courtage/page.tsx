import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { BrokerageStatusBadge } from "@/components/brokerage/brokerage-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { BROKERAGE_STATUSES, brokerageStatusLabels } from "@/features/brokerage/labels";
import { BROKERAGE_PAGE_SIZE, listBrokerageRequests } from "@/features/brokerage/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { brokerageListSchema } from "@/schemas/brokerage";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Courtage" };

/** FA-091, FA-092 : demandes de courtage, filtrées par statut ou par responsable. */
export default async function BrokeragePage({ searchParams }: PageProps<"/admin/courtage">) {
  const user = await requirePermission("/admin/courtage", "brokerage", "read");
  const filters = brokerageListSchema.parse(await searchParams);
  const { rows, total } = await listBrokerageRequests(filters, user.id);
  const pages = Math.max(1, Math.ceil(total / BROKERAGE_PAGE_SIZE));

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Courtage" description={`${total} demande${total > 1 ? "s" : ""}`} />
        {can(user.role, "brokerage", "full") ? (
          <Button asChild>
            <Link href="/admin/courtage/nouveau">
              <Plus aria-hidden="true" /> Nouvelle demande
            </Link>
          </Button>
        ) : null}
      </div>

      <form method="get" className="mb-6 flex flex-wrap items-center gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Référence de la demande
        </label>
        <Input id="q" name="q" defaultValue={filters.q} placeholder="CRT-…" className="max-w-xs" />
        <label className="sr-only" htmlFor="statut">
          Statut
        </label>
        <NativeSelect
          id="statut"
          name="statut"
          defaultValue={filters.statut ?? ""}
          className="w-52"
        >
          <option value="">Statut : tous</option>
          {BROKERAGE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {brokerageStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="moi"
            value="1"
            defaultChecked={filters.moi}
            className="accent-brand-gold size-4"
          />
          Mes demandes
        </label>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/courtage">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucune demande ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/admin/courtage/${r.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {r.reference} ·{" "}
                    {[r.brand, r.model].filter(Boolean).join(" ") || "Recherche libre"}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {r.customer ? `${r.customer.first_name} ${r.customer.last_name}` : "—"}
                    {r.budget_minor !== null && r.budget_currency
                      ? ` · budget ${formatPaymentAmount(r.budget_minor, r.budget_currency)}`
                      : ""}
                    {` · ${formatDate(r.created_at)}`}
                  </p>
                </div>
                <BrokerageStatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/courtage"
        params={{ ...filters, moi: filters.moi ? "1" : undefined }}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
