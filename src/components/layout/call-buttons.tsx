import { Phone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatSenegalDisplay, telLink } from "@/utils/phone";

interface CallButtonsProps {
  phoneE164: string;
  /** FA-247 : second numéro de l'entreprise, facultatif. */
  phoneSecondaryE164?: string | null;
  className?: string;
  /** Classes ajoutées à chaque bouton (hauteur, taille du texte). */
  buttonClassName?: string;
}

/** Filet doré entre le téléphone et le numéro, comme sur la plaque du logo. */
function PlaqueRule() {
  return <span aria-hidden className="bg-brand-gold h-4 w-px" />;
}

/**
 * Boutons d'appel (FA-249), dessinés comme la plaque de téléphone du logo (FA-280). Avec un seul numéro : « Appeler le … ». Avec le second numéro, les
 * deux sont proposés à égalité, côte à côte, et passent l'un sous l'autre sur un écran étroit.
 * Le libellé visible se réduit au numéro ; le nom accessible garde « Appeler le … ».
 */
export function CallButtons({
  phoneE164,
  phoneSecondaryE164,
  className,
  buttonClassName,
}: CallButtonsProps) {
  if (!phoneSecondaryE164) {
    return (
      <Button asChild size="lg" variant="plaque" className={cn(className, buttonClassName)}>
        <a href={telLink(phoneE164)}>
          <Phone aria-hidden />
          <PlaqueRule />
          Appeler le {formatSenegalDisplay(phoneE164)}
        </a>
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Nous appeler"
      className={cn("flex flex-wrap gap-2 sm:gap-3", className)}
    >
      {[phoneE164, phoneSecondaryE164].map((phone) => {
        const display = formatSenegalDisplay(phone);
        return (
          <Button
            key={phone}
            asChild
            size="lg"
            variant="plaque"
            className={cn(
              "grow basis-36 px-2.5 tabular-nums has-[>svg]:px-2.5 sm:basis-40",
              buttonClassName,
            )}
          >
            <a href={telLink(phone)} aria-label={`Appeler le ${display}`}>
              <Phone aria-hidden />
              <PlaqueRule />
              {display}
            </a>
          </Button>
        );
      })}
    </div>
  );
}
