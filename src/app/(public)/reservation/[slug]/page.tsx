import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { ReservationForm } from "@/components/reservations/reservation-form";
import { Price } from "@/components/vehicles/price";
import { getMyCustomer } from "@/features/account/queries";
import { getCurrentUser } from "@/features/auth/session";
import { getPublicVehicle, type PublicVehicle } from "@/features/catalogue/queries";
import { referenceFromSlug, vehiclePath } from "@/features/catalogue/vehicle-url";
import { getReservationQuote } from "@/features/reservations/queries";
import { formatHours } from "@/features/reservations/rules";
import { restrictedRobots } from "@/features/seo/metadata";
import { getPublicSettings, type PublicSettings } from "@/features/site/settings";
import { vehicleImageUrl } from "@/features/vehicles/images";
import { formatMoney } from "@/utils/money";
import { formatSenegalDisplay, telLink } from "@/utils/phone";

export const metadata: Metadata = {
  title: "Réserver un véhicule",
  robots: restrictedRobots({ follow: true }),
};

/**
 * Coquille statique commune (gabarit public, dont la navigation qui lit le chemin) : une seule
 * adresse factice suffit, le contenu propre au véhicule est rendu à la demande sous Suspense.
 */
export function generateStaticParams() {
  return [{ slug: "aucun-vehicule" }];
}

/** Module de réservation (section 4.5, FA-078) : acompte affiché avant la soumission. */
export default function ReservationPage({ params }: PageProps<"/reservation/[slug]">) {
  return (
    <div className="container-page py-10 lg:py-14">
      {/* Hauteur d'écran réservée pendant le chargement (audit BUG-005, FA-264). */}
      <Suspense fallback={<div className="bg-muted min-h-svh animate-pulse rounded-md" />}>
        <ReservationContent params={params} />
      </Suspense>
    </div>
  );
}

async function ReservationContent({
  params,
}: {
  params: PageProps<"/reservation/[slug]">["params"];
}) {
  const reference = referenceFromSlug((await params).slug);
  if (!reference) notFound();
  const [result, settings] = await Promise.all([getPublicVehicle(reference), getPublicSettings()]);
  if (!result.ok)
    return (
      <UnavailableNotice
        phoneE164={settings.phoneE164}
        phoneSecondaryE164={settings.phoneSecondaryE164}
      />
    );
  if (!result.data) notFound();
  const { vehicle } = result.data;
  const title = [vehicle.brand_name, vehicle.model_name, vehicle.version, vehicle.year]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <Link
        href={vehiclePath(vehicle)}
        className="text-brand-gray-dark/80 hover:text-brand-black mb-6 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" /> Retour à la fiche du véhicule
      </Link>
      <h1 className="font-display text-brand-black text-3xl font-semibold tracking-tight sm:text-4xl">
        Réserver ce véhicule
      </h1>
      {/* grid-cols-1 : colonne bornée à la largeur de l'écran sur mobile (audit BUG-004, FA-262). */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr] [&>*]:min-w-0">
        <VehicleSummary vehicle={vehicle} title={title} />
        <ReservationPanel vehicle={vehicle} settings={settings} />
      </div>
    </>
  );
}

function VehicleSummary({ vehicle, title }: { vehicle: PublicVehicle; title: string }) {
  return (
    <aside className="flex flex-col gap-5 self-start lg:sticky lg:top-24">
      <Image
        src={vehicleImageUrl(vehicle.cover_image_path)}
        alt={vehicle.cover_image_alt ?? title}
        width={640}
        height={420}
        sizes="(max-width: 1024px) 100vw, 40vw"
        loading="eager"
        className="bg-muted aspect-[3/2] w-full rounded-sm object-cover"
      />
      <div>
        <p className="font-display text-brand-black text-2xl font-semibold">{title}</p>
        <p className="text-brand-gray-dark/70 text-sm">Réf. {vehicle.reference}</p>
      </div>
      <Price
        amountMinor={vehicle.price_minor}
        currency={{ code: vehicle.currency_code, decimals: vehicle.currency_decimals }}
        className="text-brand-black text-2xl"
      />
    </aside>
  );
}

async function ReservationPanel({
  vehicle,
  settings,
}: {
  vehicle: PublicVehicle;
  settings: PublicSettings;
}) {
  const [quote, user] = await Promise.all([getReservationQuote(vehicle.id), getCurrentUser()]);
  const phoneLink = (phone: string) => (
    <a href={telLink(phone)} className="font-medium underline underline-offset-4">
      {formatSenegalDisplay(phone)}
    </a>
  );
  // FA-249 : le second numéro, s'il existe, est proposé à la suite du principal.
  const call = settings.phoneSecondaryE164 ? (
    <>
      {phoneLink(settings.phoneE164)} ou au {phoneLink(settings.phoneSecondaryE164)}
    </>
  ) : (
    phoneLink(settings.phoneE164)
  );

  if (!quote || quote.status !== "open" || quote.depositMinor === null) {
    return (
      <div className="bg-brand-gray-light self-start rounded-md p-6 text-sm leading-relaxed">
        {quote?.status === "unavailable" ? (
          <p>Ce véhicule n&apos;est plus disponible à la réservation.</p>
        ) : (
          <p>La réservation en ligne n&apos;est pas encore ouverte pour ce véhicule.</p>
        )}
        <p className="mt-2">Contactez-nous au {call} : nous vous conseillons volontiers.</p>
      </div>
    );
  }

  const deposit = formatMoney(quote.depositMinor, quote.currency);
  const customer = user?.role === "customer" ? await getMyCustomer(user.id) : null;
  const defaults = {
    firstName: customer?.first_name ?? "",
    lastName: customer?.last_name ?? "",
    phone: customer?.phone_e164 ?? "",
    email: customer?.email ?? (user?.role === "customer" ? (user.email ?? "") : ""),
  };

  return (
    <div className="grid content-start gap-6">
      <section aria-labelledby="acompte" className="bg-brand-black rounded-md p-6 text-white">
        <h2 id="acompte" className="font-display text-brand-gold text-xl font-semibold">
          Acompte de réservation
        </h2>
        {/* Montant insécable (espaces fines) : taille réduite sur mobile, coupure en dernier recours. */}
        <p className="font-display mt-2 text-3xl font-semibold [overflow-wrap:anywhere] sm:text-4xl">
          {deposit}
        </p>
        <p className="mt-3 text-white/80">
          Votre demande est d&apos;abord vérifiée par notre équipe, qui vous communique les
          modalités de paiement. Le véhicule vous est réservé dès que l&apos;acompte est confirmé
          {quote.validityHours ? `, pour ${formatHours(quote.validityHours)}` : ""}.
        </p>
      </section>

      {settings.cancellationTerms || settings.refundTerms ? (
        <section className="bg-brand-gray-light rounded-md p-6 leading-relaxed">
          {settings.cancellationTerms ? (
            <>
              <h2 className="font-semibold">Annulation</h2>
              <p className="mt-1 whitespace-pre-line">{settings.cancellationTerms}</p>
            </>
          ) : null}
          {settings.refundTerms ? (
            <>
              <h2 className="mt-4 font-semibold">Remboursement</h2>
              <p className="mt-1 whitespace-pre-line">{settings.refundTerms}</p>
            </>
          ) : null}
        </section>
      ) : null}

      <div>
        <ReservationForm
          vehicleId={vehicle.id}
          depositLabel={deposit}
          defaults={defaults}
          signedIn={user?.role === "customer"}
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
        />
      </div>
    </div>
  );
}
