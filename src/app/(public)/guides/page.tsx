import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { PageHero } from "@/components/site/page-hero";
import { Button } from "@/components/ui/button";
import { listPublishedGuides } from "@/features/guides/queries";
import { pageMetadata, restrictedRobots } from "@/features/seo/metadata";
import { formatDate } from "@/utils/dates";

const DESCRIPTION =
  "Guides pratiques FORTUNA AUTO pour acheter ou importer une voiture au Sénégal : étapes de l'importation, choix entre neuf et occasion, fonctionnement du courtage.";

export async function generateMetadata(): Promise<Metadata> {
  const guides = await listPublishedGuides();
  return {
    ...pageMetadata({
      title: "Guides pratiques automobile",
      description: DESCRIPTION,
      path: "/guides",
    }),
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
        eyebrow="Guides"
        title="Guides pratiques pour votre voiture"
        intro="Des repères simples pour acheter, faire rechercher ou importer une voiture au Sénégal."
      />
      <div className="bg-brand-gray-light">
        <div className="container-page py-10 md:py-14">
          {guides.length === 0 ? (
            <div role="status" className="rounded-xl bg-white p-8 text-center shadow-xs">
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
            <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {guides.map((guide) => (
                <li key={guide.slug}>
                  <Link
                    href={`/guides/${guide.slug}`}
                    className="group hover:ring-brand-gold flex h-full flex-col rounded-2xl bg-white p-6 shadow-xs ring-1 ring-black/5 transition"
                  >
                    <p className="text-brand-gray-dark/70 text-sm">
                      <time dateTime={guide.updated ?? guide.date}>
                        {formatDate(guide.updated ?? guide.date)}
                      </time>
                    </p>
                    <h2 className="font-display-wide text-brand-black mt-2 text-xl font-extrabold">
                      {guide.title}
                    </h2>
                    <p className="text-brand-gray-dark/80 mt-3 flex-1">{guide.description}</p>
                    <p className="text-brand-gold-deep mt-5 inline-flex items-center gap-2 font-semibold">
                      Lire le guide
                      <ArrowRight
                        className="size-4 transition-transform group-hover:translate-x-1"
                        aria-hidden
                      />
                    </p>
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
