/**
 * Journal des erreurs serveur (FA-171).
 *
 * Chaque erreur captée par Next.js produit une ligne JSON unique sur la sortie d'erreur, lisible
 * et filtrable dans les journaux Vercel (Logs > niveau « error », recherche `request_error`),
 * et transmissible à un service externe par un Log Drain sans modifier le code.
 *
 * Données personnelles : ni en-têtes (cookies, jetons), ni paramètres d'adresse (`?telephone=`…),
 * ni pile d'appels complète. Le message est tronqué ; le `digest` relie la ligne à l'erreur
 * affichée côté navigateur.
 */

export interface RequestInfo {
  path: string;
  method: string;
}

export interface ErrorContext {
  routePath: string;
  routeType: string;
}

export interface ErrorReport {
  event: "request_error";
  level: "error";
  at: string;
  method: string;
  path: string;
  route: string;
  routeType: string;
  name: string;
  message: string;
  digest?: string;
}

const MAX_MESSAGE = 300;

/** Retire la chaîne de requête et le fragment : ils peuvent contenir des données saisies. */
export function stripQuery(path: string): string {
  return path.split(/[?#]/, 1)[0] || "/";
}

/** Masque adresses e-mail et numéros longs (téléphones, références bancaires) dans un message. */
export function redact(message: string): string {
  return message
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[e-mail]")
    .replace(/\+?\d[\d\s.-]{7,}\d/g, "[numéro]");
}

export function buildErrorReport(
  error: unknown,
  request: RequestInfo,
  context: ErrorContext,
  now: Date = new Date(),
): ErrorReport {
  const isError = error instanceof Error;
  const raw = isError ? error.message : String(error);
  const message = redact(raw).slice(0, MAX_MESSAGE);
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : undefined;
  return {
    event: "request_error",
    level: "error",
    at: now.toISOString(),
    method: request.method,
    path: stripQuery(request.path),
    route: context.routePath,
    routeType: context.routeType,
    name: isError ? error.name : typeof error,
    message,
    ...(digest ? { digest } : {}),
  };
}
