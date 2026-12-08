import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BrandLinks } from "@/components/catalogue/brand-links";
import { CatalogueFilters } from "@/components/catalogue/catalogue-filters";
import { FilterPanel } from "@/components/catalogue/filter-panel";
import { Pagination } from "@/components/catalogue/pagination";
import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { VehicleGrid } from "@/components/catalogue/vehicle-grid";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { JsonLd } from "@/components/seo/json-ld";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import {
  activeFilterCount,
  CATALOGUE_PAGE_SIZE,
  catalogueHref,
  parseCatalogueSearch,
  rawSearchQuery,
} from "@/features/catalogue/filters";
import { lastPageRedirect } from "@/features/catalogue/page-bounds";
import { getCatalogueFacets, searchCatalogue } from "@/features/catalogue/queries";
import { vehicleDisplayName } from "@/features/catalogue/vehicle-title";
import { vehiclePath } from "@/features/catalogue/vehicle-url";
import { catalogueSeo, conditionPageOf } from "@/features/seo/catalogue";
import { pageMetadata, restrictedRobots } from "@/features/seo/metadata";
import { vehicleListJsonLd } from "@/features/seo/structured-data";
import { getPublicSettings } from "@/features/site/settings";
import { publicEnv } from "@/lib/env";

export async function generateMetadata({
  searchParams,
}: PageProps<"/vehicules">): Promise<Metadata> {
  const search = parseCatalogueSearch(await searchParams);
  // Une page par état n'est indexée que si elle liste au moins un véhicule (FA-222), une page
  // au-delà de la dernière jamais (FA-230) : le nombre de résultats n'est lu que dans ces cas.
  const results = conditionPageOf(search) || search.page > 1 ? await searchCatalogue(search) : null;
  const seo = catalogueSeo(search, results?.ok ? results.data.total : null);
  return {
    ...pageMetadata({ title: seo.title, description: seo.description, path: seo.canonical }),
    // Recherche filtrée ou page vide : non indexée, liens suivis en production seulement.
    ...(seo.indexable ? {} : { robots: restrictedRobots({ follow: true }) }),
  };
}

/** Catalogue public (FA-067 à FA-076), et ses pages « neuf » et « occasion » (FA-222). */
export default function CataloguePage({ searchParams }: PageProps<"/vehicules">) {
  return (
    <Suspense fallback={<CatalogueSkeleton />}>
      <CatalogueResults searchParams={searchParams} />
    </Suspense>
  );
}

async function CatalogueResults({
  searchParams,
}: {
  searchParams: PageProps<"/vehicules">["searchParams"];
}) {
  const params = await searchParams;
  const search = parseCatalogueSearch(params);
  // Une seule adresse par recherche (FA-146) : champs vides et valeurs invalides retirés. Le proxy
  // redirige déjà en 308 (FA-231) ; ceci reste un filet de sécurité (redirection différée).
  const canonical = catalogueHref(search);
  if (rawSearchQuery(params) !== canonical) redirect(canonical);

  const [results, facets, settings] = await Promise.all([
    searchCatalogue(search),
    getCatalogueFacets(),
    getPublicSettings(),
  ]);
  // Le proxy redirige déjà en 308 (FA-230). Filet de sécurité si la page est tout de même rendue
  // (base injoignable pour le proxy, résultats en cache plus anciens) : redirection différée
  // dans le navigateur, et page non indexée (generateMetadata).
  const lastPage = results.ok ? lastPageRedirect(search, results.data.total) : null;
  if (lastPage) redirect(lastPage);
  const active = activeFilterCount(search);
  const seo = catalogueSeo(search, results.ok ? results.data.total : null);

  return (
    <>
      <BreadcrumbJsonLd items={seo.breadcrumb} />
      <PageHero eyebrow="Notre catalogue" title={seo.heading} intro={seo.intro} />
      <div className="bg-brand-gray-light">
        <div className="container-page py-10 md:py-14">
          <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
            <aside>
              <FilterPanel activeCount={active}>
                <CatalogueFilters search={search} facets={facets.ok ? facets.data : null} />
              </FilterPanel>
            </aside>
            <section aria-labelledby="resultats">
              <h2 id="resultats" className="sr-only">
                Résultats
              </h2>
              {!results.ok ? (
                <UnavailableNotice
                  phoneE164={settings.phoneE164}
                  phoneSecondaryE164={settings.phoneSecondaryE164}
                />
              ) : results.data.total === 0 ? (
                <div role="status" className="rounded-xl bg-white p-8 text-center shadow-xs">
                  <p className="text-brand-black font-semibold">
                    Aucun véhicule ne correspond à votre recherche.
                  </p>
                  <p className="text-brand-gray-dark/80 mt-2 text-sm">
                    Élargissez vos critères, ou confiez-nous votre recherche : notre service de
                    courtage trouve le véhicule pour vous.
                  </p>
                  <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                    {active > 0 && (
                      <Button asChild variant="outline">
                        <Link href="/vehicules">Voir tous les véhicules</Link>
                      </Button>
                    )}
                    <Button asChild>
                      <Link href="/courtage">Confier ma recherche</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-brand-gray-dark/80 mb-5 text-sm" aria-live="polite">
                    {results.data.total} véhicule{results.data.total > 1 ? "s" : ""}
                    {active > 0 ? " correspondant à votre recherche" : " au catalogue"}
                  </p>
                  <VehicleListJsonLd
                    vehicles={results.data.rows}
                    name={`${seo.heading} – ${settings.companyName}`}
                    offset={(search.page - 1) * CATALOGUE_PAGE_SIZE}
                  />
                  <VehicleGrid vehicles={results.data.rows} eagerFirst />
                  <Pagination search={search} total={results.data.total} />
                </>
              )}
              {facets.ok && <BrandLinks brands={facets.data.brands} />}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

/** Véhicules affichés sur la page, en ItemList (FA-210). */
function VehicleListJsonLd({
  vehicles,
  name,
  offset,
}: {
  vehicles: Parameters<typeof vehiclePath>[0][];
  name: string;
  offset: number;
}) {
  const data = vehicleListJsonLd(
    vehicles.map((v) => ({ name: vehicleDisplayName(v), path: vehiclePath(v) })),
    { name, siteUrl: publicEnv().NEXT_PUBLIC_SITE_URL, offset },
  );
  return data ? <JsonLd data={data} /> : null;
}

function CatalogueSkeleton() {
  return (
    <div aria-busy="true">
      <div className="bg-brand-black h-56 md:h-64" />
      <div className="bg-brand-gray-light">
        <div className="container-page grid gap-8 py-10 md:py-14 lg:grid-cols-[18rem_1fr]">
          <div className="h-14 animate-pulse rounded-xl bg-white" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="aspect-3/4 animate-pulse rounded-xl bg-white" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
