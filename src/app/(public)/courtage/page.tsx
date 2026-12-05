import { Check } from "lucide-react";
import type { Metadata } from "next";

import { Section } from "@/components/layout/section";
import { ContactCta } from "@/components/site/contact-cta";
import { PageHero } from "@/components/site/page-hero";
import { BROKERAGE_CRITERIA } from "@/features/site/content";

export const metadata: Metadata = {
  title: "Courtage automobile",
  description:
    "Confiez vos critères et votre budget à FORTUNA AUTO : nous recherchons le véhicule qui vous correspond.",
  alternates: { canonical: "/courtage" },
};

/** Service de courtage (FA-025, section 4.6). */
export default function CourtagePage() {
  return (
    <>
      <PageHero
        eyebrow="Courtage"
        title="Nous trouvons le véhicule qui vous correspond"
        intro="Vous ne trouvez pas votre véhicule dans notre catalogue ? Donnez-nous vos critères : nous le recherchons pour vous."
      />

      <Section
        eyebrow="Votre demande"
        title="Les critères que vous nous confiez"
        intro="Plus votre demande est précise, plus notre recherche est rapide."
      >
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BROKERAGE_CRITERIA.map((c) => (
            <li key={c} className="bg-brand-gray-light flex items-start gap-3 rounded-xl p-4">
              <Check className="text-brand-gold-deep mt-0.5 size-5 shrink-0" aria-hidden />
              <span className="text-brand-black">{c}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="muted" eyebrow="Ensuite" title="Comment se déroule le courtage">
        <ol className="text-brand-gray-dark grid gap-6 md:grid-cols-3">
          {[
            ["Votre demande", "Vous nous transmettez vos critères et votre budget."],
            ["Notre recherche", "Nous recherchons les véhicules qui y répondent."],
            [
              "Notre proposition",
              "Nous vous présentons le véhicule retenu ; vous décidez de donner suite.",
            ],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-xl bg-white p-6 shadow-xs">
              <p className="text-brand-gold-deep text-sm font-bold">Étape {i + 1}</p>
              <h3 className="font-display text-brand-black mt-2 text-lg font-bold">{title}</h3>
              <p className="mt-2">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <ContactCta
        title="Confiez-nous votre recherche"
        whatsappMessage="je souhaite confier une recherche de véhicule (courtage)."
      />
    </>
  );
}
