import type { MetadataRoute } from "next";

import { listActiveBrands, listSitemapVehicles } from "@/features/catalogue/queries";
import { listPublishedGuides } from "@/features/guides/queries";
import { buildSitemap } from "@/features/seo/crawl";
import { publicEnv } from "@/lib/env";

/** Plan du site (FA-147, FA-212, FA-214) : pages publiques, guides, marques et fiches publiées. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [vehicles, brands, guides] = await Promise.all([
    listSitemapVehicles(),
    listActiveBrands(),
    listPublishedGuides(),
  ]);
  return buildSitemap(publicEnv().NEXT_PUBLIC_SITE_URL, {
    vehicles,
    brands: brands.ok ? brands.data : [],
    guides,
  });
}
