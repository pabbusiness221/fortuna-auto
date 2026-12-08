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
    "Toutes les marques de voitures neuves et d'occasion proposées par FORTUNA AUTO au Sénégal : choisissez une marque pour voir ses véhicules publiés au catalogue.",
  path: "/marques",
});

/** Index des marques (FA-212) : seules les marques ayant au moins un véhicule publié. */
export default function BrandsPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Marques", path: "/marques" }]} />
      <PageHero
        eyebrow="Marques"
        title="Nos voitures par marque"
        intro="Choisissez une marque pour voir ses voitures neuves et d'occasion publiées au catalogue."
      />
      <div className="bg-brand-gray-light">
        <div className="container-page py-10 md:py-14">
          <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-white" />}>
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
      <div role="status" className="rounded-xl bg-white p-8 text-center shadow-xs">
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
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {brands.data.map((b) => (
        <li key={b.slug}>
          <Link
            href={brandPath(b.slug)}
            className="hover:ring-brand-gold flex items-center justify-between rounded-xl bg-white p-5 shadow-xs ring-1 ring-black/5 transition"
          >
            <span className="font-display text-brand-black text-lg font-bold">{b.name}</span>
            <span className="text-brand-gray-dark/70 text-sm">
              {b.vehicleCount} voiture{b.vehicleCount > 1 ? "s" : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
