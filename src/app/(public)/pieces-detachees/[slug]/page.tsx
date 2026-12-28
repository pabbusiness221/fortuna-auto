import { CalendarCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import { CallButtons } from "@/components/layout/call-buttons";
import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { VehicleGallery } from "@/components/catalogue/vehicle-gallery";
import { PartAvailabilityBadge } from "@/components/parts/part-availability-badge";
import { JsonLd } from "@/components/seo/json-ld";
import { PartsRequestForm } from "@/components/site/parts-request-form";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Price } from "@/components/vehicles/price";
import { PART_PLACEHOLDER_IMAGE, partImageUrl } from "@/features/parts/images";
import { partAvailabilityLabels, partConditionLabels } from "@/features/parts/labels";
import { getPublicPart, listPartUrls } from "@/features/parts/public-queries";
import { partPath, partReferenceFromSlug, partSlug } from "@/features/parts/url";
import { BASE_OPEN_GRAPH, DEFAULT_OG_IMAGE, restrictedRobots } from "@/features/seo/metadata";
import { breadcrumbJsonLd, partJsonLd } from "@/features/seo/structured-data";
import { getPublicSettings } from "@/features/site/settings";
import { publicEnv } from "@/lib/env";
import { formatMoney } from "@/utils/money";
import { whatsappLink } from "@/utils/phone";

/** Adresse factice : la compilation exige au moins une fiche, même si le catalogue est vide. */
const PLACEHOLDER_SLUG = "aucune-piece";

