import { slugify } from "@/utils/slug";

/**
 * URL d'une fiche pièce (FA-255) : nom puis référence, ex.
 * /pieces-detachees/plaquettes-de-frein-avant-pce-2026-00001. Seule la référence identifie la
 * pièce : si le nom change, l'ancienne adresse redirige vers la nouvelle.
 */

const REFERENCE_AT_END = /(?:^|-)(pce-\d{4}-\d{5})$/;

export interface PartUrlParts {
  reference: string;
  name: string;
}

export function partSlug(p: PartUrlParts): string {
  const title = slugify(p.name);
  const reference = p.reference.toLowerCase();
  return title ? `${title}-${reference}` : reference;
}

export function partPath(p: PartUrlParts): string {
  return `/pieces-detachees/${partSlug(p)}`;
}

/** Référence (« PCE-2026-00001 ») contenue dans une adresse, ou `null`. */
export function partReferenceFromSlug(slug: string): string | null {
  const match = REFERENCE_AT_END.exec(slug.toLowerCase());
  return match ? match[1]!.toUpperCase() : null;
}
