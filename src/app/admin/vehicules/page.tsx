import { Plus, Star } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { CommercialStatusBadge } from "@/components/vehicles/commercial-status-badge";
import { Price } from "@/components/vehicles/price";
import { PublicationStatusBadge } from "@/components/vehicles/publication-status-badge";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { vehicleImageUrl } from "@/features/vehicles/images";
import { VEHICLES_PAGE_SIZE, getReferenceData, listVehicles } from "@/features/vehicles/queries";
import {
  COMMERCIAL_STATUSES,
  PUBLICATION_STATUSES,
  commercialStatusLabels,
  publicationStatusLabels,
} from "@/features/vehicles/status";
import { vehicleListFiltersSchema, type VehicleListFilters } from "@/schemas/vehicle";
import { SALE_CURRENCIES } from "@/utils/money";

export const metadata: Metadata = { title: "Véhicules" };

/** FA-054 à FA-065 : stock, filtres et accès aux fiches. */
export default async function VehiclesPage({ searchParams }: PageProps<"/admin/vehicules">) {
  const user = await requirePermission("/admin/vehicules", "vehicles", "read");
  const filters = vehicleListFiltersSchema.parse(await searchParams);
  const [{ rows, total }, { brands }] = await Promise.all([
    listVehicles(filters),
    getReferenceData(false),
  ]);
  const canEdit = can(user.role, "vehicles", "full");
  const pages = Math.max(1, Math.ceil(total / VEHICLES_PAGE_SIZE));

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Véhicules" description={`${total} véhicule${total > 1 ? "s" : ""}`} />
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/vehicules/referentiels">Marques et catégories</Link>
            </Button>
            <Button asChild>
              <Link href="/admin/vehicules/nouveau">
                <Plus aria-hidden="true" /> Ajouter un véhicule
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      <form method="get" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="search">
        <label className="sr-only" htmlFor="q">
          Rechercher
        </label>
        <Input
          id="q"
          name="q"
          defaultValue={filters.q}
          placeholder="Référence, marque, modèle…"
          className="lg:col-span-2"
        />
        <FilterSelect name="publication" label="Publication" value={filters.publication}>
          {PUBLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {publicationStatusLabels[s]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="commercial" label="Statut commercial" value={filters.commercial}>
          {COMMERCIAL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {commercialStatusLabels[s]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect name="brand" label="Marque" value={filters.brand}>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </FilterSelect>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
          <Button type="submit" variant="secondary">
            Filtrer
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/admin/vehicules">Réinitialiser</Link>
          </Button>
        </div>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucun véhicule ne correspond à ces critères.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {rows.map((v) => (
            <li key={v.id}>
              <Link
                href={`/admin/vehicules/${v.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 flex gap-4 rounded-xl border bg-white p-3 outline-none focus-visible:ring-[3px]"
              >
                <Image
                  src={vehicleImageUrl(v.cover_image_path)}
                  alt=""
                  width={112}
                  height={80}
                  unoptimized
                  className="bg-muted h-20 w-28 shrink-0 rounded-md object-cover"
                />
                <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate font-semibold">
                      {v.is_featured ? (
                        <Star
                          aria-label="En vedette"
                          className="fill-brand-gold text-brand-gold size-4"
                        />
                      ) : null}
                      {v.brand_name} {v.model_name} {v.version ?? ""}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {v.reference} · {v.year} · {v.image_count} photo{v.image_count > 1 ? "s" : ""}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <PublicationStatusBadge status={v.publication_status} />
                      <CommercialStatusBadge status={v.commercial_status} />
                    </div>
                  </div>
                  <Price
                    amountMinor={v.price_minor}
                    currency={SALE_CURRENCIES[v.currency_code]}
                    className="text-base"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? <Pagination filters={filters} pages={pages} /> : null}
    </>
  );
}

function FilterSelect({
  name,
  label,
  value,
  children,
}: {
  name: string;
  label: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <label className="sr-only" htmlFor={`filtre-${name}`}>
        {label}
      </label>
      <NativeSelect id={`filtre-${name}`} name={name} defaultValue={value ?? ""}>
        <option value="">{label} : tous</option>
        {children}
      </NativeSelect>
    </>
  );
}

function Pagination({ filters, pages }: { filters: VehicleListFilters; pages: number }) {
  const href = (page: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, page })) {
      if (value !== undefined && value !== "" && !(key === "page" && value === 1)) {
        params.set(key, String(value));
      }
    }
    const query = params.toString();
    return `/admin/vehicules${query ? `?${query}` : ""}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-4 text-sm">
      {filters.page > 1 ? (
        <Link href={href(filters.page - 1)} className="underline underline-offset-4">
          Précédent
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">
        Page {filters.page} sur {pages}
      </span>
      {filters.page < pages ? (
        <Link href={href(filters.page + 1)} className="underline underline-offset-4">
          Suivant
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
