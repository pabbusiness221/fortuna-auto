import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import {
  catalogueHref,
  pageCount,
  paginationItems,
  type CatalogueSearch,
} from "@/features/catalogue/filters";
import { cn } from "@/lib/utils";

/** Pagination du catalogue (FA-076) : liens simples, conservant les filtres. */
export function Pagination({ search, total }: { search: CatalogueSearch; total: number }) {
  const pages = pageCount(total);
  if (pages <= 1) return null;
  const current = Math.min(search.page, pages);
  const link = "flex h-10 min-w-10 items-center justify-center rounded-md px-3 text-sm";

  return (
    <nav aria-label="Pages de résultats" className="mt-10 flex justify-center">
      <ul className="flex flex-wrap items-center gap-1">
        {current > 1 && (
          <li>
            <Link
              href={catalogueHref({ ...search, page: current - 1 })}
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
            <li key={`gap-${i}`} aria-hidden className={cn(link, "text-brand-gray-dark/50")}>
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={catalogueHref({ ...search, page: p })}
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
              href={catalogueHref({ ...search, page: current + 1 })}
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
