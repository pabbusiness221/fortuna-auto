"use client";

import { cn } from "@/lib/utils";
import { whatsappLink } from "@/utils/phone";

import { WhatsAppIcon } from "./whatsapp-icon";
import { useWhatsAppOnScreen } from "./whatsapp-presence";

/**
 * Bouton WhatsApp flottant (section 4.1, point 13), présent sur toutes les pages publiques.
 * Il s'efface tant qu'un autre bouton WhatsApp est à l'écran (FA-280).
 * Placé dans un repère « aside » pour que tout le contenu de la page relève d'un repère.
 */
export function WhatsAppFloat({ phoneE164, message }: { phoneE164: string; message: string }) {
  const redundant = useWhatsAppOnScreen();
  return (
    <aside aria-label="Contact WhatsApp">
      <a
        href={whatsappLink(phoneE164, message)}
        target="_blank"
        rel="noopener"
        aria-label="Écrire sur WhatsApp"
        className={cn(
          "focus-visible:ring-brand-gold fixed right-4 bottom-4 z-30 flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg ring-4 ring-white/70 transition-[scale,opacity,visibility] duration-200 hover:scale-105 focus-visible:outline-none motion-reduce:transition-none sm:right-6 sm:bottom-6",
          redundant && "invisible scale-75 opacity-0",
        )}
      >
        <WhatsAppIcon className="size-7" />
      </a>
    </aside>
  );
}
