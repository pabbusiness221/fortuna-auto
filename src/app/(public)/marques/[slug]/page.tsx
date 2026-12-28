import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { VehicleShowcase } from "@/components/catalogue/vehicle-showcase";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { JsonLd } from "@/components/seo/json-ld";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { brandHeading, brandPath } from "@/features/catalogue/brands";
import { catalogueHref, parseCatalogueSearch } from "@/features/catalogue/filters";
import { getBrand, listActiveBrands, searchCatalogue } from "@/features/catalogue/queries";
import { vehicleDisplayName } from "@/features/catalogue/vehicle-title";
import { vehiclePath } from "@/features/catalogue/vehicle-url";
import { pageMetadata, restrictedRobots } from "@/features/seo/metadata";
import { vehicleListJsonLd } from "@/features/seo/structured-data";
import { getPublicSettings } from "@/features/site/settings";
import { publicEnv } from "@/lib/env";

/** Adresse factice : la compilation exige au moins une page, même sans véhicule publié. */
const PLACEHOLDER_SLUG = "aucune-marque";

export async function generateStaticParams() {
  const brands = await listActiveBrands();
  return brands.ok && brands.data.length > 0
    ? brands.data.map((b) => ({ slug: b.slug }))
    : [{ slug: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({
  params,
}: PageProps<"/marques/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [brand, active] = await Promise.all([getBrand(slug), listActiveBrands()]);
  if (!brand.ok || !brand.data) {
    return { title: "Marque introuvable", robots: restrictedRobots({ follow: true }) };
  }
  const name = brand.data.name;
  const hasVehicles = active.ok && active.data.some((b) => b.slug === slug);
  return {
    ...pageMetadata({
      title: brandHeading(name),
      description: `Voitures ${name} neuves et d'occasion chez AXIS AUTO au Sénégal : fiches détaillées, prix et disponibilité. Importation et courtage sur demande.`,
      path: brandPath(slug),
    }),
    // Marque sans véhicule publié : page utile au visiteur, mais non indexée.
    ...(hasVehicles ? {} : { robots: restrictedRobots({ follow: true }) }),
  };
}

/** Page d'une marque (FA-212) : ses véhicules publiés et des liens vers le catalogue filtré. */
export default function BrandPage({ params }: PageProps<"/marques/[slug]">) {
  return (
    <Suspense
      fallback={
        /* Hauteur d'écran réservée : le pied de page reste sous la ligne de flottaison pendant
           le chargement (audit BUG-005, FA-264). */
        <div aria-hidden className="min-h-svh">
          <div className="bg-brand-gray-light h-64 animate-pulse" />
        </div>
      }
    >
      <BrandContent params={params} />
    </Suspense>
  );
}

async function BrandContent({ params }: { params: PageProps<"/marques/[slug]">["params"] }) {
  const { slug } = await params;
  const [brand, settings] = await Promise.all([getBrand(slug), getPublicSettings()]);
  if (!brand.ok) {
    return (
      <div className="container-page py-16">
        <UnavailableNotice
          phoneE164={settings.phoneE164}
          phoneSecondaryE164={settings.phoneSecondaryE164}
        />
      </div>
    );
  }
  if (!brand.data) notFound();

  const { name } = brand.data;
  const results = await searchCatalogue(parseCatalogueSearch({ marque: slug }));
  const vehicles = results.ok ? results.data.rows : [];
  const total = results.ok ? results.data.total : 0;
  const filtered = catalogueHref({ marque: slug });
  const list = vehicleListJsonLd(
    vehicles.map((v) => ({ name: vehicleDisplayName(v), path: vehiclePath(v) })),
    { name: `Voitures ${name}`, siteUrl: publicEnv().NEXT_PUBLIC_SITE_URL },
  );

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Marques", path: "/marques" },
          { name, path: brandPath(slug) },
        ]}
      />
      {list && <JsonLd data={list} />}
      <PageHero
        title={brandHeading(name)}
        intro={`Retrouvez les voitures ${name} publiées au catalogue ${settings.companyName}, avec leur fiche détaillée, leur prix et leur disponibilité. Vous ne trouvez pas le modèle recherché ? Nous pouvons le rechercher ou l'importer pour vous.`}
      />
      <div className="overflow-hidden pb-16 md:pb-24">
        <div className="container-page">
          <h2 className="font-display text-brand-black mb-6 text-2xl font-semibold">
            {total > 0
              ? `${total} voiture${total > 1 ? "s" : ""} ${name} au catalogue`
              : `Aucune voiture ${name} publiée pour le moment`}
          </h2>
          {!results.ok && (
            <UnavailableNotice
              phoneE164={settings.phoneE164}
              phoneSecondaryE164={settings.phoneSecondaryE164}
            />
          )}
        </div>
        {vehicles.length > 0 && <VehicleShowcase vehicles={vehicles} eagerFirst />}
        <div className="container-page">
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            {total > 0 && (
              <Button asChild>
                <Link href={filtered}>
                  {total > vehicles.length
                    ? `Voir les ${total} voitures ${name} au catalogue`
                    : `Rechercher parmi les voitures ${name}`}
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/courtage">Confier ma recherche (courtage)</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/marques">Toutes les marques</Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
