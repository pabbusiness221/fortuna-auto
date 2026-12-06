import { ChevronDown } from "lucide-react";

import { JsonLd } from "@/components/seo/json-ld";
import { faqJsonLd } from "@/features/seo/structured-data";
import type { FaqItem } from "@/features/site/service-content";

/**
 * Questions fréquentes (FA-213) : éléments <details> natifs, accessibles au clavier et aux
 * lecteurs d'écran sans script, accompagnés de leur FAQPage en JSON-LD.
 */
export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <>
      <JsonLd data={faqJsonLd(items)} />
      <div className="max-w-3xl divide-y divide-black/10 border-y border-black/10">
        {items.map((item) => (
          <details key={item.question} className="group py-1">
            <summary className="text-brand-black hover:text-brand-gold-deep flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
              <h3 className="text-base">{item.question}</h3>
              <ChevronDown
                className="text-brand-gold-deep size-5 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="text-brand-gray-dark pb-5">{item.answer}</p>
          </details>
        ))}
      </div>
    </>
  );
}
