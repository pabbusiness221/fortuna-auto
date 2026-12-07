import { JsonLd } from "@/components/seo/json-ld";
import { AudienceMeasurement } from "@/components/site/audience-measurement";
import { ScrollReveal } from "@/components/site/scroll-reveal";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { WhatsAppFloat } from "@/components/site/whatsapp-float";
import { listActiveBrands } from "@/features/catalogue/queries";
import { dealerJsonLd } from "@/features/seo/structured-data";
import { getPublicSettings } from "@/features/site/settings";
import { publicEnv } from "@/lib/env";

/** Mise en page du site public (EPIC 03) : en-tête, contenu, pied de page, WhatsApp flottant. */
export default async function PublicLayout({ children }: LayoutProps<"/">) {
  const [settings, brands] = await Promise.all([getPublicSettings(), listActiveBrands()]);

  return (
    <>
      <JsonLd data={dealerJsonLd(settings, publicEnv().NEXT_PUBLIC_SITE_URL)} />
      <a
        href="#contenu"
        className="focus:bg-brand-gold focus:text-brand-black sr-only z-50 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:rounded-md focus:px-4 focus:py-2"
      >
        Aller au contenu
      </a>
      <SiteHeader
        phoneE164={settings.phoneE164}
        phoneSecondaryE164={settings.phoneSecondaryE164}
        companyName={settings.companyName}
      />
      <main id="contenu" className="flex-1">
        {children}
      </main>
      <SiteFooter settings={settings} brands={brands.ok ? brands.data : []} />
      <ScrollReveal />
      <AudienceMeasurement />
      <WhatsAppFloat
        phoneE164={settings.phoneE164}
        message={`Bonjour ${settings.companyName}, je souhaite des informations.`}
      />
    </>
  );
}
