import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { loginPath } from "@/features/auth/redirect";
import { catalogueRedirect } from "@/features/catalogue/page-bounds";
import { partCatalogueRedirect } from "@/features/parts/catalogue-href";
import { isMissingDetailPage } from "@/features/seo/missing-pages";

/**
 * Proxy Next.js 16 (ex-middleware) – FA-050, FA-052.
 *
 * 1. Rafraîchit la session Supabase : les Server Components ne peuvent pas écrire de cookies,
 *    le renouvellement du jeton se fait donc ici, avant le rendu.
 * 2. Redirige de façon OPTIMISTE les visiteurs sans session : l'administration vers /connexion,
 *    l'espace client vers /inscription (code e-mail). Ce n'est pas le contrôle d'accès : chaque page et
 *    chaque Server Action revérifie la session et le rôle (src/features/auth/session.ts).
 * 3. Redirige en 308 une adresse du catalogue non canonique (FA-231, pièces : FA-278) ou au-delà
 *    de la dernière page (FA-230) : la page, rendue en streaming, ne peut plus changer son statut
 *    une fois la réponse commencée.
 * 4. Répond 404 pour une fiche inexistante (FA-275) : la page, rendue en streaming, ne pourrait
 *    plus que la signaler en `noindex` avec un statut 200 (src/features/seo/missing-pages.ts).
 */

const PROTECTED_PREFIXES = ["/admin", "/compte"];

/** Page introuvable du site public, prérendue avec le statut 404 (FA-275). */
const MISSING_PAGE_PATH = "/page-introuvable";

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let hasSession = false;

  if (url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // En-têtes anti-cache fournis par @supabase/ssr : une réponse portant un cookie de
          // session ne doit jamais être mise en cache par un CDN.
          for (const [header, value] of Object.entries(headers ?? {})) {
            response.headers.set(header, value);
          }
        },
      },
    });
    // Aucun code entre la création du client et cet appel (recommandation @supabase/ssr).
    try {
      const { data } = await supabase.auth.getClaims();
      hasSession = Boolean(data?.claims?.sub);
    } catch {
      hasSession = false;
    }
  }

  const { pathname, search } = request.nextUrl;
  const catalogueTarget =
    (await catalogueRedirect(request.nextUrl)) ?? partCatalogueRedirect(request.nextUrl);
  if (catalogueTarget) {
    const redirect = NextResponse.redirect(new URL(catalogueTarget, request.url), 308);
    // Permanente pour les moteurs, mais jamais gardée en cache : une page au-delà de la dernière
    // redevient valide dès que le catalogue s'agrandit, un paramètre ignoré aujourd'hui peut
    // devenir un filtre demain.
    redirect.headers.set("Cache-Control", "no-store");
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  if (!hasSession && isProtected(pathname)) {
    const redirect = NextResponse.redirect(new URL(loginPath(`${pathname}${search}`), request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  if (await isMissingDetailPage(request)) {
    // Réécrite vers la page introuvable prérendue, servie en 404 (un `status` passé à la
    // réécriture de l'adresse d'origine serait ignoré : la page partirait en streaming, en 200).
    const missing = NextResponse.rewrite(new URL(MISSING_PAGE_PATH, request.url));
    for (const cookie of response.cookies.getAll()) missing.cookies.set(cookie);
    return missing;
  }

  return response;
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques, l'optimisation d'images et les icônes.
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|logos/|icons/|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
