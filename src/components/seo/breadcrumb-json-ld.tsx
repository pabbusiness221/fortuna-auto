import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbJsonLd } from "@/features/seo/structured-data";
import { publicEnv } from "@/lib/env";

/** Fil d'Ariane en JSON-LD (FA-210) : l'accueil, puis les pages données. */
export function BreadcrumbJsonLd({ items }: { items: { name: string; path: string }[] }) {
  return (
    <JsonLd
      data={breadcrumbJsonLd(
        [{ name: "Accueil", path: "/" }, ...items],
        publicEnv().NEXT_PUBLIC_SITE_URL,
      )}
    />
  );
}
