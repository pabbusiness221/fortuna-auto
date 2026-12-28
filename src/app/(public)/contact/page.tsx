import { Clock, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ContactButtons } from "@/components/layout/contact-buttons";
import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactForm } from "@/components/site/contact-form";
import { ToComplete } from "@/components/site/legal-page";
import { PageHero } from "@/components/site/page-hero";
import { contactTitle, pageMetadata } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";
import { subjectForVehicle } from "@/schemas/contact";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSettings();
  return pageMetadata({
    title: contactTitle(settings.city),
    description:
      "Contactez AXIS AUTO par WhatsApp, par téléphone ou via le formulaire : achat, réservation, courtage, importation de voiture ou pièce détachée.",
    path: "/contact",
  });
}

/** Page Contact (FA-026, FA-027, FA-028) et retrait au point de vente (section 4.10). */
export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const settings = await getPublicSettings();

  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Contact", path: "/contact" }]} />
      <PageHero
        title="Parlons de votre projet"
        intro="WhatsApp et téléphone sont les moyens les plus rapides de nous joindre. Vous pouvez aussi nous écrire ci-dessous."
      />

      <Section>
        <div className="grid gap-12 lg:grid-cols-[3fr_2fr]">
          <div>
            <h2 className="font-display text-brand-black text-2xl font-semibold">Nous écrire</h2>
            <div className="mt-6">
              <Suspense
                fallback={<div className="bg-brand-gray-light h-96 animate-pulse rounded-md" />}
              >
                <ContactFormWithSubject searchParams={searchParams} />
              </Suspense>
            </div>
          </div>
          <aside className="flex flex-col gap-6">
            <div className="bg-brand-gray-light rounded-md p-6 sm:p-8">
              <h2 className="font-display text-brand-black text-xl font-semibold">
                Nous joindre directement
              </h2>
              <ContactButtons
                phoneE164={settings.phoneE164}
                phoneSecondaryE164={settings.phoneSecondaryE164}
                whatsappMessage={`Bonjour ${settings.companyName}, je souhaite des informations.`}
                stacked
                className="mt-5"
              />
              {settings.contactEmail && (
                <p className="mt-4 text-sm">
                  E-mail :{" "}
                  <a href={`mailto:${settings.contactEmail}`} className="underline">
                    {settings.contactEmail}
                  </a>
                </p>
              )}
            </div>
          </aside>
        </div>
      </Section>

      <Section
        id="retrait"
        tone="muted"
        title="Retrait au point de vente"
        intro="Votre véhicule vous est remis au point de vente. Aucune livraison à domicile n'est proposée pour le moment."
      >
        <dl className="grid gap-x-12 gap-y-10 md:grid-cols-2">
          <InfoBlock icon={<MapPin aria-hidden />} title="Adresse du point de vente">
            <ToComplete value={settings.address} />
          </InfoBlock>
          <InfoBlock icon={<Clock aria-hidden />} title="Horaires">
            <ToComplete value={settings.openingHours} />
          </InfoBlock>
          <InfoBlock title="Conditions de retrait">
            Précisées lors de la confirmation de votre réservation ou de votre achat.
          </InfoBlock>
          <InfoBlock title="Documents à fournir et remise des clés">
            La liste des documents et les modalités de remise des clés vous sont communiquées avant
            le rendez-vous de retrait.
          </InfoBlock>
        </dl>
      </Section>
    </>
  );
}

async function ContactFormWithSubject({
  searchParams,
}: {
  searchParams: PageProps<"/contact">["searchParams"];
}) {
  const { vehicule } = await searchParams;
  return (
    <ContactForm
      defaultSubject={subjectForVehicle(typeof vehicule === "string" ? vehicule : undefined)}
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
    />
  );
}

function InfoBlock({
  icon,
  title,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-brand-black [&_svg]:text-brand-gold-deep flex items-center gap-2 text-xl font-semibold [&_svg]:size-6">
        {icon}
        {title}
      </dt>
      <dd className="text-muted-foreground mt-2 max-w-prose text-lg">{children}</dd>
    </div>
  );
}
