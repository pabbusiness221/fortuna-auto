import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { BrokerageFormSection } from "@/components/brokerage/brokerage-form-section";
import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { CheckList } from "@/components/site/check-list";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/features/seo/metadata";
import { IMPORT_REGIONS, IMPORT_STEPS } from "@/features/site/content";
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
      "FORTUNA AUTO importe votre voiture depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis et suit chaque étape jusqu'à sa remise au Sénégal.",
    path: "/importation",
  },
  { ownImage: true },
);

/** Service d'importation (FA-025, section 4.7), avec formulaire de demande (FA-246). */
export default function ImportationPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Importation", path: "/importation" }]} />
      <PageHero
        eyebrow="Importation"
        title="Votre voiture importée, suivie étape par étape"
        intro={`Nous importons votre véhicule depuis ${IMPORT_REGIONS.slice(0, -1).join(", ")} et les ${IMPORT_REGIONS.at(-1)}, jusqu'à sa remise au Sénégal.`}
      >
        <Button asChild size="lg" className="mt-8 h-12 text-base">
          <a href="#demande">Demander une importation</a>
        </Button>
      </PageHero>

      <Section
        eyebrow="Comment ça marche"
        title="Importer une voiture, en quatre temps"
        intro="Vous gardez un seul interlocuteur, de la recherche du véhicule jusqu'à la remise des clés au point de vente."
      >
        <ol className="grid gap-6 md:grid-cols-2">
          {IMPORT_PHASES.map((phase) => (
            <li key={phase.title} className="rounded-xl border border-black/10 p-6">
              <h3 className="font-display text-brand-black text-lg font-bold">{phase.title}</h3>
              <p className="text-brand-gray-dark mt-2">{phase.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        tone="muted"
        eyebrow="Le parcours"
        title="13 étapes, de la demande à la clôture"
        intro="Chaque changement d'étape est enregistré avec sa date : vous savez à tout moment où en est votre dossier."
      >
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {IMPORT_STEPS.map((step, i) => (
            <li key={step.status} className="flex items-center gap-4 rounded-xl bg-white p-4">
              <span className="bg-brand-black text-brand-gold flex size-10 shrink-0 items-center justify-center rounded-full font-bold tabular-nums">
                {i + 1}
              </span>
              <span className="text-brand-black font-medium">{step.label}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        eyebrow="Le devis"
        title="Ce que comprend votre devis"
        intro="Avant tout achat, vous recevez une proposition qui détaille chaque poste. Chaque montant est indiqué dans sa devise d'origine, sans conversion implicite."
      >
        <CheckList items={IMPORT_QUOTE_ITEMS} />
      </Section>

      <Section
        tone="muted"
        eyebrow="Avant de commencer"
        title="Les documents et informations à prévoir"
        intro="Une demande complète nous permet de lancer la recherche plus vite. La liste exacte des pièces vous est précisée pour votre dossier."
      >
        <CheckList items={IMPORT_DOCUMENTS} />
      </Section>

      <Section
        eyebrow="Les délais"
        title="De quoi dépend la durée d'une importation"
        intro="Chaque importation est différente : nous ne promettons pas de délai standard. La durée prévue vous est indiquée pour votre dossier, et chaque étape franchie est datée."
      >
        <CheckList items={IMPORT_DELAY_FACTORS} />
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
        eyebrow="Formulaire"
        title="Envoyez votre demande d'importation"
        intro="Décrivez la voiture souhaitée et votre budget : un conseiller vous recontacte avec une proposition détaillée. Rien n'est acheté sans votre accord."
      >
        <div className="max-w-3xl rounded-2xl border bg-white p-6">
          <Suspense fallback={<p className="text-sm">Chargement du formulaire…</p>}>
            <BrokerageFormSection kind="import" />
          </Suspense>
        </div>
      </Section>

      <Section tone="muted" eyebrow="Questions fréquentes" title="L'importation en questions">
        <Faq items={IMPORT_FAQ} />
      </Section>

      <ContactCta
        title="Un véhicule à importer ?"
        whatsappMessage="je souhaite importer un véhicule."
      />
    </>
  );
}
