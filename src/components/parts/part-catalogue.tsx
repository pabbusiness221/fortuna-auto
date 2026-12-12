import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { FilterPanel } from "@/components/catalogue/filter-panel";
import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { paginationItems } from "@/features/catalogue/filters";
import { activePartFilterCount } from "@/features/parts/catalogue-filters";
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
import { PartFilters } from "./part-filters";

/**
 * Catalogue des pièces (FA-255) : volet « Filtrer et trier » comme pour les véhicules (FA-278 ;
 * formulaire GET, sans JavaScript), cartes et pagination. Catalogue vide : message d'attente,
 * la demande reste possible juste après.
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
  const active = activePartFilterCount(search);
  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
      <aside>
        <FilterPanel activeCount={active}>
          {/* Clé = recherche : le formulaire (valeurs par défaut) se remet à jour après une
              navigation sans rechargement, par exemple « Effacer les filtres ». */}
          <PartFilters key={partCatalogueHref(search, "")} search={search} facets={facets.data} />
        </FilterPanel>
      </aside>

      <div className="grid content-start gap-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p role="status" className="text-brand-gray-dark text-sm">
            {total} pièce{total > 1 ? "s" : ""}
            {active > 0 ? " correspondant à votre recherche" : " au catalogue"}
          </p>
          {active > 0 ? (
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
          <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((part, i) => (
              <li key={part.id} className="flex">
                <PartCard part={part} eager={i < 3} />
              </li>
            ))}
          </ul>
        )}

        <PartPagination search={search} total={total} />
      </div>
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
