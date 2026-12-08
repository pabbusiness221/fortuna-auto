import { whatsappLink } from "@/utils/phone";

import { WhatsAppIcon } from "./whatsapp-icon";

/**
 * Bouton WhatsApp flottant (section 4.1, point 13), présent sur toutes les pages publiques.
 * Placé dans un repère « aside » pour que tout le contenu de la page relève d'un repère.
 */
export function WhatsAppFloat({ phoneE164, message }: { phoneE164: string; message: string }) {
  return (
    <aside aria-label="Contact WhatsApp">
      <a
        href={whatsappLink(phoneE164, message)}
        target="_blank"
        rel="noopener"
        aria-label="Écrire sur WhatsApp"
        className="focus-visible:ring-brand-gold fixed right-4 bottom-4 z-30 flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg ring-4 ring-white/70 transition-transform hover:scale-105 focus-visible:outline-none sm:right-6 sm:bottom-6"
      >
        <WhatsAppIcon className="size-7" />
      </a>
    </aside>
  );
}
