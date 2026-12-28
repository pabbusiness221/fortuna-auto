import { Plus, Settings, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { ImportStatusBadge } from "@/components/imports/import-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { IMPORT_STATUSES, importStatusLabels } from "@/features/imports/labels";
import { IMPORTS_PAGE_SIZE, listImports } from "@/features/imports/queries";
import { countryLabel } from "@/features/vehicles/countries";
import { importListSchema } from "@/schemas/import";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Importations" };

/** FA-096, FA-100 : dossiers d'importation, les dossiers en cours d'abord. */
export default async function ImportsPage({ searchParams }: PageProps<"/admin/importations">) {
  const user = await requirePermission("/admin/importations", "imports", "read");
  const filters = importListSchema.parse(await searchParams);
  const { rows, total } = await listImports(filters);
  const pages = Math.max(1, Math.ceil(total / IMPORTS_PAGE_SIZE));
  const canWrite = can(user.role, "imports", "full");
  const canSuppliers = canWrite || can(user.role, "vehicle_costs", "full");

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader title="Importations" description={`${total} dossier${total > 1 ? "s" : ""}`} />
        <div className="flex flex-wrap gap-2">
          {canSuppliers ? (
            <Button variant="outline" asChild>
              <Link href="/admin/importations/fournisseurs">
                <Truck aria-hidden="true" /> Fournisseurs
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link href="/admin/importations/parametres">
              <Settings aria-hidden="true" /> Paramètres
            </Link>
          </Button>
          {canWrite ? (
            <Button asChild>
              <Link href="/admin/importations/nouveau">
                <Plus aria-hidden="true" /> Nouveau dossier
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <form method="get" className="mb-6 flex flex-wrap items-center gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Référence du dossier
        </label>
        <Input id="q" name="q" defaultValue={filters.q} placeholder="IMP-…" className="max-w-xs" />
        <label className="sr-only" htmlFor="statut">
          Étape
        </label>
        <NativeSelect
          id="statut"
          name="statut"
          defaultValue={filters.statut ?? ""}
          className="w-60"
        >
          <option value="">Étape : toutes</option>
          {IMPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {importStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <label className="sr-only" htmlFor="ouverts">
          Dossiers
        </label>
        <NativeSelect
          id="ouverts"
          name="ouverts"
          defaultValue={filters.ouverts ? "1" : "0"}
          className="w-44"
        >
          <option value="1">En cours</option>
          <option value="0">Tous les dossiers</option>
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/importations">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucun dossier ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/admin/importations/${r.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {r.reference} ·{" "}
                    {[r.requested_brand, r.requested_model].filter(Boolean).join(" ") ||
                      "Véhicule à définir"}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {r.customer
                      ? `${r.customer.first_name} ${r.customer.last_name}`
                      : "Sans client"}
                    {r.purchase_country ? ` · ${countryLabel(r.purchase_country)}` : ""}
                    {r.vehicle ? ` · ${r.vehicle.reference}` : ""}
                    {` · mis à jour le ${formatDate(r.updated_at)}`}
                  </p>
                </div>
                <ImportStatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/importations"
        params={{ ...filters, ouverts: filters.ouverts ? undefined : "0" }}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
