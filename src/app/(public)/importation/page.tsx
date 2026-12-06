import type { Metadata } from "next";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { PageHero } from "@/components/site/page-hero";
import { pageMetadata } from "@/features/seo/metadata";
import { IMPORT_REGIONS, IMPORT_STEPS } from "@/features/site/content";

export const metadata: Metadata = pageMetadata({
  title: "Importation de voitures au Sénégal",
  description:
    "FORTUNA AUTO importe votre voiture depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis et suit chaque étape jusqu'à sa remise au Sénégal.",
  path: "/importation",
});

/** Service d'importation (FA-025, section 4.7). */
export default function ImportationPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Importation", path: "/importation" }]} />
      <PageHero
        eyebrow="Importation"
        title="Votre voiture importée, suivie étape par étape"
        intro={`Nous importons votre véhicule depuis ${IMPORT_REGIONS.slice(0, -1).join(", ")} et les ${IMPORT_REGIONS.at(-1)}, jusqu'à sa remise au Sénégal.`}
      />

      <Section
        eyebrow="Le parcours"
        title="13 étapes, de la demande à la clôture"
        intro="Chaque changement d'étape est enregistré avec sa date : vous savez à tout moment où en est votre dossier."
      >
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {IMPORT_STEPS.map((step, i) => (
            <li
              key={step.status}
              className="bg-brand-gray-light flex items-center gap-4 rounded-xl p-4"
            >
              <span className="bg-brand-black text-brand-gold flex size-10 shrink-0 items-center justify-center rounded-full font-bold tabular-nums">
                {i + 1}
              </span>
              <span className="text-brand-black font-medium">{step.label}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="muted" eyebrow="Bon à savoir" title="Règles d'importation">
        <div className="text-brand-gray-dark max-w-3xl space-y-4">
          <p>
            Les règles applicables à l&apos;importation au Sénégal (âge maximal des véhicules,
            documents douaniers, taxes) évoluent. Elles sont vérifiées auprès des autorités
            sénégalaises avant chaque opération.
          </p>
          <p>
            Votre devis détaille le prix du véhicule et les frais (transport, assurance, douane,
            transit), dans la devise d&apos;origine de chaque dépense.
          </p>
        </div>
      </Section>

      <ContactCta
        title="Un véhicule à importer ?"
        whatsappMessage="je souhaite importer un véhicule."
      />
    </>
  );
}
