import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { PageHero } from "@/components/site/page-hero";
import { PartsRequestForm } from "@/components/site/parts-request-form";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/features/seo/metadata";
import { PARTS_FAQ, PARTS_REQUEST_ITEMS } from "@/features/site/service-content";

export const metadata: Metadata = pageMetadata({
  title: "Pièces détachées automobiles au Sénégal",
  description:
    "Une pièce détachée à trouver pour votre voiture ? Indiquez la pièce et votre véhicule : AXIS AUTO la recherche et vous propose un prix et un délai.",
  path: "/pieces-detachees",
});

/** Vente de pièces détachées (FA-254) : présentation du service et formulaire de demande. */
export default function PiecesDetacheesPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Pièces détachées", path: "/pieces-detachees" }]} />
      <PageHero
        eyebrow="Pièces détachées"
        title="La bonne pièce pour votre véhicule"
        intro="Indiquez la pièce recherchée et votre véhicule : nous la recherchons et vous proposons un prix et un délai."
      >
        <Button asChild size="lg" className="mt-8 h-12 text-base">
          <a href="#demande">Demander une pièce</a>
        </Button>
      </PageHero>

      <Section
        eyebrow="Votre demande"
        title="Les informations qui nous aident"
        intro="Plus votre demande est précise, plus vite nous identifions la pièce qui convient."
      >
        <ul className="grid gap-4 sm:grid-cols-2">
          {PARTS_REQUEST_ITEMS.map((item) => (
            <li key={item} className="bg-brand-gray-light flex items-start gap-3 rounded-xl p-4">
              <Check className="text-brand-gold-deep mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="text-brand-black">{item}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="muted" eyebrow="Ensuite" title="Comment se déroule votre demande">
        <ol className="text-brand-gray-dark grid gap-6 md:grid-cols-3">
          {[
            ["Votre demande", "Vous nous indiquez la pièce recherchée et le véhicule concerné."],
            ["Notre recherche", "Nous recherchons la pièce correspondant à votre véhicule."],
            [
              "Notre proposition",
              "Un conseiller vous recontacte avec le prix et le délai ; vous décidez de donner suite.",
            ],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-xl bg-white p-6 shadow-xs">
              <p className="text-brand-gold-deep text-sm font-bold">Étape {i + 1}</p>
              <h3 className="font-display text-brand-black mt-2 text-lg font-bold">{title}</h3>
              <p className="mt-2">{text}</p>
            </li>
          ))}
        </ol>
        <p className="text-brand-gray-dark mt-8 max-w-3xl">
          Vous cherchez plutôt un véhicule ?{" "}
          <Link href="/vehicules" className="text-brand-gold-deep font-semibold underline">
            Parcourez le catalogue
          </Link>{" "}
          ou{" "}
          <Link href="/courtage" className="text-brand-gold-deep font-semibold underline">
            confiez-nous votre recherche
          </Link>
          .
        </p>
      </Section>

      <Section
        id="demande"
        eyebrow="Formulaire"
        title="Envoyez votre demande de pièce"
        intro="Un conseiller vous recontacte avec une proposition. Vous décidez ensuite d'y donner suite."
      >
        <div className="max-w-3xl rounded-2xl border bg-white p-6">
          <PartsRequestForm
            turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
          />
        </div>
      </Section>

      <Section
        tone="muted"
        eyebrow="Questions fréquentes"
        title="Les pièces détachées en questions"
      >
        <Faq items={PARTS_FAQ} />
      </Section>

      <ContactCta
        title="Une pièce à trouver ?"
        whatsappMessage="je recherche une pièce détachée pour mon véhicule."
      />
    </>
  );
}
