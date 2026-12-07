/**
 * Vérifications du site en ligne (FA-175), sans dépendance : utilisées par
 * `scripts/verifier-lancement.mjs` et testées par `tests/unit/lancement.test.ts`.
 *
 * Chaque contrôle renvoie { id, label, status: "ok" | "fail" | "warn", detail }.
 * Le code n'envoie aucune donnée : uniquement des requêtes GET anonymes.
 */

import { findDemoTraces } from "../../src/features/launch/demo-data.mjs";

/** @typedef {{ id: string, label: string, status: "ok" | "fail" | "warn", detail: string }} SiteCheck */
/** @typedef {(url: string, init?: RequestInit) => Promise<Response>} FetchLike */

/** Seuil indicatif de temps de réponse de la page d'accueil (ms). */
export const SLOW_RESPONSE_MS = 1500;

/**
 * @param {string} id
 * @param {string} label
 * @param {boolean} ok
 * @param {string} detail
 * @param {"fail" | "warn"} [severity]
 * @returns {SiteCheck}
 */
function check(id, label, ok, detail, severity = "fail") {
  return { id, label, status: ok ? "ok" : severity, detail };
}

/**
 * Normalise l'adresse fournie : HTTPS obligatoire, sans chemin.
 * @param {string} input
 * @returns {URL}
 */
export function parseSiteUrl(input) {
  const url = new URL(input);
  if (url.protocol !== "https:") {
    throw new Error("L'adresse du site doit commencer par https://");
  }
  return new URL(url.origin);
}

/**
 * Extrait l'adresse canonique et la directive robots d'une page HTML.
 * @param {string} html
 * @returns {{ canonical: string | null, robots: string | null }}
 */
export function readHeadMeta(html) {
  const canonical =
    /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i.exec(html)?.[1] ??
    /<link[^>]+href=["']([^"']+)["'][^>]*rel=["']canonical["']/i.exec(html)?.[1] ??
    null;
  const robots =
    /<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)["']/i.exec(html)?.[1] ?? null;
  return { canonical, robots };
}

/**
 * Signaux de référencement d'une page (FA-219) : types JSON-LD, nombre de titres H1
 * et image de partage (og:image).
 * @param {string} html
 * @returns {{ jsonLdTypes: string[], h1Count: number, ogImage: string | null }}
 */
export function readSeoSignals(html) {
  /** @type {string[]} */
  const jsonLdTypes = [];
  for (const match of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const data = JSON.parse(match[1] ?? "");
      for (const item of Array.isArray(data) ? data : [data]) {
        if (item && typeof item["@type"] === "string") jsonLdTypes.push(item["@type"]);
      }
    } catch {
      jsonLdTypes.push("invalide");
    }
  }
  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;
  const ogImage =
    /<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i.exec(html)?.[1] ??
    /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i.exec(html)?.[1] ??
    null;
  return { jsonLdTypes, h1Count, ogImage };
}

/**
 * Exécute tous les contrôles contre `site` (origine HTTPS).
 * @param {URL} site
 * @param {FetchLike} fetchFn
 * @param {() => number} [clock]
 * @returns {Promise<SiteCheck[]>}
 */
