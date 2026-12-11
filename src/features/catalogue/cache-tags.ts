/**
 * Étiquettes de cache du site public. Les lectures publiques sont partagées entre visiteurs
 * (`"use cache"`) ; toute modification dans l'administration invalide l'étiquette concernée
 * (`updateTag`) pour que le site reflète le changement à la requête suivante.
 */
export const CACHE_TAGS = {
  /** Véhicules publiés, photos, documents publiables, marques, modèles et catégories. */
  catalogue: "catalogue",
  /** Paramètres publics de l'entreprise (téléphone, adresse, mentions légales). */
  settings: "parametres",
  testimonials: "temoignages",
  /** Pièces détachées publiées, leurs photos et leurs catégories (FA-255). */
  parts: "pieces",
  /** Pays d'origine proposés (courtage, importation). */
  origins: "pays-origine",
} as const;

/**
 * Durée de vie d'un résultat d'erreur (base injoignable) : nouvel essai 30 secondes plus tard.
 * L'expiration reste à 5 minutes pour que la page soit tout de même prérendue (avec le message
 * d'indisponibilité) au lieu de bloquer la compilation quand la base n'est pas accessible.
 */
export const UNAVAILABLE_CACHE_LIFE = { stale: 30, revalidate: 30, expire: 300 } as const;
