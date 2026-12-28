import { ArrowRight, Car, Handshake, Ship, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Section } from "@/components/layout/section";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { PageHero } from "@/components/site/page-hero";
import { pageMetadata } from "@/features/seo/metadata";
import { SERVICES_FAQ } from "@/features/site/service-content";

export const metadata: Metadata = pageMetadata(
  {
    title: "Vente, importation, courtage et pièces détachées",
    description:
      "Vente de voitures neuves et d'occasion, importation, courtage et pièces détachées : les services d'AXIS AUTO au Sénégal, avec un seul interlocuteur.",
    path: "/services",
  },
  { ownImage: true },
);

const SERVICES = [
  {
    href: "/vehicules",
    icon: Car,
    title: "Vente",
    text: "Des véhicules neufs et d'occasion, disponibles au point de vente ou en cours d'importation, chacun avec sa fiche détaillée.",
    cta: "Voir le catalogue",
  },
  {
    href: "/courtage",
    icon: Handshake,
    title: "Courtage",
    text: "Vous nous confiez vos critères et votre budget, nous recherchons le véhicule qui y répond.",
    cta: "Découvrir le courtage",
  },
  {
    href: "/importation",
    icon: Ship,
    title: "Importation",
    text: "Nous importons votre véhicule depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis.",
    cta: "Découvrir l'importation",
  },
  {
    href: "/pieces-detachees",
    icon: Wrench,
    title: "Pièces détachées",
    text: "Vous nous indiquez la pièce recherchée et votre véhicule, nous la recherchons et vous proposons un prix et un délai.",
    cta: "Demander une pièce",
  },
] as const;

/** Pages de services (FA-025, section 3.1). */
export default function ServicesPage() {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Services", path: "/services" }]} />
      <PageHero
        title="Vente, courtage, importation et pièces détachées"
        intro="Trouver votre voiture ou la pièce qu'il lui faut, avec un même interlocuteur."
      />

      <div className="container-page pb-16 md:pb-24">
        <ul className="divide-y border-t">
          {SERVICES.map(({ icon: Icon, ...s }) => (
            <li key={s.href}>
              <Link
                href={s.href}
                className="group grid items-center gap-x-8 gap-y-3 py-8 md:grid-cols-[6fr_6fr] lg:grid-cols-[5fr_5fr_auto] lg:py-10"
              >
                <div className="flex items-center gap-5">
                  <Icon aria-hidden className="text-brand-gold-deep size-9 shrink-0" />
                  <h2 className="font-display text-2xl leading-tight font-semibold sm:text-4xl">
                    {s.title}
                  </h2>
                </div>
                <p className="text-muted-foreground max-w-prose text-lg">{s.text}</p>
                <p className="decoration-brand-gold inline-flex items-center gap-2 font-semibold underline decoration-2 underline-offset-4 md:max-lg:col-start-2 lg:w-60 lg:justify-end">
                  {s.cta}
                  <ArrowRight
                    className="size-5 transition-transform group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0"
                    aria-hidden
                  />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <Section tone="muted" split title="Quel service pour votre projet ?">
        <div className="max-w-prose space-y-4 text-lg">
          <p>
            Vous avez repéré une voiture au catalogue ? La vente est le chemin le plus court : la
            fiche détaille ses caractéristiques, son prix et sa disponibilité, et vous pouvez la
            réserver en ligne lorsqu&apos;elle est disponible au point de vente.
          </p>
          <p>
            Vous savez ce que vous voulez mais ne le trouvez pas ? Le courtage nous confie la
            recherche, selon vos critères et votre budget. Le modèle se trouve à l&apos;étranger ?
            L&apos;importation l&apos;achemine jusqu&apos;au Sénégal, avec un suivi daté à chaque
            étape.
          </p>
          <p>
            Il vous manque une pièce pour votre véhicule ? Indiquez-nous la pièce et le véhicule
            concerné : nous la recherchons et vous faisons une proposition.
          </p>
        </div>
      </Section>

      <Section split title="Retrait au point de vente">
        <p className="max-w-prose text-lg">
          Les véhicules sont remis au point de vente. Adresse, horaires, documents à fournir et
          modalités de remise des clés :{" "}
          <Link href="/contact#retrait" className="text-brand-gold-deep font-semibold underline">
            consultez la page Contact
          </Link>
          .
        </p>
      </Section>

      <Section tone="muted" split title="Nos services en questions">
        <Faq items={SERVICES_FAQ} />
      </Section>

      <ContactCta
        title="Une question sur nos services ?"
        whatsappMessage="j'ai une question sur vos services."
      />
    </>
  );
}
