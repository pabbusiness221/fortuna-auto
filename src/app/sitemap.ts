import type { MetadataRoute } from "next";

import { listSitemapVehicles } from "@/features/catalogue/queries";
import { buildSitemap } from "@/features/seo/crawl";
import { publicEnv } from "@/lib/env";

/** Plan du site (FA-147) : pages publiques et fiches véhicules publiées. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap(publicEnv().NEXT_PUBLIC_SITE_URL, await listSitemapVehicles());
}
