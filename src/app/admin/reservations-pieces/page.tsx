import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { PartReservationStatusBadge } from "@/components/parts/part-reservation-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requirePermission } from "@/features/auth/session";
import {
  PART_RESERVATION_STATUSES,
  partFulfilmentLabels,
  partReservationStatusLabels,
} from "@/features/parts/reservation-labels";
import {
  PART_RESERVATIONS_PAGE_SIZE,
  listPartReservations,
} from "@/features/parts/reservation-queries";
import { partReservationListSchema } from "@/schemas/part-reservation";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Réservations de pièces" };

/** FA-256 : réservations de pièces, de la plus récente à la plus ancienne. */
export default async function PartReservationsPage({
  searchParams,
}: PageProps<"/admin/reservations-pieces">) {
  await requirePermission("/admin/reservations-pieces", "reservations", "read");
  const filters = partReservationListSchema.parse(await searchParams);
  const { rows, total } = await listPartReservations(filters);
  const pages = Math.max(1, Math.ceil(total / PART_RESERVATIONS_PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Réservations de pièces"
        description={`${total} réservation${total > 1 ? "s" : ""} · sans acompte, stock déduit à la confirmation`}
      />

      <form method="get" className="mb-6 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Référence de la réservation
        </label>
        <Input id="q" name="q" defaultValue={filters.q} placeholder="RPD-…" className="max-w-xs" />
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
          {PART_RESERVATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {partReservationStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/reservations-pieces">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucune réservation de pièce ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/admin/reservations-pieces/${r.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {r.reference} · {r.part?.name ?? "Pièce"} × {r.quantity}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {r.customer
                      ? `${r.customer.first_name} ${r.customer.last_name} · ${r.customer.phone_e164}`
                      : "—"}
                    {` · ${partFulfilmentLabels[r.fulfilment]}`}
                    {` · ${formatDate(r.created_at)}`}
                  </p>
                </div>
                <PartReservationStatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/reservations-pieces"
        params={filters}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
