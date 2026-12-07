import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Logo FORTUNA AUTO (FA-011, FA-012, section 1.3, FA-235), trois déclinaisons :
 * - `full` : logo complet officiel (image transmise, sur fond clair uniquement) ;
 * - `wordmark` : logotype horizontal, pour l'en-tête et le pied de page : icône « FA » et
 *   nom en Playfair Display (police des titres, déjà chargée), « AUTO » en or dégradé ;
 * - `icon` : icône de marque.
 * Le logotype et l'icône sont PROVISOIRES jusqu'à réception du fichier original.
 */
type LogoProps =
  | { variant: "full"; className?: string; preload?: boolean }
  | { variant: "wordmark"; tone?: "light" | "dark"; tagline?: boolean; className?: string }
  | { variant: "icon"; size?: number; className?: string };

export function Logo(props: LogoProps) {
  if (props.variant === "full") {
    return (
      <Image
        src="/logos/fortuna-auto-logo-complet.webp"
        alt="FORTUNA AUTO – Vente, courtage, importation"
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
        src="/logos/fortuna-auto-icone.svg"
        alt="FORTUNA AUTO"
        width={size}
        height={size}
        className={props.className}
      />
    );
  }

  const { tone = "dark", tagline = false, className } = props;
  return (
    <span
      className={cn("inline-flex items-center gap-2 align-top leading-none", className)}
      aria-label="FORTUNA AUTO"
      role="img"
    >
      {/* Icône décorative : le nom est donné par l'étiquette du bloc. */}
      <Image
        src="/logos/fortuna-auto-icone.svg"
        alt=""
        width={36}
        height={36}
        className="size-9 shrink-0"
      />
      <span className="flex flex-col" aria-hidden>
        <span
          className={cn(
            "font-display text-xl font-bold tracking-wide whitespace-nowrap",
            tone === "dark" ? "text-brand-black" : "text-white",
          )}
        >
          FORTUNA <span className="text-gold-gradient">AUTO</span>
        </span>
        {tagline && (
          <span
            className={cn(
              "mt-1.5 text-[0.6rem] font-semibold tracking-[0.3em] uppercase",
              tone === "dark" ? "text-brand-gray-dark" : "text-white/70",
            )}
          >
            Vente · Courtage · Importation
          </span>
        )}
      </span>
    </span>
  );
}
