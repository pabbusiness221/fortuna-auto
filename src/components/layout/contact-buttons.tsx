import { CallButtons } from "@/components/layout/call-buttons";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { WhatsAppPresence } from "@/components/site/whatsapp-presence";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/utils/phone";

/**
 * Boutons de contact (FA-027, FA-028, section 4.9) : WhatsApp et appel.
 * Le numéro est fourni au format E.164 depuis les paramètres de l'entreprise.
 */
interface ContactButtonsProps {
  phoneE164: string;
  /** FA-249 : second numéro, proposé à côté du principal. */
  phoneSecondaryE164?: string | null;
  /** Message prérempli, par exemple avec la référence du véhicule (section 4.4). */
  whatsappMessage?: string;
  /** Toujours empilés, même sur grand écran (colonne étroite, comme sur la page Contact). */
  stacked?: boolean;
  className?: string;
}

/* Empilés sur mobile, côte à côte dès sm : flex-1 seulement en ligne, sinon il écrase la
   hauteur des boutons empilés (base 0) sous la zone tactile minimale (FA-240). D'où
   `stacked` plutôt qu'un `sm:flex-col` passé en classe, qui garderait flex-1 (FA-249). */
export function ContactButtons({
  phoneE164,
  phoneSecondaryE164,
  whatsappMessage,
  stacked = false,
  className,
}: ContactButtonsProps) {
  // Avec deux numéros, WhatsApp passe au-dessus et les deux numéros se partagent la ligne.
  const stack = stacked || Boolean(phoneSecondaryE164);
  const item = stack ? undefined : "sm:flex-1";
  return (
    <div className={cn("flex flex-col gap-3", !stack && "sm:flex-row", className)}>
      <WhatsAppPresence />
      <Button asChild size="lg" variant="gold" className={item}>
        <a href={whatsappLink(phoneE164, whatsappMessage)} target="_blank" rel="noopener">
          <WhatsAppIcon />
          WhatsApp
        </a>
      </Button>
      <CallButtons phoneE164={phoneE164} phoneSecondaryE164={phoneSecondaryE164} className={item} />
    </div>
  );
}
