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
 */

type HeaderOptions = {
  /** URL du projet Supabase (photos publiques, appels navigateur éventuels). */
  supabaseUrl?: string;
  isDev: boolean;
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

export function buildContentSecurityPolicy({ supabaseUrl, isDev }: HeaderOptions): string {
  const supabase = supabaseOrigins(supabaseUrl);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", ...(supabase ? [supabase.https] : [])],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(supabase ? [supabase.https, supabase.wss] : [])],
    "frame-src": ["'none'"],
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
