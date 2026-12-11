import Image from "next/image";

import { cn } from "@/lib/utils";

import { WORDMARK } from "./wordmark-paths";

/**
 * Logo AXIS AUTO (FA-011, FA-012, section 1.3 ; nom AXIS AUTO depuis FA-253), trois déclinaisons :
 * - `full` : logo complet officiel (image transmise, sur fond clair uniquement) ;
 * - `wordmark` : logotype horizontal, pour l'en-tête et le pied de page, dessiné en SVG (FA-227) :
 *   mêmes contours que l'ancien texte en Archivo italique, sans police à télécharger ;
 * - `icon` : icône de marque.
 * Le logotype et l'icône sont PROVISOIRES jusqu'à réception du fichier original.
 * Couleurs du logo conservées telles quelles (or #C99A32), indépendamment de la palette du site
 * alignée sur la maquette en FA-235.
 */
type LogoProps =
  | { variant: "full"; className?: string; preload?: boolean }
  | { variant: "wordmark"; tone?: "light" | "dark"; tagline?: boolean; className?: string }
  | { variant: "icon"; size?: number; className?: string };

export function Logo(props: LogoProps) {
  if (props.variant === "full") {
    return (
      <Image
        src="/logos/axis-auto-logo-complet.webp"
        alt="AXIS AUTO – Vente, courtage, importation, pièces détachées"
        width={1080}
        height={700}
        preload={props.preload}
        sizes="(max-width: 640px) 90vw, 480px"
        className={cn("h-auto w-full", props.className)}
      />
    );
  }

  if (props.variant === "icon") {
    const size = props.size ?? 40;
    return (
      <Image
        src="/logos/axis-auto-icone.svg"
        alt="AXIS AUTO"
        width={size}
        height={size}
        className={props.className}
      />
    );
  }

  const { tone = "dark", tagline = false, className } = props;
  return (
    <span
      // align-top : sans texte, le bloc n'a plus de ligne de base ; aligné en haut, il garde la
      // place et la position de l'ancien logotype texte dans une ligne (lien de l'en-tête).
      className={cn("inline-flex flex-col align-top leading-none", className)}
      aria-label="AXIS AUTO"
      role="img"
    >
      {/* Même boîte que l'ancien texte : lettres de 20 px (text-xl), 24 px dès sm (text-2xl), et
          4 px de part et d'autre, soit les hauteurs de ligne 28 px et 32 px de ces classes. */}
      <svg
        viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
        className="box-content block h-5 w-auto self-start py-1 sm:h-6"
        aria-hidden
        focusable="false"
      >
        <path d={WORDMARK.axis} className={tone === "dark" ? "fill-brand-black" : "fill-white"} />
        <path d={WORDMARK.auto} className="fill-[#c99a32]" />
      </svg>
      <span aria-hidden className="mt-1 h-px w-full bg-linear-to-r from-[#c99a32] to-transparent" />
      {tagline && (
        <span
          aria-hidden
          className={cn(
            "mt-1.5 text-[0.6rem] font-semibold tracking-[0.3em] uppercase",
            tone === "dark" ? "text-brand-gray-dark" : "text-white/70",
          )}
        >
          Vente · Courtage · Importation · Pièces détachées
        </span>
      )}
    </span>
  );
}
