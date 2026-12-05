import { Phone, UserRound } from "lucide-react";
import Link from "next/link";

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
export function SiteHeader({ phoneE164, companyName }: { phoneE164: string; companyName: string }) {
  const whatsapp = whatsappLink(phoneE164, `Bonjour ${companyName}, je souhaite des informations.`);

  return (
    <header className="dark bg-brand-black sticky top-0 z-40 border-b border-white/10 text-white">
      <div className="container-page relative flex h-16 items-center justify-between gap-4 lg:h-20">
        <Link href="/" aria-label={`${companyName} – accueil`} className="shrink-0">
          <Logo variant="wordmark" tone="light" />
        </Link>
        <DesktopNav />
        <div className="flex items-center gap-2">
          <a
            href={telLink(phoneE164)}
            className="hidden items-center gap-2 text-sm text-white/85 hover:text-white xl:inline-flex"
          >
            <Phone className="size-4" aria-hidden />
            {formatSenegalDisplay(phoneE164)}
          </a>
          <Link
            href={CUSTOMER_AREA.href}
            aria-label={CUSTOMER_AREA.label}
            title={CUSTOMER_AREA.label}
            className="hidden items-center gap-2 rounded-md px-2 py-2 text-sm whitespace-nowrap text-white/85 hover:text-white lg:inline-flex"
          >
            <UserRound className="size-4" aria-hidden />
            <span className="hidden xl:inline">{CUSTOMER_AREA.label}</span>
          </Link>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <a href={whatsapp} target="_blank" rel="noopener">
              <WhatsAppIcon />
              WhatsApp
            </a>
          </Button>
          <MobileNav>
            <div className="flex flex-col gap-3">
              <Button asChild size="lg">
                <a href={whatsapp} target="_blank" rel="noopener">
                  <WhatsAppIcon />
                  WhatsApp
                </a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={telLink(phoneE164)}>
                  <Phone aria-hidden />
                  Appeler le {formatSenegalDisplay(phoneE164)}
                </a>
              </Button>
            </div>
          </MobileNav>
        </div>
      </div>
    </header>
  );
}
