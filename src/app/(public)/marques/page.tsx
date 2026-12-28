import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { brandPath } from "@/features/catalogue/brands";
import { listActiveBrands } from "@/features/catalogue/queries";
import { pageMetadata } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";

export const metadata: Metadata = pageMetadata({
  title: "Marques de voitures",
  description:
    "Toutes les marques de voitures neuves et d'occasion proposées par AXIS AUTO au Sénégal : choisissez une marque pour voir ses véhicules publiés au catalogue.",
  path: "/marques",
});

/** Index des marques (FA-212) : seules les marques ayant au moins un véhicule publié. */
export default function BrandsPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Marques", path: "/marques" }]} />
      <PageHero
        title="Nos voitures par marque"
        intro="Choisissez une marque pour voir ses voitures neuves et d'occasion publiées au catalogue."
      />
      <div>
        <div className="container-page pb-16 md:pb-24">
          <Suspense
            fallback={<div className="bg-brand-gray-light h-40 animate-pulse rounded-md" />}
          >
            <BrandList />
          </Suspense>
        </div>
      </div>
    </>
  );
}

async function BrandList() {
  const [brands, settings] = await Promise.all([listActiveBrands(), getPublicSettings()]);
  if (!brands.ok)
    return (
      <UnavailableNotice
        phoneE164={settings.phoneE164}
        phoneSecondaryE164={settings.phoneSecondaryE164}
      />
    );
  if (brands.data.length === 0) {
    return (
      <div role="status" className="bg-brand-gray-light rounded-md p-8 text-center">
        <p className="text-brand-black font-semibold">
          Aucun véhicule n&apos;est publié pour le moment.
        </p>
        <Button asChild className="mt-6">
          <Link href="/courtage">Confier ma recherche</Link>
        </Button>
      </div>
    );
  }
  return (
    <ul className="divide-y border-t">
      {brands.data.map((b) => (
        <li key={b.slug}>
          <Link href={brandPath(b.slug)} className="group flex items-center gap-6 py-6 md:py-8">
            <span className="font-display text-2xl leading-tight font-semibold sm:text-4xl">
              {b.name}
            </span>
            <span className="text-muted-foreground ml-auto text-lg">
              {b.vehicleCount} voiture{b.vehicleCount > 1 ? "s" : ""}
            </span>
            <ArrowRight
              aria-hidden
              className="text-brand-gold-deep size-7 shrink-0 transition-transform duration-300 group-hover:translate-x-2 motion-reduce:group-hover:translate-x-0"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
