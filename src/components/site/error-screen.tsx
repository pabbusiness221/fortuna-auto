"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";

interface ErrorScreenProps {
  error: unknown;
  retry: () => void;
  /** Lien de repli : accueil du site, tableau de bord ou espace client. */
  home: { href: string; label: string };
}

/**
 * Écran d'erreur commun (FA-171). Aucun détail technique n'est montré au visiteur : seule la
 * référence (`digest`) l'est, pour retrouver l'erreur dans les journaux du serveur.
 */
export function ErrorScreen({ error, retry, home }: ErrorScreenProps) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : null;
  return (
    <div role="alert" className="container-page flex flex-col items-center py-24 text-center">
      <p className="text-brand-gold-deep text-xs font-bold tracking-[0.3em] uppercase">
        Erreur inattendue
      </p>
      <h1 className="font-display-wide text-brand-black mt-3 text-3xl font-black sm:text-4xl">
        Un problème est survenu
      </h1>
      <p className="text-brand-gray-dark/80 mt-4 max-w-md">
        La page n&apos;a pas pu s&apos;afficher. Réessayez dans un instant ; si le problème
        persiste, contactez-nous en indiquant la référence ci-dessous.
      </p>
      {digest ? (
        <p className="text-muted-foreground mt-2 font-mono text-xs">Référence : {digest}</p>
      ) : null}
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button size="lg" onClick={() => retry()}>
          Réessayer
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={home.href}>{home.label}</Link>
        </Button>
      </div>
    </div>
  );
}
