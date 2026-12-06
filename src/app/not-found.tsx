import type { Metadata } from "next";

import { NotFoundContent } from "@/components/site/not-found-content";
import { restrictedRobots } from "@/features/seo/metadata";

export const metadata: Metadata = {
  title: "Page introuvable",
  robots: restrictedRobots({ follow: true }),
};

/** Adresse inconnue hors des pages publiques (FA-171) : même page, aux couleurs du site. */
export default function RootNotFound() {
  return (
    <main className="flex flex-1 flex-col">
      <NotFoundContent />
    </main>
  );
}