export async function runLaunchChecks(site, fetchFn, clock = () => Date.now()) {
  /** @type {SiteCheck[]} */
  const results = [];
  const at = (/** @type {string} */ path) => new URL(path, site).toString();
  const get = (/** @type {string} */ path, init = {}) =>
    fetchFn(at(path), { redirect: "manual", ...init });

  // 1. HTTP redirige vers HTTPS (FA-168).
  try {
    const http = new URL(site);
    http.protocol = "http:";
    const res = await fetchFn(http.toString(), { redirect: "manual" });
    const location = res.headers.get("location") ?? "";
    results.push(
      check(
        "https-redirect",
        "HTTP redirige vers HTTPS",
        res.status >= 300 && res.status < 400 && location.startsWith("https://"),
        `${res.status} → ${location || "aucune redirection"}`,
      ),
    );
  } catch (error) {
    results.push(check("https-redirect", "HTTP redirige vers HTTPS", false, String(error)));
  }

  // 2. Accueil : disponible, rapide, indexable, adresse canonique sur le domaine (FA-167, FA-174).
  const started = clock();
  const home = await get("/");
  const elapsed = clock() - started;
  const html = home.ok ? await home.text() : "";
  results.push(
    check("home", "Page d'accueil disponible", home.status === 200, `HTTP ${home.status}`),
  );
  results.push(
    check(
      "home-speed",
      "Temps de réponse de l'accueil",
      elapsed <= SLOW_RESPONSE_MS,
      `${elapsed} ms (seuil ${SLOW_RESPONSE_MS} ms)`,
      "warn",
    ),
  );
  const meta = readHeadMeta(html);
  results.push(
    check(
      "canonical",
      "Adresse canonique sur le domaine",
      meta.canonical !== null && new URL(meta.canonical, site).origin === site.origin,
      meta.canonical ?? "absente",
    ),
  );
  results.push(
    check(
      "indexable",
      "Site indexable (environnement production)",
      meta.robots === null || !/noindex/i.test(meta.robots),
      meta.robots ?? "pas de directive robots",
    ),
  );

  // 2 bis. Référencement de l'accueil (FA-219) : données structurées, un seul H1, image de partage.
  const seo = readSeoSignals(html);
  results.push(
    check(
      "json-ld",
      "Données structurées (JSON-LD) valides",
      seo.jsonLdTypes.length > 0 && !seo.jsonLdTypes.includes("invalide"),
      seo.jsonLdTypes.join(", ") || "absentes",
    ),
  );
  results.push(
    check("h1", "Un seul titre H1 sur l'accueil", seo.h1Count === 1, `${seo.h1Count} titre(s) H1`),
  );
  let ogImageOk = false;
  let ogImageDetail = "absente";
  if (seo.ogImage) {
    try {
      const image = await fetchFn(new URL(seo.ogImage, site).toString(), { redirect: "manual" });
      const type = image.headers.get("content-type") ?? "";
      ogImageOk =
        /^https:\/\//.test(seo.ogImage) && image.status === 200 && type.startsWith("image/");
      ogImageDetail = `${seo.ogImage} → HTTP ${image.status} ${type}`.trim();
    } catch (error) {
      ogImageDetail = `${seo.ogImage} → ${String(error)}`;
    }
  }
  results.push(
    check("og-image", "Image de partage (og:image) accessible", ogImageOk, ogImageDetail),
  );

  // 3. En-têtes de sécurité (FA-164).
  const h = home.headers;
  const csp = h.get("content-security-policy") ?? "";
  results.push(
    check(
      "security-headers",
      "En-têtes de sécurité",
      csp.includes("frame-ancestors 'none'") &&
        !csp.includes("unsafe-eval") &&
        /max-age=\d+/.test(h.get("strict-transport-security") ?? "") &&
        h.get("x-content-type-options") === "nosniff",
      csp ? "CSP, HSTS, nosniff" : "CSP absente",
    ),
  );

  // 4. robots.txt et plan du site (FA-147, FA-148).
  const robots = await get("/robots.txt");
  const robotsBody = robots.ok ? await robots.text() : "";
  results.push(
    check(
      "robots",
      "robots.txt autorise l'exploration et cite le plan du site",
      robots.ok &&
        !/^Disallow:\s*\/\s*$/im.test(robotsBody) &&
        /Sitemap:\s*https:\/\//i.test(robotsBody),
      robots.ok ? "présent" : `HTTP ${robots.status}`,
    ),
  );
  const sitemap = await get("/sitemap.xml");
  const sitemapBody = sitemap.ok ? await sitemap.text() : "";
  results.push(
    check(
      "sitemap",
      "Plan du site sur le domaine, sans l'administration",
      sitemap.ok && sitemapBody.includes(`<loc>${site.origin}`) && !sitemapBody.includes("/admin"),
      sitemap.ok
        ? `${(sitemapBody.match(/<loc>/g) ?? []).length} adresse(s)`
        : `HTTP ${sitemap.status}`,
    ),
  );

  // 4 bis. Aucune donnée de démonstration de supabase/seed.sql (FA-226).
  const traces = [
    ...findDemoTraces(html).map((t) => `accueil : ${t}`),
    ...findDemoTraces(sitemapBody).map((t) => `plan du site : ${t}`),
  ];
  results.push(
    check(
      "demo-data",
      "Aucune donnée de démonstration (accueil, plan du site)",
      traces.length === 0,
      traces.length === 0 ? "aucune trace du seed" : traces.join(" ; "),
    ),
  );

  // 5. Pages publiques essentielles et pages légales (FA-204).
  for (const path of [
    "/vehicules",
    "/contact",
    "/mentions-legales",
    "/confidentialite",
    "/conditions",
  ]) {
    const res = await get(path);
    results.push(check(`page:${path}`, `Page ${path}`, res.status === 200, `HTTP ${res.status}`));
  }

  // 6. Accès protégés : administration redirigée, tâches planifiées refusées sans secret.
  const admin = await get("/admin/dashboard");
  results.push(
    check(
      "admin-protected",
      "Administration réservée aux connectés",
      admin.status >= 300 &&
        admin.status < 400 &&
        (admin.headers.get("location") ?? "").includes("/connexion"),
      `HTTP ${admin.status}`,
    ),
  );
  const cron = await get("/api/cron/reservations");
  results.push(
    check(
      "cron-protected",
      "Tâches planifiées protégées",
      cron.status === 401,
      `HTTP ${cron.status}`,
    ),
  );

  return results;
}

/**
 * @param {SiteCheck[]} results
 * @returns {{ failures: number, warnings: number }}
 */
export function summarize(results) {
  return {
    failures: results.filter((r) => r.status === "fail").length,
    warnings: results.filter((r) => r.status === "warn").length,
  };
}
