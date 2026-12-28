import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { CheckList } from "@/components/site/check-list";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { PageHero } from "@/components/site/page-hero";
import { Steps } from "@/components/site/steps";
import { BrokerageFormSection } from "@/components/brokerage/brokerage-form-section";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/features/seo/metadata";
import { BROKERAGE_CRITERIA } from "@/features/site/content";
import {
  BROKERAGE_DELAY_FACTORS,
  BROKERAGE_FAQ,
  BROKERAGE_PROPOSAL_ITEMS,
} from "@/features/site/service-content";

export const metadata: Metadata = pageMetadata(
  {
    title: "Courtage automobile au Sénégal",
    description:
      "Confiez vos critères et votre budget à AXIS AUTO : nous recherchons pour vous la voiture neuve ou d'occasion qui vous correspond, au Sénégal ou à l'étranger.",
    path: "/courtage",
  },
  { ownImage: true },
);

/** Service de courtage (FA-025, section 4.6), avec accès direct au formulaire (FA-248). */
export default function CourtagePage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Courtage", path: "/courtage" }]} />
      <PageHero
        title="Nous trouvons la voiture qui vous correspond"
        intro="Vous ne trouvez pas votre véhicule dans notre catalogue ? Donnez-nous vos critères : nous le recherchons pour vous."
      >
        <Button asChild size="lg" className="mt-6">
          <a href="#demande">Demander une recherche</a>
        </Button>
      </PageHero>

      <Section
        split
        title="Les critères que vous nous confiez"
        intro="Plus votre demande est précise, plus notre recherche est rapide."
      >
        <CheckList items={BROKERAGE_CRITERIA} />
      </Section>

      <Section tone="muted" title="Comment se déroule le courtage">
        <Steps
          items={[
            {
              title: "Votre demande",
              text: "Vous nous transmettez vos critères et votre budget.",
            },
            {
              title: "Notre recherche",
              text: "Nous recherchons les véhicules qui y répondent.",
            },
            {
              title: "Notre proposition",
              text: "Nous vous présentons le véhicule retenu. Vous décidez de donner suite.",
            },
          ]}
        />
      </Section>

      <Section
        split
        title="Ce que comprend notre proposition"
        intro="Pour chaque véhicule retenu, vous savez exactement ce qui vous est proposé avant de décider."
      >
        <CheckList items={BROKERAGE_PROPOSAL_ITEMS} />
      </Section>

      <Section
        tone="muted"
        split
        title="De quoi dépend la durée de la recherche"
        intro="Nous ne promettons pas de délai standard : il dépend surtout de votre demande et du marché."
      >
        <CheckList items={BROKERAGE_DELAY_FACTORS} />
        <p className="mt-8 max-w-prose">
          La voiture idéale est peut-être déjà disponible :{" "}
          <Link href="/vehicules" className="text-brand-gold-deep font-semibold underline">
            parcourez le catalogue
          </Link>
          . Si elle se trouve à l&apos;étranger, nous pouvons aussi{" "}
          <Link href="/importation" className="text-brand-gold-deep font-semibold underline">
            l&apos;importer jusqu&apos;au Sénégal
          </Link>
          .
        </p>
      </Section>

      <Section
        id="demande"
        split
        title="Envoyez votre demande de courtage"
        intro="Indiquez vos critères et votre budget : un conseiller vous recontacte avec une proposition. Vous décidez ensuite d'y donner suite."
      >
        <Suspense fallback={<p className="text-sm">Chargement du formulaire…</p>}>
          <BrokerageFormSection kind="search" />
        </Suspense>
      </Section>

      <Section tone="muted" split title="Le courtage en questions">
        <Faq items={BROKERAGE_FAQ} />
      </Section>

      <ContactCta
        title="Confiez-nous votre recherche"
        whatsappMessage="je souhaite confier une recherche de véhicule (courtage)."
      />
    </>
  );
}
