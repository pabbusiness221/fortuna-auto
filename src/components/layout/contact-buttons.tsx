import { Phone } from "lucide-react";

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

export function ContactButtons({ phoneE164, whatsappMessage, className }: ContactButtonsProps) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row", className)}>
      <Button asChild size="lg" className="flex-1">
        <a href={whatsappLink(phoneE164, whatsappMessage)} target="_blank" rel="noopener">
          <WhatsAppIcon />
          WhatsApp
        </a>
      </Button>
      <Button asChild size="lg" variant="outline" className="flex-1">
        <a href={telLink(phoneE164)}>
          <Phone aria-hidden />
          Appeler le {formatSenegalDisplay(phoneE164)}
        </a>
      </Button>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.4.4 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}
