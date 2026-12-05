import { serializeJsonLd } from "@/features/seo/structured-data";

/** Données structurées schema.org (FA-150), sérialisées sans risque d'injection HTML. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      // Contenu échappé par serializeJsonLd : aucun « < » ne peut fermer la balise.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
