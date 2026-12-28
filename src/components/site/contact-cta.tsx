import Link from "next/link";

import { ContactButtons } from "@/components/layout/contact-buttons";
import { Section } from "@/components/layout/section";
import { getPublicSettings } from "@/features/site/settings";

/** Appel à l'action de fin de page : WhatsApp, téléphone et formulaire de contact. */
export async function ContactCta({
  title,
  whatsappMessage,
}: {
  title: string;
  whatsappMessage: string;
}) {
  const settings = await getPublicSettings();
  return (
    <Section tone="dark" title={title}>
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <ContactButtons
          phoneE164={settings.phoneE164}
          phoneSecondaryE164={settings.phoneSecondaryE164}
          whatsappMessage={`Bonjour ${settings.companyName}, ${whatsappMessage}`}
          className="md:max-w-xl md:flex-1"
        />
        <Link
          href="/contact"
          className="decoration-brand-gold hover:text-brand-champagne font-semibold underline decoration-2 underline-offset-4"
        >
          Ou écrivez-nous via le formulaire de contact
        </Link>
      </div>
    </Section>
  );
}
