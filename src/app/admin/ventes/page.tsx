import { Plus, Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { SalePaymentBadge, SaleStatusBadge } from "@/components/sales/sale-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import {
  SALE_STATUSES,
  remainingMinor,
  salePaymentState,
  saleStatusLabels,
} from "@/features/sales/labels";
import { SALES_PAGE_SIZE, listSales } from "@/features/sales/queries";
import { saleListSchema } from "@/schemas/sale";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Ventes" };

/** FA-115, FA-118 à FA-120 : ventes, reste à payer et statut du paiement. */
export default async function SalesPage({ searchParams }: PageProps<"/admin/ventes">) {
  const user = await requirePermission("/admin/ventes", "sales", "read");
  const filters = saleListSchema.parse(await searchParams);
  const { rows, total } = await listSales(filters);
  const pages = Math.max(1, Math.ceil(total / SALES_PAGE_SIZE));

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader title="Ventes" description={`${total} vente${total > 1 ? "s" : ""}`} />
        <div className="flex flex-wrap gap-2">
          {can(user.role, "administration", "full") ? (
            <Button variant="outline" asChild>
              <Link href="/admin/ventes/parametres">
                <Settings aria-hidden="true" /> Facturation
              </Link>
            </Button>
          ) : null}
          {can(user.role, "sales", "create") ? (
            <Button asChild>
              <Link href="/admin/ventes/nouveau">
                <Plus aria-hidden="true" /> Nouvelle vente
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <form method="get" className="mb-6 flex flex-wrap items-center gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Référence de vente, de client ou de véhicule
        </label>
        <Input
          id="q"
          name="q"
          defaultValue={filters.q}
          placeholder="VTE-…, CLI-…, VEH-…"
          className="max-w-xs"
        />
        <label className="sr-only" htmlFor="statut">
          Statut
        </label>
        <NativeSelect
          id="statut"
          name="statut"
          defaultValue={filters.statut ?? ""}
          className="w-48"
        >
          <option value="">Statut : tous</option>
          {SALE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {saleStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/ventes">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucune vente ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((s) => {
            const left = remainingMinor(s.sale_price_minor, s.paid_minor);
            return (
              <li key={s.id}>
                <Link
                  href={`/admin/ventes/${s.id}`}
                  className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {s.reference} · {s.vehicle_label ?? s.vehicle_reference}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {s.customer_name} ({s.customer_reference}) · {formatDate(s.sale_date)} ·{" "}
                      {formatPaymentAmount(s.sale_price_minor, s.currency_code)}
                      {s.status !== "cancelled" && left > 0n
                        ? ` · reste ${formatPaymentAmount(left, s.currency_code)}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.status !== "cancelled" ? (
                      <SalePaymentBadge
                        state={salePaymentState(s.sale_price_minor, s.paid_minor)}
                      />
                    ) : null}
                    <SaleStatusBadge status={s.status} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <ListPagination basePath="/admin/ventes" params={filters} page={filters.page} pages={pages} />
    </>
  );
}
