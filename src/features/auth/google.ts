import { safeRedirectPath } from "@/features/auth/redirect";

/**
 * Connexion de l'espace client avec Google (FA-245). Google garantit que l'adresse e-mail
 * appartient bien au client : les dossiers soumis sans compte avec cette adresse peuvent donc
 * être rattachés, comme après un code reçu par e-mail. Réservée aux comptes clients : le
 * personnel se connecte par mot de passe.
 */

/** Issues possibles du retour de Google, transmises par `?google=` à la page de connexion. */
export const GOOGLE_OUTCOMES = {
  annule: "Connexion avec Google annulée.",
  erreur: "La connexion avec Google n'a pas abouti. Réessayez.",
  indisponible: "Connexion avec Google indisponible pour le moment. Réessayez plus tard.",
  desactive: "Ce compte est désactivé. Contactez FORTUNA AUTO.",
  personnel:
    "Membres de l'équipe : connectez-vous avec votre adresse e-mail et votre mot de passe.",
} as const;

export type GoogleOutcome = keyof typeof GOOGLE_OUTCOMES;

/** Message à afficher pour `?google=…`, ou `null` si la valeur est absente ou inconnue. */
export function googleOutcomeMessage(value: unknown): string | null {
  return typeof value === "string" && Object.hasOwn(GOOGLE_OUTCOMES, value)
    ? GOOGLE_OUTCOMES[value as GoogleOutcome]
    : null;
}

/** Lien qui lance la connexion Google, avec retour vers `next` (chemin interne uniquement). */
export function googleStartPath(next?: string): string {
  const safe = safeRedirectPath(next, "");
  return safe ? `/auth/google?suivant=${encodeURIComponent(safe)}` : "/auth/google";
}
