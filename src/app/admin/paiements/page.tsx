import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentStatusBadge } from "@/components/admin/payments/payment-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requirePermission } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import {
  PAYMENT_STATUSES,
  paymentMethodLabels,
  paymentStatusLabels,
} from "@/features/payments/labels";
import { PAYMENTS_PAGE_SIZE, listPayments } from "@/features/payments/queries";
import { paymentListSchema } from "@/schemas/payment";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Paiements" };

/** FA-192 : paiements manuels, du plus récent au plus ancien, filtrables par statut. */
export default async function PaymentsPage({ searchParams }: PageProps<"/admin/paiements">) {
  await requirePermission("/admin/paiements", "payments_record", "read");
  const filters = paymentListSchema.parse(await searchParams);
  const { rows, total } = await listPayments(filters);
  const pages = Math.max(1, Math.ceil(total / PAYMENTS_PAGE_SIZE));

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader title="Paiements" description={`${total} paiement${total > 1 ? "s" : ""}`} />
        <Button asChild>
          <Link href="/admin/paiements/nouveau">
            <Plus aria-hidden="true" /> Enregistrer un paiement
          </Link>
        </Button>
      </div>

      <form method="get" className="mb-6 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Référence du paiement
        </label>
        <Input id="q" name="q" defaultValue={filters.q} placeholder="PAY-…" className="max-w-xs" />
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
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {paymentStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/paiements">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucun paiement ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((p) => {
            const operation = p.reservation ?? p.sale;
            return (
              <li key={p.id}>
                <Link
                  href={`/admin/paiements/${p.id}`}
                  className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {p.reference} · {formatPaymentAmount(p.amount_minor, p.currency_code)}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {operation?.reference ?? "—"}
                      {operation?.customer
                        ? ` · ${operation.customer.first_name} ${operation.customer.last_name}`
                        : ""}
                      {` · ${paymentMethodLabels[p.method]} · ${formatDate(p.paid_at)}`}
                    </p>
                  </div>
                  <PaymentStatusBadge status={p.status} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <ListPagination
        basePath="/admin/paiements"
        params={filters}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
