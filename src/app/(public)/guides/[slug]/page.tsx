import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { MarkdownContent } from "@/components/guides/markdown-content";
import { BreadcrumbJsonLd } from "@/components/seo/breadcrumb-json-ld";
import { JsonLd } from "@/components/seo/json-ld";
import { ContactCta } from "@/components/site/contact-cta";
import { PageHero } from "@/components/site/page-hero";
import { isReadable, parseMarkdown } from "@/features/guides/markdown";
import { getGuide, listPublishedGuides, type Guide } from "@/features/guides/queries";
import { isIndexable, pageMetadata, restrictedRobots } from "@/features/seo/metadata";
import { articleJsonLd } from "@/features/seo/structured-data";
import { publicEnv } from "@/lib/env";
import { formatDate } from "@/utils/dates";

/** Adresse factice : la compilation exige au moins une page, même sans article publié. */
const PLACEHOLDER_SLUG = "aucun-guide";

/** Liens internes proposés à la fin de chaque article. */
const RELATED_LINKS = [
  { href: "/vehicules", label: "Voir les voitures du catalogue" },
  { href: "/importation", label: "Notre service d'importation" },
  { href: "/courtage", label: "Confier une recherche (courtage)" },
  { href: "/services", label: "Tous nos services" },
] as const;

export async function generateStaticParams() {
  const guides = await listPublishedGuides();
  return guides.length > 0 ? guides.map((g) => ({ slug: g.slug })) : [{ slug: PLACEHOLDER_SLUG }];
}

/** Article lisible dans cet environnement (un brouillon répond 404 en production). */
async function readableGuide(slug: string): Promise<Guide | null> {
  const guide = await getGuide(slug);
  return guide && isReadable(guide, isIndexable()) ? guide : null;
}

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const guide = await readableGuide((await params).slug);
  if (!guide) return { title: "Guide introuvable", robots: restrictedRobots({ follow: true }) };

  const base = pageMetadata(
    {
      title: guide.title,
      description: guide.description,
      path: `/guides/${guide.slug}`,
    },
    { ownImage: true },
  );
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "article",
      publishedTime: guide.date,
      modifiedTime: guide.updated ?? guide.date,
    },
    // Brouillon relu hors production : jamais indexé.
    ...(guide.draft ? { robots: restrictedRobots({ follow: false }) } : {}),
  };
}

/** Article de la rubrique Guides (FA-214). */
export default function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  return (
    <Suspense
      fallback={
        /* Hauteur d'écran réservée : le pied de page reste sous la ligne de flottaison pendant
           le chargement (audit BUG-005, FA-264). */
        <div aria-hidden className="min-h-svh">
          <div className="bg-brand-black h-64 animate-pulse" />
        </div>
      }
    >
      <GuideArticle params={params} />
    </Suspense>
  );
}

async function GuideArticle({ params }: { params: PageProps<"/guides/[slug]">["params"] }) {
  const guide = await readableGuide((await params).slug);
  if (!guide) notFound();
  const path = `/guides/${guide.slug}`;

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Guides", path: "/guides" },
          { name: guide.title, path },
        ]}
      />
      <JsonLd data={articleJsonLd({ ...guide, path }, publicEnv().NEXT_PUBLIC_SITE_URL)} />
      <PageHero eyebrow="Guide pratique" title={guide.title} intro={guide.description}>
        <p className="mt-6 text-sm text-white/60">
          Publié le <time dateTime={guide.date}>{formatDate(guide.date)}</time>
          {guide.updated && guide.updated !== guide.date && (
            <>
              {" "}
              · mis à jour le <time dateTime={guide.updated}>{formatDate(guide.updated)}</time>
            </>
          )}
          {guide.draft && " · brouillon, non publié"}
        </p>
      </PageHero>
      <article className="container-page py-10 md:py-14">
        <MarkdownContent blocks={parseMarkdown(guide.body)} />
        <nav
          aria-labelledby="aller-plus-loin"
          className="mt-12 max-w-3xl border-t border-black/10 pt-8"
        >
          <h2 id="aller-plus-loin" className="font-display text-brand-black text-xl font-bold">
            Pour aller plus loin
          </h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {RELATED_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-brand-gold-deep font-semibold underline">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/guides" className="text-brand-gold-deep font-semibold underline">
                Tous les guides
              </Link>
            </li>
          </ul>
        </nav>
      </article>
      <ContactCta
        title="Une question sur ce guide ?"
        whatsappMessage={`j'ai une question après la lecture du guide « ${guide.title} ».`}
      />
    </>
  );
}
