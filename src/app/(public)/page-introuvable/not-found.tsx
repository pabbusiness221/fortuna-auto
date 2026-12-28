import type { Metadata } from "next";

import { NotFoundContent } from "@/components/site/not-found-content";
import { restrictedRobots } from "@/features/seo/metadata";

/** Sans ce fichier au même niveau que la page, l'onglet d'une fiche retirée affichait l'accueil. */
export const metadata: Metadata = {
  title: "Page introuvable",
  robots: restrictedRobots({ follow: true }),
};

export default function MissingDetailNotFound() {
  return <NotFoundContent />;
}
