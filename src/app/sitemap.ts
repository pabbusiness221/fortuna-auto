import type { MetadataRoute } from "next";

import { listActiveBrands, listSitemapVehicles } from "@/features/catalogue/queries";
import { buildSitemap } from "@/features/seo/crawl";
import { publicEnv } from "@/lib/env";

/** Plan du site (FA-147, FA-212) : pages publiques, marques actives et fiches publiées. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [vehicles, brands] = await Promise.all([listSitemapVehicles(), listActiveBrands()]);
  return buildSitemap(publicEnv().NEXT_PUBLIC_SITE_URL, {
    vehicles,
    brands: brands.ok ? brands.data : [],
  });
}
