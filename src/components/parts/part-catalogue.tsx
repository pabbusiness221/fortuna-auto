import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";

import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { paginationItems } from "@/features/catalogue/filters";
import { partCatalogueHref } from "@/features/parts/catalogue-href";
import {
  PART_CATALOGUE_PAGE_SIZE,
  getPartFacets,
  searchParts,
} from "@/features/parts/public-queries";
import { getPublicSettings } from "@/features/site/settings";
import { cn } from "@/lib/utils";
import type { PartCatalogueSearch } from "@/schemas/spare-part";

import { PartCard } from "./part-card";

/**
 * Catalogue des pièces (FA-255) : filtres (formulaire GET, sans JavaScript), cartes et
 * pagination. Catalogue vide : message d'attente, la demande reste possible juste après.
 */
export async function PartCatalogue({ search }: { search: PartCatalogueSearch }) {
  const [result, facets, settings] = await Promise.all([
    searchParts(search),
    getPartFacets(),
    getPublicSettings(),
  ]);
  if (!result.ok || !facets.ok) {
    return (
      <UnavailableNotice
        phoneE164={settings.phoneE164}
        phoneSecondaryE164={settings.phoneSecondaryE164}
      />
    );
  }

  if (facets.data.total === 0) {
    return (
      <p className="bg-brand-gray-light text-brand-gray-dark rounded-xl p-6">
        Notre catalogue de pièces arrive bientôt. En attendant, indiquez-nous la pièce recherchée
        dans le formulaire ci-dessous : nous vous répondons avec une proposition.
      </p>
    );
  }

  const { rows, total } = result.data;
  const filtered = Boolean(search.q || search.categorie || search.marque);
  return (
    <div className="grid gap-8">
      <form
        method="get"
        action="/pieces-detachees#catalogue"
        role="search"
        aria-label="Rechercher une pièce"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <div className="relative">
          <label htmlFor="pieces-q" className="sr-only">
            Rechercher une pièce
          </label>
          <Search
            aria-hidden
            className="text-brand-gray-dark/70 absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            id="pieces-q"
            name="q"
            defaultValue={search.q}
            placeholder="Nom, modèle, référence…"
            className="h-11 pl-9"
          />
        </div>
        <label htmlFor="pieces-categorie" className="sr-only">
          Catégorie
        </label>
        <NativeSelect
          id="pieces-categorie"
          name="categorie"
          defaultValue={search.categorie ?? ""}
          className="h-11"
        >
          <option value="">Toutes les catégories</option>
          {facets.data.categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <label htmlFor="pieces-marque" className="sr-only">
          Marque du véhicule
        </label>
        <NativeSelect
          id="pieces-marque"
          name="marque"
          defaultValue={search.marque ?? ""}
          className="h-11"
        >
          <option value="">Toutes les marques</option>
          {facets.data.brands.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" className="h-11">
          Rechercher
        </Button>
      </form>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p role="status" className="text-brand-gray-dark text-sm">
          {total} pièce{total > 1 ? "s" : ""}
          {filtered ? " correspondant à votre recherche" : " au catalogue"}
        </p>
        {filtered ? (
          <Link href={partCatalogueHref({})} className="text-brand-gold-deep text-sm underline">
            Effacer les filtres
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="bg-brand-gray-light text-brand-gray-dark rounded-xl p-6">
          Aucune pièce ne correspond à cette recherche. Décrivez-nous la pièce dans le formulaire
          ci-dessous : nous la recherchons pour vous.
        </p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((part, i) => (
            <li key={part.id} className="flex">
              <PartCard part={part} eager={i < 4} />
            </li>
          ))}
        </ul>
      )}

      <PartPagination search={search} total={total} />
    </div>
  );
}

function PartPagination({ search, total }: { search: PartCatalogueSearch; total: number }) {
  const pages = Math.max(1, Math.ceil(total / PART_CATALOGUE_PAGE_SIZE));
  if (pages <= 1) return null;
  const current = Math.min(search.page, pages);
  const link = "flex h-10 min-w-10 items-center justify-center rounded-md px-3 text-sm";
  return (
    <nav aria-label="Pages de pièces" className="flex justify-center">
      <ul className="flex flex-wrap items-center gap-1">
        {current > 1 && (
          <li>
            <Link
              href={partCatalogueHref({ ...search, page: current - 1 })}
              className={cn(link, "hover:bg-brand-gray-light")}
              rel="prev"
            >
              <ChevronLeft className="size-4" aria-hidden />
              <span className="sr-only sm:not-sr-only">Précédente</span>
            </Link>
          </li>
        )}
        {paginationItems(current, pages).map((p, i) =>
          p === null ? (
            <li key={`gap-${i}`} aria-hidden className={cn(link, "text-brand-gray-dark/70")}>
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={partCatalogueHref({ ...search, page: p })}
                aria-current={p === current ? "page" : undefined}
                aria-label={`Page ${p}`}
                className={cn(
                  link,
                  p === current
                    ? "bg-brand-black font-semibold text-white"
                    : "hover:bg-brand-gray-light",
                )}
              >
                {p}
              </Link>
            </li>
          ),
        )}
        {current < pages && (
          <li>
            <Link
              href={partCatalogueHref({ ...search, page: current + 1 })}
              className={cn(link, "hover:bg-brand-gray-light")}
              rel="next"
            >
              <span className="sr-only sm:not-sr-only">Suivante</span>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
