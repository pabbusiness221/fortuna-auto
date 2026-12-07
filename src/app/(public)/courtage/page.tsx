import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { CheckList } from "@/components/site/check-list";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { PageHero } from "@/components/site/page-hero";
import { BrokerageRequestForm } from "@/components/brokerage/brokerage-request-form";
import { pageMetadata } from "@/features/seo/metadata";
import { getMyCustomer } from "@/features/account/queries";
import { getCurrentUser } from "@/features/auth/session";
import { listOriginCountries } from "@/features/imports/reference-queries";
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
      "Confiez vos critères et votre budget à FORTUNA AUTO : nous recherchons pour vous la voiture neuve ou d'occasion qui vous correspond, au Sénégal ou à l'étranger.",
    path: "/courtage",
  },
  { ownImage: true },
);

/** Service de courtage (FA-025, section 4.6). */
export default function CourtagePage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Courtage", path: "/courtage" }]} />
      <PageHero
        eyebrow="Courtage"
        title="Nous trouvons la voiture qui vous correspond"
        intro="Vous ne trouvez pas votre véhicule dans notre catalogue ? Donnez-nous vos critères : nous le recherchons pour vous."
      />

      <Section
        eyebrow="Votre demande"
        title="Les critères que vous nous confiez"
        intro="Plus votre demande est précise, plus notre recherche est rapide."
      >
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BROKERAGE_CRITERIA.map((c) => (
            <li key={c} className="bg-brand-gray-light flex items-start gap-3 rounded-xl p-4">
              <Check className="text-brand-gold-deep mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="text-brand-black">{c}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="muted" eyebrow="Ensuite" title="Comment se déroule le courtage">
        <ol className="text-brand-gray-dark grid gap-6 md:grid-cols-3">
          {[
            ["Votre demande", "Vous nous transmettez vos critères et votre budget."],
            ["Notre recherche", "Nous recherchons les véhicules qui y répondent."],
            [
              "Notre proposition",
              "Nous vous présentons le véhicule retenu ; vous décidez de donner suite.",
            ],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-xl bg-white p-6 shadow-xs">
              <p className="text-brand-gold-deep text-sm font-bold">Étape {i + 1}</p>
              <h3 className="font-display text-brand-black mt-2 text-lg font-bold">{title}</h3>
              <p className="mt-2">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        eyebrow="La proposition"
        title="Ce que comprend notre proposition"
        intro="Pour chaque véhicule retenu, vous savez exactement ce qui vous est proposé avant de décider."
      >
        <CheckList items={BROKERAGE_PROPOSAL_ITEMS} />
      </Section>

      <Section
        tone="muted"
        eyebrow="La durée"
        title="De quoi dépend la durée de la recherche"
        intro="Nous ne promettons pas de délai standard : il dépend surtout de votre demande et du marché."
      >
        <CheckList items={BROKERAGE_DELAY_FACTORS} />
        <p className="text-brand-gray-dark mt-8 max-w-3xl">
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

      <Section id="demande" eyebrow="Formulaire" title="Envoyez votre demande de courtage">
        <div className="max-w-3xl rounded-2xl border bg-white p-6">
          <Suspense fallback={<p className="text-sm">Chargement du formulaire…</p>}>
            <BrokerageFormSection />
          </Suspense>
        </div>
      </Section>

      <Section tone="muted" eyebrow="Questions fréquentes" title="Le courtage en questions">
        <Faq items={BROKERAGE_FAQ} />
      </Section>

      <ContactCta
        title="Confiez-nous votre recherche"
        whatsappMessage="je souhaite confier une recherche de véhicule (courtage)."
      />
    </>
  );
}

/** FA-089, FA-090 : formulaire prérempli pour un client connecté. */
async function BrokerageFormSection() {
  const [user, countries] = await Promise.all([getCurrentUser(), listOriginCountries()]);
  const customer = user?.role === "customer" ? await getMyCustomer(user.id) : null;
  return (
    <BrokerageRequestForm
      countries={countries}
      defaults={{
        firstName: customer?.first_name ?? "",
        lastName: customer?.last_name ?? "",
        phone: customer?.phone_e164 ?? "",
        email: customer?.email ?? (user?.role === "customer" ? (user.email ?? "") : ""),
      }}
      signedIn={user?.role === "customer"}
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
    />
  );
}
