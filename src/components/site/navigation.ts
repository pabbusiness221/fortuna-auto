/** Navigation principale du site public (FA-020, FA-021, section 3.1). */
export const MAIN_NAV = [
  { href: "/vehicules", label: "Véhicules" },
  { href: "/importation", label: "Importation" },
  { href: "/courtage", label: "Courtage" },
  { href: "/pieces-detachees", label: "Pièces détachées" },
  { href: "/services", label: "Services" },
  { href: "/guides", label: "Guides" },
  { href: "/a-propos", label: "À propos" },
  { href: "/contact", label: "Contact" },
] as const;

/** Pages de contenu reliées depuis le pied de page (FA-212). */
export const SECONDARY_NAV = [{ href: "/marques", label: "Marques" }] as const;

/** Espace client (EPIC 18) : sans session, le visiteur est dirigé vers l'accès par code e-mail. */
export const CUSTOMER_AREA = { href: "/compte", label: "Espace client" } as const;

/** Pages légales (FA-029, section 4.11). */
export const LEGAL_NAV = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/conditions", label: "Conditions générales et de réservation" },
  { href: "/confidentialite", label: "Confidentialité et cookies" },
] as const;

/**
 * Lien de navigation de la page courante. Sans adresse connue (`null` : rendu d'attente, FA-271),
 * aucun lien n'est signalé.
 */
export function isMainNavActive(pathname: string | null, href: string): boolean {
  return pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
}
