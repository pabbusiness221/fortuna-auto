import { Phone } from "lucide-react";

import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatSenegalDisplay, telLink, whatsappLink } from "@/utils/phone";

/**
 * Boutons de contact (FA-027, FA-028, section 4.9) : WhatsApp et appel.
 * Le numéro est fourni au format E.164 depuis les paramètres de l'entreprise.
 */
interface ContactButtonsProps {
  phoneE164: string;
  /** Message prérempli, par exemple avec la référence du véhicule (section 4.4). */
  whatsappMessage?: string;
  className?: string;
}

/* Empilés sur mobile, côte à côte dès sm : flex-1 seulement en ligne, sinon il écrase la
   hauteur des boutons empilés (base 0) sous la zone tactile minimale (FA-240). */
export function ContactButtons({ phoneE164, whatsappMessage, className }: ContactButtonsProps) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row", className)}>
      <Button asChild size="lg" className="sm:flex-1">
        <a href={whatsappLink(phoneE164, whatsappMessage)} target="_blank" rel="noopener">
          <WhatsAppIcon />
          WhatsApp
        </a>
      </Button>
      <Button asChild size="lg" variant="outline" className="sm:flex-1">
        <a href={telLink(phoneE164)}>
          <Phone aria-hidden />
          Appeler le {formatSenegalDisplay(phoneE164)}
        </a>
      </Button>
    </div>
  );
}
