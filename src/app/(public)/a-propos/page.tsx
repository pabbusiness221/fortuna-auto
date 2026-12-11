import type { Metadata } from "next";
import Link from "next/link";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { PageHero } from "@/components/site/page-hero";
import { aboutTitle, pageMetadata } from "@/features/seo/metadata";
import { ABOUT_FAQ } from "@/features/site/service-content";
import { getPublicSettings } from "@/features/site/settings";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSettings();
  return pageMetadata({
    title: aboutTitle(settings.city),
    description:
      "AXIS AUTO, entreprise sénégalaise de vente, de courtage et d'importation de voitures neuves et d'occasion, et de pièces détachées.",
    path: "/a-propos",
  });
}

/**
 * Page À propos (FA-024). Texte limité à la présentation du cahier des charges (sections 1 et 2) :
 * l'historique et l'équipe seront ajoutés quand le propriétaire les aura fournis.
 */
export default async function AProposPage() {
  const settings = await getPublicSettings();

  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "À propos", path: "/a-propos" }]} />
      <PageHero eyebrow="À propos" title={settings.companyName} intro={settings.slogan} />

      <Section eyebrow="Qui sommes-nous" title="Vente, courtage et importation automobile">
        <div className="text-brand-gray-dark max-w-3xl space-y-4 text-lg">
          <p>
            {settings.companyName} accompagne ses clients au Sénégal dans l&apos;achat de véhicules
            neufs et d&apos;occasion : vente de véhicules disponibles, recherche sur mesure
            (courtage) et importation depuis l&apos;Europe, l&apos;Asie, l&apos;Amérique et les
            Émirats arabes unis.
          </p>
          <p>
            Notre ambition : vous présenter des véhicules clairement décrits, répondre rapidement à
            vos demandes et vous tenir informé de chaque étape, jusqu&apos;à la remise des clés.
          </p>
        </div>
      </Section>

      <Section
        tone="muted"
        eyebrow="Notre façon de travailler"
        title="Ce sur quoi vous pouvez compter"
      >
        <ul className="text-brand-gray-dark grid max-w-4xl gap-6 md:grid-cols-3">
          <li className="rounded-xl bg-white p-6 shadow-xs">
            <h3 className="font-display text-brand-black text-lg font-bold">Des fiches claires</h3>
            <p className="mt-2">
              Chaque voiture du{" "}
              <Link href="/vehicules" className="text-brand-gold-deep font-semibold underline">
                catalogue
              </Link>{" "}
              a sa référence, ses caractéristiques, son prix dans sa devise et sa disponibilité.
            </p>
          </li>
          <li className="rounded-xl bg-white p-6 shadow-xs">
            <h3 className="font-display text-brand-black text-lg font-bold">Un suivi daté</h3>
            <p className="mt-2">
              Réservations,{" "}
              <Link href="/courtage" className="text-brand-gold-deep font-semibold underline">
                courtage
              </Link>{" "}
              et{" "}
              <Link href="/importation" className="text-brand-gold-deep font-semibold underline">
                importations
              </Link>{" "}
              ont un statut suivi, consultable dans votre espace client.
            </p>
          </li>
          <li className="rounded-xl bg-white p-6 shadow-xs">
            <h3 className="font-display text-brand-black text-lg font-bold">Un contact direct</h3>
            <p className="mt-2">
              WhatsApp, téléphone ou formulaire : un interlocuteur vous répond, et votre voiture
              vous est remise au point de vente.
            </p>
          </li>
        </ul>
      </Section>

      <Section eyebrow="Questions fréquentes" title="AXIS AUTO en questions">
        <Faq items={ABOUT_FAQ} />
      </Section>

      <ContactCta
        title="Faisons connaissance"
        whatsappMessage="je souhaite en savoir plus sur vos services."
      />
    </>
  );
}
