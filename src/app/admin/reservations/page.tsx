import { Plus, Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { formatPaymentAmount } from "@/features/payments/format";
import { RESERVATION_STATUSES, reservationStatusLabels } from "@/features/reservations/labels";
import { RESERVATIONS_PAGE_SIZE, listReservations } from "@/features/reservations/queries";
import { reservationListSchema } from "@/schemas/reservation";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Réservations" };

/** FA-082, FA-087 : réservations, de la plus récente à la plus ancienne. */
export default async function ReservationsPage({ searchParams }: PageProps<"/admin/reservations">) {
  const user = await requirePermission("/admin/reservations", "reservations", "read");
  const filters = reservationListSchema.parse(await searchParams);
  const { rows, total } = await listReservations(filters);
  const pages = Math.max(1, Math.ceil(total / RESERVATIONS_PAGE_SIZE));
  const canWrite = can(user.role, "reservations", "full");

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title="Réservations"
          description={`${total} réservation${total > 1 ? "s" : ""}`}
        />
        <div className="flex flex-wrap gap-2">
          {can(user.role, "administration", "full") ? (
            <Button variant="outline" asChild>
              <Link href="/admin/reservations/parametres">
                <Settings aria-hidden="true" /> Paramètres
              </Link>
            </Button>
          ) : null}
          {canWrite ? (
            <Button asChild>
              <Link href="/admin/reservations/nouveau">
                <Plus aria-hidden="true" /> Nouvelle réservation
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <form method="get" className="mb-6 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Référence de la réservation ou du véhicule
        </label>
        <Input
          id="q"
          name="q"
          defaultValue={filters.q}
          placeholder="RES-… ou VEH-…"
          className="max-w-xs"
        />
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
          {RESERVATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {reservationStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/reservations">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucune réservation ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/admin/reservations/${r.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {r.reference} · {r.vehicle_label ?? "Véhicule"}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {r.customer
                      ? `${r.customer.first_name} ${r.customer.last_name} · ${r.customer.phone_e164}`
                      : "—"}
                    {` · acompte ${formatPaymentAmount(r.deposit_amount_minor, r.currency_code)}`}
                    {` · ${formatDate(r.created_at)}`}
                  </p>
                </div>
                <ReservationStatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/reservations"
        params={filters}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
