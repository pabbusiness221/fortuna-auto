import { ArrowRight } from "lucide-react";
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
    title: "Vente",
    text: "Des véhicules neufs et d'occasion, disponibles au point de vente ou en cours d'importation, chacun avec sa fiche détaillée.",
    cta: "Voir le catalogue",
  },
  {
    href: "/courtage",
    title: "Courtage",
    text: "Vous nous confiez vos critères et votre budget, nous recherchons le véhicule qui y répond.",
    cta: "Découvrir le courtage",
  },
  {
    href: "/importation",
    title: "Importation",
    text: "Nous importons votre véhicule depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis.",
    cta: "Découvrir l'importation",
  },
  {
    href: "/pieces-detachees",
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
        eyebrow="Nos services"
        title="Vente, courtage, importation et pièces détachées"
        intro="Trouver votre voiture ou la pièce qu'il lui faut, avec un même interlocuteur."
      />

      <Section>
        <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {SERVICES.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                className="group hover:border-brand-gold/60 flex h-full flex-col rounded-2xl border border-black/10 p-8 transition-colors"
              >
                <h2 className="font-display text-brand-black text-2xl font-bold">{s.title}</h2>
                <p className="text-brand-gray-dark/80 mt-3 flex-1">{s.text}</p>
                <p className="text-brand-gold-deep mt-6 inline-flex items-center gap-2 font-semibold">
                  {s.cta}
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-1"
                    aria-hidden
                  />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="muted" eyebrow="Comment choisir" title="Quel service pour votre projet ?">
        <div className="text-brand-gray-dark max-w-3xl space-y-4">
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

      <Section eyebrow="Remise du véhicule" title="Retrait au point de vente">
        <p className="text-brand-gray-dark max-w-3xl">
          Les véhicules sont remis au point de vente. Adresse, horaires, documents à fournir et
          modalités de remise des clés :{" "}
          <Link href="/contact#retrait" className="text-brand-gold-deep font-semibold underline">
            consultez la page Contact
          </Link>
          .
        </p>
      </Section>

      <Section tone="muted" eyebrow="Questions fréquentes" title="Nos services en questions">
        <Faq items={SERVICES_FAQ} />
      </Section>

      <ContactCta
        title="Une question sur nos services ?"
        whatsappMessage="j'ai une question sur vos services."
      />
    </>
  );
}
