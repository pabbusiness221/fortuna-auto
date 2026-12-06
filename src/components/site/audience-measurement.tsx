"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname } from "next/navigation";

import { filterAudienceEvent, shouldMeasure } from "@/features/site/audience";

/**
 * Mesure d'audience (FA-217) du site public : seulement en production, jamais sous /admin ni
 * /compte. Les scripts sont servis par Vercel sur le domaine du site (/_vercel/…).
 */
export function AudienceMeasurement() {
  const pathname = usePathname();
  // Accès littéral : remplacé à la compilation par Next.js.
  if (!shouldMeasure(process.env.NEXT_PUBLIC_APP_ENV, pathname)) return null;
  return (
    <>
      <Analytics beforeSend={filterAudienceEvent} />
      <SpeedInsights beforeSend={filterAudienceEvent} />
    </>
  );
}
