import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { PartAvailabilityBadge } from "@/components/parts/part-availability-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Price } from "@/components/vehicles/price";
import { PublicationStatusBadge } from "@/components/vehicles/publication-status-badge";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import {
  PARTS_PAGE_SIZE,
  getPartReferenceData,
  listSpareParts,
} from "@/features/parts/admin-queries";
import { partImageUrl } from "@/features/parts/images";
import { partAvailability } from "@/features/parts/labels";
import { PUBLICATION_STATUSES, publicationStatusLabels } from "@/features/vehicles/status";
import { sparePartListFiltersSchema } from "@/schemas/spare-part";
import { SALE_CURRENCIES } from "@/utils/money";

export const metadata: Metadata = { title: "Pièces détachées" };

/** FA-255 : catalogue des pièces détachées, stock et accès aux fiches. */
export default async function SparePartsPage({ searchParams }: PageProps<"/admin/pieces">) {
  const user = await requirePermission("/admin/pieces", "vehicles", "read");
  const filters = sparePartListFiltersSchema.parse(await searchParams);
  const [{ rows, total }, { categories }] = await Promise.all([
    listSpareParts(filters),
    getPartReferenceData(),
  ]);
  const canEdit = can(user.role, "vehicles", "full");
  const pages = Math.max(1, Math.ceil(total / PARTS_PAGE_SIZE));

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader
          title="Pièces détachées"
          description={`${total} pièce${total > 1 ? "s" : ""}`}
        />
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/pieces/categories">Catégories</Link>
            </Button>
            <Button asChild>
              <Link href="/admin/pieces/nouveau">
                <Plus aria-hidden="true" /> Ajouter une pièce
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      <form method="get" className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="search">
        <label className="sr-only" htmlFor="q">
          Rechercher
        </label>
        <Input
          id="q"
          name="q"
          defaultValue={filters.q}
          placeholder="Nom, référence, référence fabricant…"
          className="lg:col-span-2"
        />
        <label className="sr-only" htmlFor="filtre-publication">
          Publication
        </label>
        <NativeSelect
          id="filtre-publication"
          name="publication"
          defaultValue={filters.publication ?? ""}
        >
          <option value="">Publication : toutes</option>
          {PUBLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {publicationStatusLabels[s]}
            </option>
          ))}
        </NativeSelect>
        <label className="sr-only" htmlFor="filtre-categorie">
          Catégorie
        </label>
        <NativeSelect id="filtre-categorie" name="category" defaultValue={filters.category ?? ""}>
          <option value="">Catégorie : toutes</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
          <Button type="submit" variant="secondary">
            Filtrer
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/admin/pieces">Réinitialiser</Link>
          </Button>
        </div>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {total === 0 && !filters.q && !filters.publication && !filters.category
              ? "Aucune pièce pour le moment : ajoutez la première pour ouvrir le catalogue."
              : "Aucune pièce ne correspond à ces critères."}
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {rows.map((p) => {
            const cover = [...p.images].sort((a, b) => a.position - b.position)[0];
            return (
              <li key={p.id}>
                <Link
                  href={`/admin/pieces/${p.id}`}
                  className="hover:border-brand-gold focus-visible:ring-ring/50 flex gap-4 rounded-xl border bg-white p-3 outline-none focus-visible:ring-[3px]"
                >
                  <Image
                    src={partImageUrl(cover?.storage_path)}
                    alt=""
                    width={96}
                    height={72}
                    unoptimized
                    className="bg-muted h-18 w-24 shrink-0 rounded-md object-cover"
                  />
                  <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {p.reference}
                        {p.category ? ` · ${p.category.name}` : ""} · stock {p.stock_quantity} ·{" "}
                        {p.images.length} photo{p.images.length > 1 ? "s" : ""}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <PublicationStatusBadge status={p.publication_status} />
                        <PartAvailabilityBadge
                          availability={partAvailability(
                            p.stock_quantity,
                            p.orderable_when_out_of_stock,
                          )}
                        />
                      </div>
                    </div>
                    {p.price_minor === null ? (
                      <span className="text-muted-foreground text-sm">Prix sur demande</span>
                    ) : (
                      <Price
                        amountMinor={p.price_minor}
                        currency={SALE_CURRENCIES[p.currency_code]}
                        className="text-base"
                      />
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <ListPagination basePath="/admin/pieces" params={filters} page={filters.page} pages={pages} />
    </>
  );
}
