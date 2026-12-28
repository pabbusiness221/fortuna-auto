import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Section } from "@/components/layout/section";
import { PartCatalogue } from "@/components/parts/part-catalogue";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { Faq } from "@/components/site/faq";
import { PageHero } from "@/components/site/page-hero";
import { Steps } from "@/components/site/steps";
import { PartsRequestForm } from "@/components/site/parts-request-form";
import { Button } from "@/components/ui/button";
import { activePartFilterCount } from "@/features/parts/catalogue-filters";
import { pageMetadata, restrictedRobots } from "@/features/seo/metadata";
import { PARTS_FAQ, PARTS_REQUEST_ITEMS } from "@/features/site/service-content";
import { partCatalogueSearchSchema } from "@/schemas/spare-part";

const BASE_METADATA = pageMetadata({
  title: "Pièces détachées automobiles au Sénégal",
  description:
    "Pièces détachées pour votre voiture : consultez le catalogue AXIS AUTO ou indiquez la pièce et votre véhicule, nous la recherchons et vous proposons un prix.",
  path: "/pieces-detachees",
});

export async function generateMetadata({
  searchParams,
}: PageProps<"/pieces-detachees">): Promise<Metadata> {
  const search = partCatalogueSearchSchema.parse(await searchParams);
  const filtered = activePartFilterCount(search) > 0 || Boolean(search.tri) || search.page > 1;
  // Recherche filtrée ou page suivante : non indexée, liens suivis (fiches).
  return filtered
    ? { ...BASE_METADATA, robots: restrictedRobots({ follow: true }) }
    : BASE_METADATA;
}

/**
 * Pièces détachées (FA-254, FA-255) : catalogue des pièces en stock ou sur commande, puis,
 * juste après, le formulaire de demande pour une pièce absente du catalogue.
 */
export default function PiecesDetacheesPage({ searchParams }: PageProps<"/pieces-detachees">) {
  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Pièces détachées", path: "/pieces-detachees" }]} />
      <PageHero
        title="La bonne pièce pour votre véhicule"
        intro="Consultez nos pièces en stock ou sur commande. Une pièce introuvable ? Indiquez-la avec votre véhicule : nous la recherchons et vous proposons un prix et un délai."
      >
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <a href="#catalogue">Voir le catalogue</a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#demande">Demander une pièce</a>
          </Button>
        </div>
      </PageHero>

      <Section id="catalogue" title="Nos pièces détachées">
        <Suspense fallback={<CatalogueSkeleton />}>
          <CatalogueFromParams searchParams={searchParams} />
        </Suspense>
      </Section>

      <Section
        id="demande"
        tone="muted"
        title="Envoyez votre demande de pièce"
        intro="Un conseiller vous recontacte avec une proposition. Vous décidez ensuite d'y donner suite."
      >
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <div className="rounded-md bg-white p-5 sm:p-8">
            <PartsRequestForm
              turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
            />
          </div>
          <aside aria-labelledby="infos-utiles">
            <h3 id="infos-utiles" className="font-display text-brand-black text-lg font-semibold">
              Les informations qui nous aident
            </h3>
            <ul className="mt-4 grid gap-3">
              {PARTS_REQUEST_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm">
                  <Check className="text-brand-gold-deep mt-0.5 size-5 shrink-0" aria-hidden />
                  <span className="text-brand-black">{item}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </Section>

      <Section title="Comment se déroule votre demande">
        <Steps
          items={[
            {
              title: "Votre demande",
              text: "Vous choisissez une pièce du catalogue ou décrivez celle qu'il vous faut.",
            },
            {
              title: "Notre vérification",
              text: "Nous vérifions la pièce et sa compatibilité avec votre véhicule.",
            },
            {
              title: "Notre proposition",
              text: "Un conseiller vous recontacte avec le prix et le délai. Vous décidez de donner suite.",
            },
          ]}
        />
        <p className="mt-12 max-w-prose">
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

      <Section tone="muted" split title="Les pièces détachées en questions">
        <Faq items={PARTS_FAQ} />
      </Section>

      <ContactCta
        title="Une pièce à trouver ?"
        whatsappMessage="je recherche une pièce détachée pour mon véhicule."
      />
    </>
  );
}

async function CatalogueFromParams({
  searchParams,
}: {
  searchParams: PageProps<"/pieces-detachees">["searchParams"];
}) {
  const search = partCatalogueSearchSchema.parse(await searchParams);
  return <PartCatalogue search={search} />;
}

function CatalogueSkeleton() {
  return (
    <div aria-hidden className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="bg-brand-gray-light aspect-[3/4] animate-pulse rounded-md" />
      ))}
    </div>
  );
}
