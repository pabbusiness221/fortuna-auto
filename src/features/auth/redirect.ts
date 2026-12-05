/**
 * Assainit une destination de redirection reçue de l'extérieur (`?suivant=`) : seuls les chemins
 * internes sont acceptés, pour éviter les redirections ouvertes vers un site tiers (OWASP).
 */
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\\]/;

export function safeRedirectPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return fallback;
  // Un chemin interne commence par un seul « / » ; « // » ou « /\ » désignent un autre hôte.
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  try {
    // Caractères de contrôle (tabulations, retours ligne : ignorés par les navigateurs, ou
    // injection d'en-têtes) et barres obliques inverses, y compris sous forme encodée.
    if (UNSAFE_CHARS.test(value) || UNSAFE_CHARS.test(decodeURIComponent(value))) return fallback;
    const url = new URL(value, "http://interne.invalid");
    if (url.origin !== "http://interne.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/** Page d'accueil après connexion, selon le type de compte. */
export function homePathFor(isStaff: boolean): string {
  return isStaff ? "/admin/dashboard" : "/compte";
}

/** Espace client : connexion par code e-mail (`/inscription`), distincte de celle du personnel. */
export const CUSTOMER_ACCESS_PATH = "/inscription";

function isCustomerArea(path: string): boolean {
  return path === "/compte" || path.startsWith("/compte/") || path.startsWith("/compte?");
}

/** Page de connexion adaptée à la destination : code e-mail pour l'espace client, mot de passe sinon. */
export function loginPath(next?: string): string {
  if (!next) return "/connexion";
  const page = isCustomerArea(next) ? CUSTOMER_ACCESS_PATH : "/connexion";
  return `${page}?suivant=${encodeURIComponent(next)}`;
}
