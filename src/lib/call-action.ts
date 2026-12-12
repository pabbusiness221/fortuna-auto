import { unstable_rethrow } from "next/navigation";

/**
 * Appel d'une Server Action depuis le navigateur, protégé contre les coupures réseau (FA-260).
 *
 * Sans connexion (réseau mobile instable, serveur injoignable), l'appel d'une Server Action
 * rejette sa promesse. Lancée dans `startTransition`, cette erreur remontait jusqu'à la page
 * d'erreur : le formulaire disparaissait avec tout ce que le visiteur avait saisi. L'échec devient
 * ici un résultat d'erreur ordinaire, affiché par le formulaire, qui garde la saisie.
 *
 * Les interruptions de Next.js (redirection, 404, 403) ne sont pas des échecs : elles sont relancées.
 */
export const CONNECTION_LOST_ERROR =
  "La connexion a été interrompue avant la confirmation. Vérifiez votre connexion puis réessayez : vos informations sont conservées.";

export type ActionFailure = { ok: false; error: string };

export async function callAction<R>(action: () => Promise<R>): Promise<R | ActionFailure> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: CONNECTION_LOST_ERROR };
  }
}
