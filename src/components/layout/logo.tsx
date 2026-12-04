import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Logo FORTUNA AUTO (FA-011, FA-012, section 1.3), trois déclinaisons :
 * - `full` : logo complet officiel (image transmise, sur fond clair uniquement) ;
 * - `wordmark` : logotype horizontal, pour l'en-tête et le pied de page ;
 * - `icon` : icône de marque.
 * Le logotype et l'icône sont PROVISOIRES jusqu'à réception du fichier original.
 */
type LogoProps =
  | { variant: "full"; className?: string; priority?: boolean }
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
        priority={props.priority}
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
      className={cn("inline-flex flex-col leading-none", className)}
      aria-label="FORTUNA AUTO"
      role="img"
    >
      <span className="font-display-wide text-xl font-black tracking-tight italic sm:text-2xl">
        <span className={tone === "dark" ? "text-brand-black" : "text-white"}>FORTUNA</span>{" "}
        <span className="text-brand-gold">AUTO</span>
      </span>
      <span
        aria-hidden
        className="from-brand-gold mt-1 h-px w-full bg-linear-to-r to-transparent"
      />
      {tagline && (
        <span
          aria-hidden
          className={cn(
            "mt-1.5 text-[0.6rem] font-semibold tracking-[0.3em] uppercase",
            tone === "dark" ? "text-brand-gray-dark" : "text-white/70",
          )}
        >
          Vente · Courtage · Importation
        </span>
      )}
    </span>
  );
}
