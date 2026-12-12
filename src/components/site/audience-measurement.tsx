"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { filterAudienceEvent, shouldMeasure } from "@/features/site/audience";

/**
 * Mesure d'audience (FA-217) du site public : seulement en production, jamais sous /admin ni
 * /compte. Les scripts sont servis par Vercel sur le domaine du site (/_vercel/…).
 * FA-271 : `usePathname()` sous `<Suspense>` (rien à afficher en attendant).
 */
export function AudienceMeasurement() {
  return (
    <Suspense fallback={null}>
      <CurrentAudienceMeasurement />
    </Suspense>
  );
}

function CurrentAudienceMeasurement() {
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
