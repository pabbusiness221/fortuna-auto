import { ChevronDown } from "lucide-react";

import { JsonLd } from "@/components/seo/json-ld";
import { faqJsonLd } from "@/features/seo/structured-data";
import type { FaqItem } from "@/features/site/service-content";
import { frenchSpaces } from "@/utils/typography";

/**
 * Questions fréquentes (FA-213) : éléments <details> natifs, accessibles au clavier et aux
 * lecteurs d'écran sans script, accompagnés de leur FAQPage en JSON-LD.
 */
export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <>
      <JsonLd data={faqJsonLd(items)} />
      <div className="divide-y">
        {items.map((item) => (
          <details key={item.question} className="group py-1">
            <summary className="text-brand-black hover:text-brand-gold-deep flex cursor-pointer list-none items-center justify-between gap-6 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              <h3 className="text-lg">{frenchSpaces(item.question)}</h3>
              <ChevronDown
                className="text-brand-gold-deep size-5 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="text-brand-gray-dark max-w-prose pb-6">{frenchSpaces(item.answer)}</p>
          </details>
        ))}
      </div>
    </>
  );
}