/** Fiches prérendues au déploiement ; les suivantes le sont à leur première visite. */
export async function generateStaticParams() {
  const recent = await listPartUrls(24);
  return recent.length > 0
    ? recent.map((p) => ({ slug: partSlug(p) }))
    : [{ slug: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({
  params,
}: PageProps<"/pieces-detachees/[slug]">): Promise<Metadata> {
  const reference = partReferenceFromSlug((await params).slug);
  const [result, settings] = await Promise.all([
    reference ? getPublicPart(reference) : null,
    getPublicSettings(),
  ]);
  if (!result?.ok || !result.data)
    return { title: "Pièce introuvable", robots: restrictedRobots({ follow: true }) };

  const { part, images } = result.data;
  const price =
    part.price_minor === null
      ? "prix sur demande"
      : formatMoney(part.price_minor, {
          code: part.currency_code,
          decimals: part.currency_decimals,
        });
  const title = part.name.length > 52 ? part.name.slice(0, 52).trimEnd() : part.name;
  const compatible = part.compatible_brand_name ? ` pour ${part.compatible_brand_name}` : "";
  const description =
    `${part.name}${compatible} : ${partAvailabilityLabels[part.availability].toLowerCase()}, ${price}. Réf. ${part.reference} chez ${settings.companyName}.`.slice(
      0,
      155,
    );
  const photo = partImageUrl(images[0]?.storage_path ?? part.cover_image_path);
  const shareImage =
    photo === PART_PLACEHOLDER_IMAGE ? DEFAULT_OG_IMAGE : { url: photo, alt: part.name };

  return {
    title,
    description,
    alternates: { canonical: partPath(part) },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      title,
      description,
      url: partPath(part),
      images: [shareImage],
    },
    twitter: { card: "summary_large_image", images: [shareImage] },
  };
}

/** Fiche d'une pièce détachée (FA-255), suivie du formulaire de demande prérempli. */
export default function PartPage({ params }: PageProps<"/pieces-detachees/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PartDetail params={params} />
    </Suspense>
  );
}

async function PartDetail({ params }: { params: PageProps<"/pieces-detachees/[slug]">["params"] }) {
  const { slug } = await params;
  const reference = partReferenceFromSlug(slug);
  if (!reference) notFound();

  const [result, settings] = await Promise.all([getPublicPart(reference), getPublicSettings()]);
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

  const { part, images } = result.data;
  // Nom modifié depuis : l'ancienne adresse redirige définitivement vers la nouvelle.
  if (slug !== partSlug(part)) permanentRedirect(partPath(part));

  const siteUrl = publicEnv().NEXT_PUBLIC_SITE_URL;
  const pageUrl = new URL(partPath(part), siteUrl).toString();
  const whatsapp = whatsappLink(
    settings.phoneE164,
    `Bonjour ${settings.companyName}, je suis intéressé(e) par la pièce ${part.name} (réf. ${part.reference}) : ${pageUrl}`,
  );
  const gallery = (images.length > 0 ? images : [{ storage_path: null, alt_text: null }]).map(
    (img, i) => ({
      url: partImageUrl(img.storage_path),
      alt: img.alt_text ?? `${part.name} – photo ${i + 1}`,
    }),
  );
  const photos = gallery
    .filter((g) => g.url !== PART_PLACEHOLDER_IMAGE)
    .map((g) => new URL(g.url, siteUrl).toString());

  const specs: [string, string | null][] = [
    ["Catégorie", part.category_name],
    ["Marque du véhicule", part.compatible_brand_name ?? "Toutes marques"],
    ["Compatibilité", part.compatibility],
    ["État", partConditionLabels[part.condition]],
    ["Fabricant", part.manufacturer],
    ["Référence fabricant", part.part_number],
    ["Disponibilité", partAvailabilityLabels[part.availability]],
    ["Référence", part.reference],
  ];

  return (
    <>
      <JsonLd
        data={[
          partJsonLd(part, { path: partPath(part), images: photos, siteUrl }),
          breadcrumbJsonLd(
            [
              { name: "Accueil", path: "/" },
              { name: "Pièces détachées", path: "/pieces-detachees" },
              { name: part.name, path: partPath(part) },
            ],
            siteUrl,
          ),
        ]}
      />
      <nav aria-label="Fil d'Ariane" className="bg-brand-gray-light">
        <ol className="container-page text-brand-gray-dark/70 flex flex-wrap gap-1 py-3 text-sm">
          <li>
            <Link href="/" className="hover:text-brand-black">
              Accueil
            </Link>{" "}
            /
          </li>
          <li>
            <Link href="/pieces-detachees" className="hover:text-brand-black">
              Pièces détachées
            </Link>{" "}
            /
          </li>
          <li aria-current="page" className="text-brand-black">
            {part.name}
          </li>
        </ol>
      </nav>

      <article className="container-page grid gap-10 py-10 lg:grid-cols-[3fr_2fr] lg:py-14">
        <div className="min-w-0">
          <VehicleGallery images={gallery} />
        </div>

        <div className="flex flex-col gap-6">
          <header>
            <PartAvailabilityBadge availability={part.availability} />
            <h1 className="font-display text-brand-black mt-3 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
              {part.name}
            </h1>
            <p className="text-brand-gray-dark/80 mt-1 text-lg">
              {[part.compatible_brand_name ?? "Toutes marques", partConditionLabels[part.condition]]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-brand-gray-dark/70 mt-1 text-sm">Réf. {part.reference}</p>
          </header>

          {part.price_minor === null ? (
            <p className="font-display text-brand-black text-2xl font-semibold">Prix sur demande</p>
          ) : (
            <Price
              amountMinor={part.price_minor}
              currency={{ code: part.currency_code, decimals: part.currency_decimals }}
              className="text-brand-black text-3xl"
            />
          )}

          <div className="flex flex-col gap-3">
            {part.availability === "out_of_stock" ? (
              <Button asChild size="lg" className="h-12 text-base">
                <a href="#demande">Demander cette pièce</a>
              </Button>
            ) : (
              <>
                <Button asChild size="lg" className="h-12 text-base">
                  <Link href={`${partPath(part)}/reserver`}>
                    <CalendarCheck aria-hidden />
                    Réserver cette pièce
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-12 text-base">
                  <a href="#demande">Poser une question</a>
                </Button>
              </>
            )}
            <Button asChild size="lg" variant="outline" className="h-12 text-base">
              <a href={whatsapp} target="_blank" rel="noopener">
                <WhatsAppIcon />
                Demander sur WhatsApp
              </a>
            </Button>
            <CallButtons
              phoneE164={settings.phoneE164}
              phoneSecondaryE164={settings.phoneSecondaryE164}
              buttonClassName="h-12 text-base"
            />
          </div>

          {part.availability === "on_order" ? (
            <p className="bg-brand-gray-light rounded-lg p-4 text-sm">
              Cette pièce n&apos;est pas en stock actuellement : nous la commandons pour vous. Le
              délai vous est indiqué avec notre proposition.
            </p>
          ) : null}
          {part.availability === "out_of_stock" ? (
            <p className="bg-brand-gray-light rounded-lg p-4 text-sm">
              Cette pièce est épuisée. Envoyez tout de même votre demande : nous vous proposons une
              solution équivalente si possible.
            </p>
          ) : null}
        </div>

        <section aria-labelledby="caracteristiques" className="lg:col-span-2 lg:max-w-4xl">
          <h2 id="caracteristiques" className="font-display text-brand-black text-xl font-semibold">
            Caractéristiques
          </h2>
          <dl className="mt-4 grid grid-cols-1 border-t border-black/10 text-sm sm:grid-cols-2 sm:gap-x-8">
            {specs
              .filter((s): s is [string, string] => s[1] !== null)
              .map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-4 border-b border-black/10 py-3"
                >
                  <dt className="text-brand-gray-dark/70">{label}</dt>
                  <dd className="text-brand-black text-right font-medium">{value}</dd>
                </div>
              ))}
          </dl>
          {part.description ? (
            <>
              <h2 className="font-display text-brand-black mt-10 text-xl font-semibold">
                Description
              </h2>
              <p className="text-brand-gray-dark mt-4 whitespace-pre-line">{part.description}</p>
            </>
          ) : null}
        </section>
      </article>

      <section
        id="demande"
        aria-labelledby="demande-titre"
        className="bg-brand-gray-light scroll-mt-20"
      >
        <div className="container-page py-12 md:py-16">
          <h2
            id="demande-titre"
            className="font-display text-brand-black text-2xl font-semibold sm:text-3xl"
          >
            {part.availability === "out_of_stock"
              ? "Demander cette pièce"
              : "Une question sur cette pièce ?"}
          </h2>
          <p className="text-brand-gray-dark mt-2 max-w-2xl">
            Un conseiller vérifie la compatibilité avec votre véhicule puis vous recontacte avec une
            proposition. Vous décidez ensuite d&apos;y donner suite.
            {part.availability === "out_of_stock" ? null : (
              <>
                {" "}
                Pour la mettre de côté,{" "}
                <Link
                  href={`${partPath(part)}/reserver`}
                  className="text-brand-gold-deep underline"
                >
                  réservez-la en ligne
                </Link>
                .
              </>
            )}
          </p>
          <div className="mt-8 max-w-3xl">
            <PartsRequestForm
              turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
              catalogPart={{ id: part.id, name: part.name, reference: part.reference }}
            />
          </div>
          <p className="text-brand-gray-dark mt-6 text-sm">
            <Link href="/pieces-detachees#catalogue" className="text-brand-gold-deep underline">
              Retour au catalogue des pièces
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}

function DetailSkeleton() {
  return (
    // Hauteur d'écran réservée : le pied de page reste sous la ligne de flottaison pendant le
    // chargement (audit BUG-005, FA-264).
    <div className="min-h-svh">
      <div aria-hidden className="container-page grid gap-10 py-10 lg:grid-cols-[3fr_2fr]">
        <div className="bg-brand-gray-light aspect-4/3 animate-pulse rounded-md" />
        <div className="grid content-start gap-4">
          <div className="bg-brand-gray-light h-8 w-2/3 animate-pulse rounded" />
          <div className="bg-brand-gray-light h-6 w-1/3 animate-pulse rounded" />
          <div className="bg-brand-gray-light h-12 animate-pulse rounded" />
        </div>
      </div>
    </div>
  );
}
