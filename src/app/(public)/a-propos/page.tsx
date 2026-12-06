import type { Metadata } from "next";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { PageHero } from "@/components/site/page-hero";
import { pageMetadata } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";

export const metadata: Metadata = pageMetadata({
  title: "À propos",
  description:
    "FORTUNA AUTO, entreprise sénégalaise de vente, de courtage et d'importation de voitures neuves et d'occasion.",
  path: "/a-propos",
});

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

      <ContactCta
        title="Faisons connaissance"
        whatsappMessage="je souhaite en savoir plus sur vos services."
      />
    </>
  );
}
