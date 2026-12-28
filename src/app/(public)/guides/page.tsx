import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { listPublishedGuides } from "@/features/guides/queries";
import { GUIDES_DESCRIPTION, pageMetadata, restrictedRobots } from "@/features/seo/metadata";
import { formatDate } from "@/utils/dates";
import { frenchSpaces } from "@/utils/typography";

export async function generateMetadata(): Promise<Metadata> {
  const guides = await listPublishedGuides();
  return {
    ...pageMetadata(
      {
        title: "Guides pratiques automobile",
        description: GUIDES_DESCRIPTION,
        path: "/guides",
      },
      { ownImage: true },
    ),
    // Rubrique encore vide : utile au visiteur, mais pas indexée tant qu'aucun article n'est publié.
    ...(guides.length > 0 ? {} : { robots: restrictedRobots({ follow: true }) }),
  };
}

/** Rubrique Guides (FA-214) : articles publiés, du plus récent au plus ancien. */
export default async function GuidesPage() {
  const guides = await listPublishedGuides();

  return (
    <>
      <BreadcrumbJsonLd items={[{ name: "Guides", path: "/guides" }]} />
      <PageHero
        title="Guides pratiques pour votre voiture"
        intro="Des repères simples pour acheter, faire rechercher ou importer une voiture au Sénégal."
      />
      <div>
        <div className="container-page pb-16 md:pb-24">
          {guides.length === 0 ? (
            <div role="status" className="bg-brand-gray-light rounded-md p-8 text-center">
              <p className="text-brand-black font-semibold">
                Nos premiers guides sont en préparation.
              </p>
              <p className="text-brand-gray-dark/80 mt-2 text-sm">
                En attendant, découvrez nos services ou posez-nous directement vos questions.
              </p>
              <Button asChild className="mt-6">
                <Link href="/services">Découvrir nos services</Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y border-t">
              {guides.map((guide) => (
                <li key={guide.slug}>
                  <Link
                    href={`/guides/${guide.slug}`}
                    className="group grid gap-x-12 gap-y-3 py-8 lg:grid-cols-[7fr_5fr] lg:py-10"
                  >
                    <div>
                      <h2 className="font-display text-2xl leading-tight font-semibold text-balance sm:text-3xl">
                        {frenchSpaces(guide.title)}
                      </h2>
                      <p className="text-muted-foreground mt-3 text-sm">
                        <time dateTime={guide.updated ?? guide.date}>
                          {formatDate(guide.updated ?? guide.date)}
                        </time>
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-lg">
                        {frenchSpaces(guide.description)}
                      </p>
                      <p className="decoration-brand-gold mt-4 inline-flex items-center gap-2 font-semibold underline decoration-2 underline-offset-4">
                        Lire le guide
                        <ArrowRight
                          className="size-5 transition-transform group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0"
                          aria-hidden
                        />
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <ContactCta
        title="Une question précise ?"
        whatsappMessage="j'ai une question sur l'achat d'une voiture."
      />
    </>
  );
}
