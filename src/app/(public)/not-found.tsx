import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Page introuvable du site public (fiche dépubliée, vendue puis archivée, adresse erronée). */
export default function PublicNotFound() {
  return (
    <div className="container-page flex flex-col items-center py-24 text-center">
      <p className="text-brand-gold-deep text-xs font-bold tracking-[0.3em] uppercase">
        Erreur 404
      </p>
      <h1 className="font-display-wide text-brand-black mt-3 text-3xl font-black sm:text-4xl">
        Page introuvable
      </h1>
      <p className="text-brand-gray-dark/80 mt-4 max-w-md">
        Cette page n&apos;existe pas ou n&apos;est plus disponible. Le véhicule que vous cherchez a
        peut-être déjà trouvé preneur.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link href="/vehicules">Voir les véhicules disponibles</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/contact">Nous contacter</Link>
        </Button>
      </div>
    </div>
  );
}
