/** Navigation principale du site public (FA-020, FA-021, section 3.1). */
export const MAIN_NAV = [
  { href: "/vehicules", label: "Véhicules" },
  { href: "/importation", label: "Importation" },
  { href: "/courtage", label: "Courtage" },
  { href: "/services", label: "Services" },
  { href: "/a-propos", label: "À propos" },
  { href: "/contact", label: "Contact" },
] as const;

/** Pages légales (FA-029, section 4.11). */
export const LEGAL_NAV = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/conditions", label: "Conditions générales et de réservation" },
  { href: "/confidentialite", label: "Confidentialité et cookies" },
] as const;
