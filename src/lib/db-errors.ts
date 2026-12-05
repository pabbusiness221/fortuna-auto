/**
 * Message lisible pour une erreur PostgREST. Les fonctions SQL rédigent leurs messages métier
 * (codes 22023 : saisie, 23514 : règle métier) ; les autres erreurs restent génériques pour ne
 * rien divulguer de la base.
 */
export function dbMessage(
  error: { code?: string; message?: string } | null,
  fallback = "Opération refusée.",
): string {
  if (!error) return fallback;
  if ((error.code === "22023" || error.code === "23514") && error.message) {
    return `${error.message}.`;
  }
  if (error.code === "23505") return "Cet enregistrement existe déjà.";
  if (error.code === "42501") return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  return fallback;
}
