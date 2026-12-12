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
        eyebrow="Pièces détachées"
        title="La bonne pièce pour votre véhicule"
        intro="Consultez nos pièces en stock ou sur commande. Une pièce introuvable ? Indiquez-la avec votre véhicule : nous la recherchons et vous proposons un prix et un délai."
      >
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-12 text-base">
            <a href="#catalogue">Voir le catalogue</a>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-12 border-white/40 bg-transparent text-base text-white hover:bg-white/10 hover:text-white"
          >
            <a href="#demande">Demander une pièce</a>
          </Button>
        </div>
      </PageHero>

      <Section id="catalogue" eyebrow="Catalogue" title="Nos pièces détachées">
        <Suspense fallback={<CatalogueSkeleton />}>
          <CatalogueFromParams searchParams={searchParams} />
        </Suspense>
      </Section>

      <Section
        id="demande"
        tone="muted"
        eyebrow="Pièce introuvable ?"
        title="Envoyez votre demande de pièce"
        intro="Un conseiller vous recontacte avec une proposition. Vous décidez ensuite d'y donner suite."
      >
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
          <div className="rounded-2xl border bg-white p-6">
            <PartsRequestForm
              turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
            />
          </div>
          <aside aria-labelledby="infos-utiles">
            <h3 id="infos-utiles" className="font-display text-brand-black text-lg font-bold">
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

      <Section eyebrow="Ensuite" title="Comment se déroule votre demande">
        <ol className="text-brand-gray-dark grid gap-6 md:grid-cols-3">
          {[
            [
              "Votre demande",
              "Vous choisissez une pièce du catalogue ou décrivez celle qu'il vous faut.",
            ],
            [
              "Notre vérification",
              "Nous vérifions la pièce et sa compatibilité avec votre véhicule.",
            ],
            [
              "Notre proposition",
              "Un conseiller vous recontacte avec le prix et le délai ; vous décidez de donner suite.",
            ],
          ].map(([title, text], i) => (
            <li key={title} className="bg-brand-gray-light rounded-xl p-6">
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
        <div key={i} className="bg-brand-gray-light aspect-[3/4] animate-pulse rounded-xl" />
      ))}
    </div>
  );
}
