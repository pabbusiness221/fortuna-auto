import { notFound } from "next/navigation";

/**
 * Cible interne du proxy pour une fiche inexistante (FA-275, audit BUG-014) : `notFound()` est
 * appelé au prérendu, avant toute réponse. La page est donc servie avec un vrai statut 404, et la
 * page introuvable du site public garde son en-tête et son pied de page.
 */
export default function MissingDetailPage(): never {
  notFound();
}
