import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { PartAvailabilityBadge } from "@/components/parts/part-availability-badge";
import { PartReservationForm } from "@/components/parts/part-reservation-form";
import { Price } from "@/components/vehicles/price";
import { getMyCustomer } from "@/features/account/queries";
import { getCurrentUser } from "@/features/auth/session";
import { partImageUrl } from "@/features/parts/images";
import { getPublicPart, type PublicPart } from "@/features/parts/public-queries";
import { partPath, partReferenceFromSlug } from "@/features/parts/url";
import { restrictedRobots } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";
import { formatSenegalDisplay, telLink } from "@/utils/phone";

export const metadata: Metadata = {
  title: "Réserver une pièce",
  robots: restrictedRobots({ follow: true }),
};

/** Coquille statique commune ; le contenu propre à la pièce est rendu à la demande. */
export function generateStaticParams() {
  return [{ slug: "aucune-piece" }];
}

/** Réservation en ligne d'une pièce (FA-256) : sans acompte, retrait ou livraison. */
export default function PartReservationPage({
  params,
}: PageProps<"/pieces-detachees/[slug]/reserver">) {
  return (
    <div className="container-page py-10 lg:py-14">
      {/* Hauteur d'écran réservée pendant le chargement (audit BUG-005, FA-264). */}
      <Suspense fallback={<div className="bg-muted min-h-svh animate-pulse rounded-2xl" />}>
        <ReservationContent params={params} />
      </Suspense>
    </div>
  );
}

async function ReservationContent({
  params,
}: {
  params: PageProps<"/pieces-detachees/[slug]/reserver">["params"];
}) {
  const reference = partReferenceFromSlug((await params).slug);
  if (!reference) notFound();
  const [result, settings] = await Promise.all([getPublicPart(reference), getPublicSettings()]);
  if (!result.ok)
    return (
      <UnavailableNotice
        phoneE164={settings.phoneE164}
        phoneSecondaryE164={settings.phoneSecondaryE164}
      />
    );
  if (!result.data) notFound();
  const { part } = result.data;

  return (
    <>
      <Link
        href={partPath(part)}
        className="text-brand-gray-dark/80 hover:text-brand-black mb-6 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" /> Retour à la fiche de la pièce
      </Link>
      <h1 className="font-display text-brand-black text-3xl font-bold tracking-tight sm:text-4xl">
        Réserver cette pièce
      </h1>
      {/* grid-cols-1 : colonne bornée à la largeur de l'écran sur mobile (audit BUG-004, FA-262). */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr] [&>*]:min-w-0">
        <PartSummary part={part} />
        {part.availability === "out_of_stock" ? (
          <div className="bg-brand-gray-light self-start rounded-2xl p-6 text-sm leading-relaxed">
            <p>Cette pièce est épuisée : elle ne peut pas être réservée en ligne.</p>
            <p className="mt-2">
              Envoyez-nous une demande depuis{" "}
              <Link href={`${partPath(part)}#demande`} className="font-medium underline">
                la fiche de la pièce
              </Link>{" "}
              ou appelez le{" "}
              <a href={telLink(settings.phoneE164)} className="font-medium underline">
                {formatSenegalDisplay(settings.phoneE164)}
              </a>
              .
            </p>
          </div>
        ) : (
          <ReservationPanel part={part} />
        )}
      </div>
    </>
  );
}

function PartSummary({ part }: { part: PublicPart }) {
  return (
    <aside className="flex flex-col gap-4 self-start rounded-2xl border bg-white p-4">
      <Image
        src={partImageUrl(part.cover_image_path)}
        alt={part.cover_image_alt ?? part.name}
        width={640}
        height={480}
        unoptimized
        className="bg-muted aspect-4/3 w-full rounded-xl object-cover"
      />
      <div>
        <PartAvailabilityBadge availability={part.availability} />
        <p className="text-brand-black mt-2 text-lg font-bold">{part.name}</p>
        <p className="text-brand-gray-dark/70 text-sm">
          {part.compatible_brand_name ?? "Toutes marques"} · Réf. {part.reference}
        </p>
      </div>
      {part.price_minor === null ? (
        <p className="text-brand-black text-xl font-bold">Prix sur demande</p>
      ) : (
        <Price
          amountMinor={part.price_minor}
          currency={{ code: part.currency_code, decimals: part.currency_decimals }}
          className="text-brand-black text-2xl"
        />
      )}
    </aside>
  );
}

async function ReservationPanel({ part }: { part: PublicPart }) {
  const user = await getCurrentUser();
  const customer = user?.role === "customer" ? await getMyCustomer(user.id) : null;
  const defaults = {
    firstName: customer?.first_name ?? "",
    lastName: customer?.last_name ?? "",
    phone: customer?.phone_e164 ?? "",
    email: customer?.email ?? (user?.role === "customer" ? (user.email ?? "") : ""),
  };

  return (
    <div className="grid content-start gap-6">
      <section aria-labelledby="deroulement" className="bg-brand-black rounded-2xl p-6 text-white">
        <h2
          id="deroulement"
          className="text-brand-gold text-sm font-semibold tracking-wide uppercase"
        >
          Sans paiement en ligne
        </h2>
        <p className="mt-3 text-sm text-white/80">
          Un conseiller vérifie votre demande puis vous confirme le prix, les frais de livraison
          s&apos;il y a lieu, et la date limite de retrait ou de livraison. La pièce vous est
          réservée dès cette confirmation.
          {part.availability === "on_order"
            ? " Cette pièce est sur commande : le délai vous est indiqué avec la confirmation."
            : ""}
        </p>
      </section>
      <div className="rounded-2xl border bg-white p-6">
        <PartReservationForm
          partId={part.id}
          unitPriceMinor={part.price_minor}
          currency={{ code: part.currency_code, decimals: part.currency_decimals }}
          defaults={defaults}
          signedIn={user?.role === "customer"}
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
        />
      </div>
    </div>
  );
}
