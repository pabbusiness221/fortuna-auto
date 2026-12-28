import { Phone, UserRound } from "lucide-react";
import Link from "next/link";

import { CallButtons } from "@/components/layout/call-buttons";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { formatSenegalDisplay, telLink, whatsappLink } from "@/utils/phone";

import { DesktopNav } from "./desktop-nav";
import { MobileNav } from "./mobile-nav";
import { CUSTOMER_AREA } from "./navigation";
import { WhatsAppIcon } from "./whatsapp-icon";

/**
 * En-tête du site public (FA-020, FA-027, FA-028) : logo, navigation, téléphone et WhatsApp.
 * Le numéro vient des paramètres de l'entreprise (FA-177), jamais d'une valeur codée en dur.
 */
export function SiteHeader({
  phoneE164,
  phoneSecondaryE164,
  companyName,
}: {
  phoneE164: string;
  /** FA-247, FA-249 : second numéro, à côté du principal (en-tête quand la place le permet,
   * menu mobile sinon). */
  phoneSecondaryE164?: string | null;
  companyName: string;
}) {
  const whatsapp = whatsappLink(phoneE164, `Bonjour ${companyName}, je souhaite des informations.`);

  return (
    <header className="bg-background text-foreground sticky top-0 z-40 border-b">
      <div className="container-page relative flex h-16 items-center justify-between gap-4 lg:h-18">
        <Link href="/" aria-label={`${companyName} – accueil`} className="shrink-0">
          <Logo variant="wordmark" />
        </Link>
        <DesktopNav />
        <div className="flex items-center gap-2">
          <Link
            href={CUSTOMER_AREA.href}
            aria-label={CUSTOMER_AREA.label}
            title={CUSTOMER_AREA.label}
            className="text-muted-foreground hover:text-foreground hidden items-center gap-2 rounded-md px-2 py-2 text-sm font-medium whitespace-nowrap transition-colors lg:inline-flex"
          >
            {/* Icône seule : le nom vient de l'étiquette ; le libellé est dans le menu mobile. */}
            <UserRound className="size-4" aria-hidden />
          </Link>
          <a
            href={telLink(phoneE164)}
            className="border-brand-gold bg-brand-black hover:bg-brand-gray-dark hidden items-center gap-2 rounded-full border-2 px-4 py-1.5 text-sm font-semibold whitespace-nowrap text-white tabular-nums transition-colors sm:inline-flex lg:max-xl:px-2.5"
          >
            <Phone className="text-brand-gold size-4" aria-hidden />
            {/* Entre lg et xl, la navigation occupe la place : l'icône seule reste visible. */}
            <span className="lg:max-xl:sr-only">{formatSenegalDisplay(phoneE164)}</span>
          </a>
          {/* FA-249 : le second numéro, en pastille sobre, là où l'en-tête a la place (sans la
              navigation entre md et lg, puis dès 2xl) ; sinon il est dans le menu mobile. */}
          {phoneSecondaryE164 ? (
            <a
              href={telLink(phoneSecondaryE164)}
              className="text-brand-black hover:bg-brand-gray-light hidden items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap tabular-nums transition-colors md:inline-flex lg:hidden 2xl:inline-flex"
            >
              <Phone className="size-4" aria-hidden />
              {formatSenegalDisplay(phoneSecondaryE164)}
            </a>
          ) : null}
          <Button asChild size="sm" variant="gold" className="hidden h-9 xl:inline-flex">
            <a href={whatsapp} target="_blank" rel="noopener">
              <WhatsAppIcon />
              WhatsApp
            </a>
          </Button>
          <MobileNav>
            <div className="flex flex-col gap-3">
              <Button asChild size="lg" variant="gold">
                <a href={whatsapp} target="_blank" rel="noopener">
                  <WhatsAppIcon />
                  WhatsApp
                </a>
              </Button>
              <CallButtons phoneE164={phoneE164} phoneSecondaryE164={phoneSecondaryE164} />
            </div>
          </MobileNav>
        </div>
      </div>
    </header>
  );
}
