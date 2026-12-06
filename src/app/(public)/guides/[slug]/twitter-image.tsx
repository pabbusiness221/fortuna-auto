import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/components/seo/og-image";
import { isReadable } from "@/features/guides/markdown";
import { getGuide, listPublishedGuides } from "@/features/guides/queries";
import { isIndexable } from "@/features/seo/metadata";

/** Image de partage (également pour X / Twitter) d'un article, avec son titre (FA-216). */
export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export async function generateStaticParams() {
  const guides = await listPublishedGuides();
  return guides.length > 0 ? guides.map((g) => ({ slug: g.slug })) : [{ slug: "aucun-guide" }];
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const guide = await getGuide((await params).slug);
  // Brouillon en production ou article inconnu : image générique, sans titre.
  return renderOgImage(guide && isReadable(guide, isIndexable()) ? guide.title : undefined);
}
