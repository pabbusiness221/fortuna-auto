/**
 * En-têtes de sécurité HTTP appliqués à toutes les réponses (FA-164).
 *
 * La CSP est statique (sans nonce) : un nonce imposerait le rendu dynamique de chaque page et
 * casserait le pré-rendu partiel (cacheComponents). Next.js injecte des scripts en ligne pour
 * l'hydratation, d'où `'unsafe-inline'` sur script-src ; le risque XSS reste contenu par React
 * (échappement systématique) et par l'absence de tout script tiers. `'unsafe-eval'` n'est
 * ajouté qu'en développement (rechargement à chaud).
 *
 * Mesure d'audience (FA-217) : en production, Vercel Web Analytics et Speed Insights chargent
 * leurs scripts et envoient leurs mesures sur le domaine du site lui-même (`/_vercel/insights`,
 * `/_vercel/speed-insights`), couverts par `'self'`. Aucune origine tierce n'est donc ouverte ;
 * les versions « debug » servies par va.vercel-scripts.com ne sont jamais chargées, la mesure
 * étant désactivée hors production.
 *
 * Seule exception, l'anti-robot Cloudflare Turnstile (FA-188, FA-260) : son widget charge un script
 * et un cadre servis par `challenges.cloudflare.com`. Cette origine n'est ouverte (script-src,
 * frame-src) que si la clé publique est configurée, c'est-à-dire quand le widget est affiché. Sans
 * cette ouverture, la CSP bloquait le widget : aucun jeton, et le serveur refusait tous les
 * formulaires publics. La clé et les en-têtes étant fixés au build, ajouter ou retirer la clé
 * impose un redéploiement.
 */

export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

type HeaderOptions = {
  /** URL du projet Supabase (photos publiques, appels navigateur éventuels). */
  supabaseUrl?: string;
  isDev: boolean;
  /** Vrai si `NEXT_PUBLIC_TURNSTILE_SITE_KEY` est configurée (widget anti-robot affiché). */
  turnstile?: boolean;
};

function supabaseOrigins(supabaseUrl?: string): { https: string; wss: string } | null {
  if (!supabaseUrl) return null;
  try {
    const url = new URL(supabaseUrl);
    return { https: url.origin, wss: `${url.protocol === "http:" ? "ws:" : "wss:"}//${url.host}` };
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy({
  supabaseUrl,
  isDev,
  turnstile = false,
}: HeaderOptions): string {
  const supabase = supabaseOrigins(supabaseUrl);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(isDev ? ["'unsafe-eval'"] : []),
      ...(turnstile ? [TURNSTILE_ORIGIN] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", ...(supabase ? [supabase.https] : [])],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(supabase ? [supabase.https, supabase.wss] : [])],
    "frame-src": turnstile ? [TURNSTILE_ORIGIN] : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  // Pas de `upgrade-insecure-requests` : HSTS impose déjà HTTPS en production, et la directive
  // casserait le serveur local en HTTP (tests de bout en bout sur `next start`).
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

export function buildSecurityHeaders(options: HeaderOptions): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    // HSTS : ignoré par les navigateurs en HTTP, actif dès le domaine en HTTPS (Vercel).
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
