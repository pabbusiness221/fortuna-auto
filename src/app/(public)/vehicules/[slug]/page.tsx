import { CalendarCheck, FileText, PlayCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { CallButtons } from "@/components/layout/call-buttons";
import { JsonLd } from "@/components/seo/json-ld";
import { VehicleGallery } from "@/components/catalogue/vehicle-gallery";
import { VehicleGrid } from "@/components/catalogue/vehicle-grid";
import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { WhatsAppPresence } from "@/components/site/whatsapp-presence";
import { Button } from "@/components/ui/button";
import { CommercialStatusBadge } from "@/components/vehicles/commercial-status-badge";
import { Price } from "@/components/vehicles/price";
import {
  getPublicVehicle,
  listRecentVehicleUrls,
  listSimilarVehicles,
} from "@/features/catalogue/queries";
import { brandPath } from "@/features/catalogue/brands";
import {
  vehicleDisplayName,
  vehicleSeoDescription,
  vehicleSeoTitle,
} from "@/features/catalogue/vehicle-title";
import { referenceFromSlug, vehiclePath, vehicleSlug } from "@/features/catalogue/vehicle-url";
import {
  BASE_OPEN_GRAPH,
  fittedTitle,
  restrictedRobots,
  vehicleShareImage,
} from "@/features/seo/metadata";
import { breadcrumbJsonLd, vehicleJsonLd } from "@/features/seo/structured-data";
import { getPublicSettings } from "@/features/site/settings";
import { countryLabel } from "@/features/vehicles/countries";
import { vehicleDocumentTypeLabels } from "@/features/vehicles/documents";
import { PLACEHOLDER_IMAGE, vehicleImageUrl } from "@/features/vehicles/images";
import { conditionLabels, fuelLabels, transmissionLabels } from "@/features/vehicles/status";
import { publicEnv } from "@/lib/env";
import { formatMoney } from "@/utils/money";
import { formatNumber } from "@/utils/number";
import { whatsappLink } from "@/utils/phone";

/** Adresse factice : la compilation exige au moins une fiche, même si le catalogue est vide. */
const PLACEHOLDER_SLUG = "aucun-vehicule";

/** Fiches prérendues au déploiement ; les suivantes le sont à leur première visite. */
export async function generateStaticParams() {
  const recent = await listRecentVehicleUrls(24);
  return recent.length > 0
    ? recent.map((v) => ({ slug: vehicleSlug(v) }))
    : [{ slug: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({
  params,
}: PageProps<"/vehicules/[slug]">): Promise<Metadata> {
  const reference = referenceFromSlug((await params).slug);
  const [result, settings] = await Promise.all([
    reference ? getPublicVehicle(reference) : null,
    getPublicSettings(),
  ]);
  if (!result?.ok || !result.data)
    return { title: "Véhicule introuvable", robots: restrictedRobots({ follow: true }) };

  const { vehicle, images } = result.data;
  const name = vehicleDisplayName(vehicle);
  const title = vehicleSeoTitle(vehicle, settings.city);
  const price = formatMoney(vehicle.price_minor, {
    code: vehicle.currency_code,
    decimals: vehicle.currency_decimals,
  });
  const description = vehicleSeoDescription({
    name,
    condition: vehicle.condition,
    fuel: fuelLabels[vehicle.fuel].toLowerCase(),
    transmission: transmissionLabels[vehicle.transmission].toLowerCase(),
    price,
    companyName: settings.companyName,
    city: settings.city,
    reference: vehicle.reference,
  });
  const shareImage = vehicleShareImage(
    vehicleImageUrl(images[0]?.storage_path ?? vehicle.cover_image_path),
    name,
  );

  return {
    title: fittedTitle(title),
    description,
    alternates: { canonical: vehiclePath(vehicle) },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      title,
      description,
      url: vehiclePath(vehicle),
      images: [shareImage],
    },
    // Même image pour X : sans cela, le logo du site (twitter-image) s'afficherait.
    twitter: { card: "summary_large_image", images: [shareImage] },
  };
}

/** Fiche détaillée d'un véhicule (FA-069, section 4.4). */
export default function VehiclePage({ params }: PageProps<"/vehicules/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <VehicleDetail params={params} />
    </Suspense>
  );
}

async function VehicleDetail({ params }: { params: PageProps<"/vehicules/[slug]">["params"] }) {
  const { slug } = await params;
  const reference = referenceFromSlug(slug);
  if (!reference) notFound();

  const [result, settings] = await Promise.all([getPublicVehicle(reference), getPublicSettings()]);
  if (!result.ok) {
    return (
      <div className="container-page py-16">
        <UnavailableNotice
          phoneE164={settings.phoneE164}
          phoneSecondaryE164={settings.phoneSecondaryE164}
        />
      </div>
    );
  }
  if (!result.data) notFound();

  const { vehicle, images, documents } = result.data;
  // Titre modifié depuis : l'ancienne adresse redirige définitivement vers la nouvelle (FA-146).
  if (slug !== vehicleSlug(vehicle)) permanentRedirect(vehiclePath(vehicle));

  const title = vehicleDisplayName(vehicle);
  const pageUrl = new URL(vehiclePath(vehicle), publicEnv().NEXT_PUBLIC_SITE_URL).toString();
  const whatsapp = whatsappLink(
    settings.phoneE164,
    `Bonjour ${settings.companyName}, je suis intéressé(e) par le véhicule ${title} (réf. ${vehicle.reference}) : ${pageUrl}`,
  );
  const gallery = (images.length > 0 ? images : [{ storage_path: null, alt_text: null }]).map(
    (img, i) => ({
      url: vehicleImageUrl(img.storage_path),
      alt: img.alt_text ?? `${title} – photo ${i + 1}`,
    }),
  );
  const similar = await listSimilarVehicles(vehicle, 3);

  const specs: [string, string | null][] = [
    ["Marque", vehicle.brand_name],
    ["Modèle", vehicle.model_name],
    ["Version", vehicle.version],
    ["Année", String(vehicle.year)],
    ["État", conditionLabels[vehicle.condition]],
    ["Catégorie", vehicle.category_name],
    ["Kilométrage", vehicle.mileage_km !== null ? `${formatNumber(vehicle.mileage_km)} km` : null],
    ["Carburant", fuelLabels[vehicle.fuel]],
    ["Transmission", transmissionLabels[vehicle.transmission]],
    [
      "Cylindrée",
      vehicle.engine_displacement_cc !== null
        ? `${formatNumber(vehicle.engine_displacement_cc)} cm³`
        : null,
    ],
    ["Puissance", vehicle.power_hp !== null ? `${vehicle.power_hp} ch` : null],
    ["Couleur", vehicle.color],
    ["Places", vehicle.seats !== null ? String(vehicle.seats) : null],
    ["Portes", vehicle.doors !== null ? String(vehicle.doors) : null],
    ["Provenance", vehicle.origin_country ? countryLabel(vehicle.origin_country) : null],
    ["Référence", vehicle.reference],
  ];

  const siteUrl = publicEnv().NEXT_PUBLIC_SITE_URL;
  const photos = gallery
    .filter((g) => g.url !== PLACEHOLDER_IMAGE)
    .map((g) => new URL(g.url, siteUrl).toString());

  return (
    <>
      <JsonLd
        data={[
          vehicleJsonLd(vehicle, { title, path: vehiclePath(vehicle), images: photos, siteUrl }),
          breadcrumbJsonLd(
            [
              { name: "Accueil", path: "/" },
              { name: "Véhicules", path: "/vehicules" },
              { name: title, path: vehiclePath(vehicle) },
            ],
            siteUrl,
          ),
        ]}
      />
      <nav aria-label="Fil d'Ariane">
        <ol className="container-page text-brand-gray-dark/70 flex flex-wrap gap-1 pt-6 text-sm">
          <li>
            <Link href="/" className="hover:text-brand-black">
              Accueil
            </Link>{" "}
            /
          </li>
          <li>
            <Link href="/vehicules" className="hover:text-brand-black">
              Véhicules
            </Link>{" "}
            /
          </li>
          <li aria-current="page" className="text-brand-black">
            {vehicle.brand_name} {vehicle.model_name}
          </li>
        </ol>
      </nav>

      <article className="container-page grid gap-x-14 gap-y-10 pt-6 pb-16 lg:grid-cols-[3fr_2fr] lg:pb-24">
        <div className="min-w-0">
          <VehicleGallery images={gallery} />
        </div>

        <div className="flex flex-col gap-6">
          <header>
            <CommercialStatusBadge status={vehicle.commercial_status} />
            <h1 className="font-display text-brand-black mt-4 text-4xl leading-[1.02] font-semibold text-balance xl:text-5xl">
              {vehicle.brand_name} {vehicle.model_name}
            </h1>
            <p className="text-brand-gray-dark/80 mt-1 text-lg">
              {[vehicle.version, vehicle.year, conditionLabels[vehicle.condition]]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-brand-gray-dark/70 mt-1 text-sm">
              Réf. {vehicle.reference} ·{" "}
              <Link
                href={brandPath(vehicle.brand_slug)}
                className="hover:text-brand-black underline underline-offset-2"
              >
                Toutes les voitures {vehicle.brand_name}
              </Link>
            </p>
          </header>

          <Price
            amountMinor={vehicle.price_minor}
            currency={{ code: vehicle.currency_code, decimals: vehicle.currency_decimals }}
            className="text-brand-black text-3xl font-semibold"
          />

          <div className="flex flex-col gap-3">
            <WhatsAppPresence />
            {vehicle.commercial_status === "available" && (
              <Button asChild size="lg">
                <Link href={`/reservation/${vehicleSlug(vehicle)}`}>
                  <CalendarCheck aria-hidden />
                  Réserver ce véhicule
                </Link>
              </Button>
            )}
            <Button asChild size="lg" variant="gold">
              <a href={whatsapp} target="_blank" rel="noopener">
                <WhatsAppIcon />
                Demander sur WhatsApp
              </a>
            </Button>
            <CallButtons
              phoneE164={settings.phoneE164}
              phoneSecondaryE164={settings.phoneSecondaryE164}
            />
          </div>

          {vehicle.commercial_status === "in_import" && (
            <p className="bg-brand-gray-light rounded-lg p-4 text-sm">
              Ce véhicule est en cours d&apos;importation. Contactez-nous pour connaître sa date de
              mise à disposition au point de vente.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-10 lg:col-span-2 lg:grid lg:grid-cols-[3fr_2fr] lg:gap-x-14">
          <section aria-labelledby="caracteristiques">
            <h2
              id="caracteristiques"
              className="font-display text-brand-black text-2xl font-semibold"
            >
              Caractéristiques
            </h2>
            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-12">
              {specs
                .filter((s): s is [string, string] => s[1] !== null)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 border-b py-3">
                    <dt className="text-brand-gray-dark/70">{label}</dt>
                    <dd className="text-brand-black text-right font-medium">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>

          {(vehicle.description || vehicle.video_url || documents.length > 0) && (
            <div className="flex flex-col gap-10">
              {vehicle.description && (
                <section aria-labelledby="description">
                  <h2
                    id="description"
                    className="font-display text-brand-black text-2xl font-semibold"
                  >
                    Description
                  </h2>
                  <p className="mt-4 text-lg whitespace-pre-line">{vehicle.description}</p>
                </section>
              )}
              {vehicle.video_url && (
                <a
                  href={vehicle.video_url}
                  target="_blank"
                  rel="noopener nofollow"
                  className="text-brand-black hover:bg-brand-gray-light inline-flex items-center gap-3 rounded-lg border border-black/10 p-4 font-medium"
                >
                  <PlayCircle className="text-brand-gold-deep size-6" aria-hidden />
                  Voir la vidéo de présentation
                </a>
              )}
              {documents.length > 0 && (
                <section aria-labelledby="documents">
                  <h2
                    id="documents"
                    className="font-display text-brand-black text-2xl font-semibold"
                  >
                    Documents disponibles
                  </h2>
                  <ul className="mt-4 flex flex-col gap-2">
                    {documents.map((d) => (
                      <li key={d.id}>
                        <a
                          href={`/vehicules/documents/${d.id}`}
                          target="_blank"
                          rel="noopener"
                          className="hover:bg-brand-gray-light flex items-center gap-3 rounded-lg border border-black/10 p-3 text-sm"
                        >
                          <FileText className="text-brand-gold-deep size-5 shrink-0" aria-hidden />
                          <span>
                            <span className="text-brand-black block font-medium">{d.title}</span>
                            <span className="text-brand-gray-dark/70">
                              {vehicleDocumentTypeLabels[d.document_type]}
                            </span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </article>

      {similar.length > 0 && (
        <section aria-labelledby="similaires" className="bg-brand-gray-light section-y">
          <div className="container-page">
            <h2
              id="similaires"
              className="font-display text-brand-black mb-8 text-2xl font-semibold"
            >
              Véhicules similaires
            </h2>
            <VehicleGrid vehicles={similar} layout="carousel" />
          </div>
        </section>
      )}
    </>
  );
}

function DetailSkeleton() {
  return (
    // Hauteur d'écran réservée : le pied de page reste sous la ligne de flottaison pendant le
    // chargement (audit BUG-005, FA-264).
    <div className="min-h-svh">
      <div className="container-page grid gap-10 py-14 lg:grid-cols-[3fr_2fr]" aria-busy="true">
        <div className="bg-brand-gray-light aspect-4/3 animate-pulse rounded-sm" />
        <div className="flex flex-col gap-4">
          <div className="bg-brand-gray-light h-10 w-3/4 animate-pulse rounded" />
          <div className="bg-brand-gray-light h-6 w-1/2 animate-pulse rounded" />
          <div className="bg-brand-gray-light h-12 animate-pulse rounded" />
        </div>
      </div>
    </div>
  );
}
