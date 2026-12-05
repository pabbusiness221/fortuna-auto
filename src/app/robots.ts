import type { MetadataRoute } from "next";

import { buildRobots } from "@/features/seo/crawl";
import { publicEnv } from "@/lib/env";

/** robots.txt (FA-148) : exploration autorisée en production seulement. */
export default function robots(): MetadataRoute.Robots {
  const env = publicEnv();
  return buildRobots(env.NEXT_PUBLIC_SITE_URL, env.NEXT_PUBLIC_APP_ENV === "production");
}
