import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { BrokerageFormSection } from "@/components/brokerage/brokerage-form-section";
import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { CheckList } from "@/components/site/check-list";
import { ImportMap } from "@/components/site/import-map";
import { Steps } from "@/components/site/steps";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/features/seo/metadata";
import { IMPORT_STEPS } from "@/features/site/content";
import {
  IMPORT_DELAY_FACTORS,
  IMPORT_DOCUMENTS,
  IMPORT_FAQ,
  IMPORT_PHASES,
  IMPORT_QUOTE_ITEMS,
} from "@/features/site/service-content";

export const metadata: Metadata = pageMetadata(
  {
    title: "Importation de voitures au Sénégal",
    description:
      "AXIS AUTO importe votre voiture depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis et suit chaque étape jusqu'à sa remise au Sénégal.",
    path: "/importation",
  },
  { ownImage: true },
);

/** Service d'importation (FA-025, section 4.7), avec formulaire de demande (FA-246). */
export default function ImportationPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Importation", path: "/importation" }]} />
      {/* La carte vue de Dakar tient lieu de bandeau : c'est le sujet de la page (FA-280). */}
      <div className="dark bg-brand-black overflow-hidden text-white">
        <div className="container-page grid items-center gap-x-12 gap-y-8 pt-10 pb-12 lg:grid-cols-[6fr_6fr] lg:py-6">
          <div>
            <h1 className="font-display text-[2rem] leading-[1.04] font-semibold text-balance sm:text-5xl">
              Votre voiture importée, suivie étape par étape
            </h1>
            <p className="mt-5 max-w-prose text-base text-white/75 sm:text-lg">
              Nous importons votre véhicule depuis l&apos;Europe, l&apos;Asie, l&apos;Amérique et
              les Émirats arabes unis, jusqu&apos;à sa remise au Sénégal.
            </p>
            <Button asChild size="lg" className="mt-8">
              <a href="#demande">Demander une importation</a>
            </Button>
          </div>
          <ImportMap className="lg:-mr-8 lg:w-[calc(100%+2rem)]" />
        </div>
      </div>

      <Section
        title="Importer une voiture, en quatre temps"
        intro="Vous gardez un seul interlocuteur, de la recherche du véhicule jusqu'à la remise des clés au point de vente."
      >
        <Steps items={IMPORT_PHASES} columns={2} />
      </Section>

      <Section
        id="parcours"
        tone="muted"
        title="13 étapes, de la demande à la clôture"
        intro="Chaque changement d'étape est enregistré avec sa date : vous savez à tout moment où en est votre dossier."
      >
        <ol className="gap-x-12 sm:columns-2 lg:columns-3">
          {IMPORT_STEPS.map((step, i) => (
            <li
              key={step.status}
              className="border-brand-black/15 flex break-inside-avoid items-baseline gap-4 border-b py-4"
            >
              <span className="font-display text-brand-gold-deep w-8 shrink-0 text-xl font-semibold tabular-nums">
                {i + 1}
              </span>
              <span className="text-lg font-medium">{step.label}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        split
        title="Ce que comprend votre devis"
        intro="Avant tout achat, vous recevez une proposition qui détaille chaque poste. Chaque montant est indiqué dans sa devise d'origine, sans conversion implicite."
      >
        <CheckList items={IMPORT_QUOTE_ITEMS} />
      </Section>

      <Section
        tone="muted"
        split
        title="Les documents et informations à prévoir"
        intro="Une demande complète nous permet de lancer la recherche plus vite. La liste exacte des pièces vous est précisée pour votre dossier."
      >
        <CheckList items={IMPORT_DOCUMENTS} />
      </Section>

      <Section
        split
        title="De quoi dépend la durée d'une importation"
        intro="Chaque importation est différente : nous ne promettons pas de délai standard. La durée prévue vous est indiquée pour votre dossier, et chaque étape franchie est datée."
      >
        <CheckList items={IMPORT_DELAY_FACTORS} />
      </Section>

      <Section tone="muted" split title="Règles d'importation">
        <div className="max-w-prose space-y-4 text-lg">
          <p>
            Les règles applicables à l&apos;importation au Sénégal (âge maximal des véhicules,
            documents douaniers, taxes) évoluent. Elles sont vérifiées auprès des autorités
            sénégalaises avant chaque opération.
          </p>
          <p>
            Votre devis détaille le prix du véhicule et les frais (transport, assurance, douane,
            transit), dans la devise d&apos;origine de chaque dépense.
          </p>
          <p>
            Vous préférez une voiture déjà disponible ?{" "}
            <Link href="/vehicules" className="text-brand-gold-deep font-semibold underline">
              Consultez le catalogue
            </Link>
            . Vous ne savez pas encore quel modèle choisir ?{" "}
            <Link href="/courtage" className="text-brand-gold-deep font-semibold underline">
              Confiez-nous votre recherche
            </Link>
            .
          </p>
        </div>
      </Section>

      <Section
        id="demande"
        split
        title="Envoyez votre demande d'importation"
        intro="Décrivez la voiture souhaitée et votre budget : un conseiller vous recontacte avec une proposition détaillée. Rien n'est acheté sans votre accord."
      >
        <Suspense fallback={<p className="text-sm">Chargement du formulaire…</p>}>
          <BrokerageFormSection kind="import" />
        </Suspense>
      </Section>

      <Section tone="muted" split title="L'importation en questions">
        <Faq items={IMPORT_FAQ} />
      </Section>

      <ContactCta
        title="Un véhicule à importer ?"
        whatsappMessage="je souhaite importer un véhicule."
      />
    </>
  );
}
