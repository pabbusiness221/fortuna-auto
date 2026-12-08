import { ArrowLeft, MessageCircle } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * Dossier introuvable dans l'espace client (FA-251) : identifiant erroné, dossier d'un
 * autre client (masqué par la RLS) ou lien périmé. La page reste dans le gabarit de
 * l'espace client, avec un retour vers le tableau de bord plutôt que vers le catalogue.
 */
export default function CustomerNotFound() {
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <p className="text-brand-gold-deep text-xs font-bold tracking-[0.3em] uppercase">
        Erreur 404
      </p>
      <h1 className="font-display text-brand-black mt-3 text-3xl font-bold sm:text-4xl">
        Dossier introuvable
      </h1>
      <p className="text-brand-gray-dark/80 mt-4 max-w-md">
        Ce dossier n&apos;existe pas ou n&apos;est pas rattaché à votre compte. Retrouvez vos
        réservations, achats, importations et demandes depuis votre espace.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link href="/compte">
            <ArrowLeft aria-hidden />
            Retour à mon espace
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/contact">
            <MessageCircle aria-hidden />
            Nous contacter
          </Link>
        </Button>
      </div>
    </div>
  );
}
