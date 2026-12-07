import { describe, expect, it } from "vitest";

import {
  evaluateReadiness,
  readServerConfig,
  summarizeReadiness,
  type LaunchData,
  type ServerConfig,
} from "@/features/launch/readiness";
import { buildErrorReport, redact, stripQuery } from "@/features/monitoring/report";

import {
  parseSiteUrl,
  readHeadMeta,
  readSeoSignals,
  runLaunchChecks,
  summarize,
} from "../../scripts/lib/launch-checks.mjs";

// Sprint 12 : préparation de la production (FA-174), vérification du lancement (FA-175),
// surveillance des erreurs (FA-171).

const COMPLETE: LaunchData = {
  settings: {
    legalName: "Fortuna Auto SARL",
    legalForm: "SARL",
    ninea: "000000000",
    rccm: "SN-DKR-0000-B-0000",
    address: "Dakar",
    openingHours: "Lun-Sam 9h-19h",
    city: "Dakar",
    hasOpeningHoursSpec: true,
    contactEmail: "contact@exemple.sn",
    publicationDirector: "Directeur",
    waveAccount: "+221700000000",
    orangeMoneyAccount: null,
    depositDefaultXofMinor: 500000n,
    reservationValidityHours: 72,
    paymentDelayHours: 48,
    cancellationTerms: "Conditions",
    refundTerms: "Remboursement",
    invoiceTaxMention: "TVA non applicable",
  },
  depositTierCount: 0,
  publishedVehicleCount: 3,
  activeSuperAdminCount: 2,
  demoVehicleReferences: [],
  demoTestimonialCount: 0,
};

const PRODUCTION: ServerConfig = readServerConfig({
  NEXT_PUBLIC_APP_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://fortuna-auto.sn",
  SUPABASE_SERVICE_ROLE_KEY: "secret",
  RESEND_API_KEY: "re_secret",
  EMAIL_FROM: "FORTUNA AUTO <noreply@fortuna-auto.sn>",
  EMAIL_ADMIN_NOTIFICATIONS: "equipe@fortuna-auto.sn",
  CRON_SECRET: "c".repeat(32),
  RATE_LIMIT_SECRET: "r".repeat(64),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "site",
  TURNSTILE_SECRET_KEY: "secret",
});

const statusOf = (data: LaunchData, config: ServerConfig, id: string) =>
  evaluateReadiness(data, config)
    .flatMap((g) => g.checks)
    .find((c) => c.id === id)?.status;

describe("contrôle de mise en ligne (FA-174)", () => {
  it("ne signale aucun point bloquant quand tout est renseigné", () => {
    const summary = summarizeReadiness(evaluateReadiness(COMPLETE, PRODUCTION));
    expect(summary).toEqual({ blocking: 0, warnings: 0, manual: 5, ready: true });
  });

  it("bloque sur chaque information légale manquante (FA-208)", () => {
    for (const [field, id] of [
      ["ninea", "legal-ids"],
      ["legalName", "legal-identity"],
      ["address", "address-hours"],
      ["publicationDirector", "publication-director"],
    ] as const) {
      const data = { ...COMPLETE, settings: { ...COMPLETE.settings, [field]: "  " } };
      expect(statusOf(data, PRODUCTION, id), field).toBe("missing");
    }
  });

  it("accepte un acompte par paliers à la place du montant par défaut", () => {
    const noDefault = {
      ...COMPLETE,
      settings: { ...COMPLETE.settings, depositDefaultXofMinor: null },
    };
    expect(statusOf(noDefault, PRODUCTION, "deposit")).toBe("missing");
    expect(statusOf({ ...noDefault, depositTierCount: 2 }, PRODUCTION, "deposit")).toBe("ok");
  });

  it("la mention fiscale et le second super administrateur sont recommandés, non bloquants", () => {
    const data = {
      ...COMPLETE,
      activeSuperAdminCount: 1,
      settings: { ...COMPLETE.settings, invoiceTaxMention: null },
    };
    expect(summarizeReadiness(evaluateReadiness(data, PRODUCTION))).toMatchObject({
      blocking: 0,
      warnings: 2,
      ready: true,
    });
  });

  it("exige l'environnement production en HTTPS sur le domaine final", () => {
    for (const env of [
      { NEXT_PUBLIC_APP_ENV: "test", NEXT_PUBLIC_SITE_URL: "https://fortuna-auto.sn" },
      { NEXT_PUBLIC_APP_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://fortuna-auto.sn" },
      { NEXT_PUBLIC_APP_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://localhost:3000" },
    ]) {
      expect(
        statusOf(
          COMPLETE,
          { ...PRODUCTION, ...readServerConfig(env), hasServiceRoleKey: true },
          "app-env",
        ),
      ).toBe("missing");
    }
  });

  it("refuse l'expéditeur d'exemple et les secrets trop courts", () => {
    const config = readServerConfig({
      ...{ RESEND_API_KEY: "re", EMAIL_FROM: "FORTUNA AUTO <noreply@example.com>" },
      CRON_SECRET: "court",
      RATE_LIMIT_SECRET: "r".repeat(31),
    });
    expect(statusOf(COMPLETE, config, "emails")).toBe("missing");
    expect(statusOf(COMPLETE, config, "cron")).toBe("missing");
    expect(statusOf(COMPLETE, config, "rate-limit")).toBe("missing");
  });

  it("ne transporte jamais la valeur d'un secret", () => {
    const serialized = JSON.stringify(PRODUCTION);
    for (const secret of ["re_secret", "c".repeat(32), "r".repeat(64)]) {
      expect(serialized).not.toContain(secret);
    }
  });
});

describe("journal des erreurs serveur (FA-171)", () => {
  it("produit une ligne structurée sans chaîne de requête ni en-têtes", () => {
    const error = Object.assign(new Error("Échec de lecture"), { digest: "123456" });
    const report = buildErrorReport(
      error,
      { path: "/vehicules?telephone=771112233", method: "GET" },
      { routePath: "/(public)/vehicules", routeType: "render" },
      new Date("2026-12-05T10:00:00Z"),
    );
    expect(report).toEqual({
      event: "request_error",
      level: "error",
      at: "2026-12-05T10:00:00.000Z",
      method: "GET",
      path: "/vehicules",
      route: "/(public)/vehicules",
      routeType: "render",
      name: "Error",
      message: "Échec de lecture",
      digest: "123456",
    });
  });

  it("masque e-mails et numéros, et tronque les messages longs", () => {
    expect(redact("client moussa@exemple.sn au +221 77 111 22 33")).toBe(
      "client [e-mail] au [numéro]",
    );
    const report = buildErrorReport(
      "x".repeat(1000),
      { path: "/", method: "POST" },
      { routePath: "/", routeType: "action" },
    );
    expect(report.message).toHaveLength(300);
    expect(report.name).toBe("string");
    expect(stripQuery("?a=1")).toBe("/");
  });
});

/** Faux site : réponses par chemin, pour tester le script sans réseau. */
function fakeSite(overrides: Record<string, () => Response> = {}) {
  const origin = "https://fortuna-auto.sn";
  const securityHeaders = {
    "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
    "strict-transport-security": "max-age=63072000",
    "x-content-type-options": "nosniff",
  };
  const routes: Record<string, () => Response> = {
    "http://fortuna-auto.sn/": () =>
      new Response(null, { status: 308, headers: { location: `${origin}/` } }),
    [`${origin}/`]: () =>
      new Response(
        `<head><link rel="canonical" href="${origin}"/>` +
          `<meta property="og:image" content="${origin}/opengraph-image"/></head>` +
          `<body><h1>Voitures au Sénégal</h1>` +
          `<script type="application/ld+json">{"@context":"https://schema.org","@type":"AutoDealer"}</script></body>`,
        { status: 200, headers: securityHeaders },
      ),
    [`${origin}/opengraph-image`]: () =>
      new Response("png", { status: 200, headers: { "content-type": "image/png" } }),
    [`${origin}/robots.txt`]: () =>
      new Response(`User-Agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${origin}/sitemap.xml`),
    [`${origin}/sitemap.xml`]: () =>
      new Response(`<urlset><url><loc>${origin}/vehicules</loc></url></urlset>`),
    [`${origin}/admin/dashboard`]: () =>
      new Response(null, { status: 307, headers: { location: "/connexion?suivant=/admin" } }),
    [`${origin}/api/cron/reservations`]: () => new Response("{}", { status: 401 }),
    ...overrides,
  };
  return async (url: string) => (routes[url] ?? (() => new Response("ok", { status: 200 })))();
}

describe("vérification du site en ligne (FA-175)", () => {
  const site = parseSiteUrl("https://fortuna-auto.sn/chemin");

  it("refuse une adresse non HTTPS et ne garde que l'origine", () => {
    expect(() => parseSiteUrl("http://fortuna-auto.sn")).toThrow(/https/);
    expect(site.toString()).toBe("https://fortuna-auto.sn/");
  });

  it("valide un site correctement déployé", async () => {
    const results = await runLaunchChecks(site, fakeSite(), () => 0);
    expect(results.filter((r) => r.status !== "ok")).toEqual([]);
    expect(summarize(results)).toEqual({ failures: 0, warnings: 0 });
  });

  it("détecte un site encore en noindex, une administration ouverte et un cron public", async () => {
    const results = await runLaunchChecks(
      site,
      fakeSite({
        "https://fortuna-auto.sn/": () =>
          new Response('<meta name="robots" content="noindex, nofollow">', { status: 200 }),
        "https://fortuna-auto.sn/admin/dashboard": () => new Response("admin", { status: 200 }),
        "https://fortuna-auto.sn/api/cron/reservations": () => new Response("{}", { status: 200 }),
        "https://fortuna-auto.sn/robots.txt": () => new Response("User-Agent: *\nDisallow: /"),
      }),
      () => 0,
    );
    const failed = results.filter((r) => r.status === "fail").map((r) => r.id);
    expect(failed).toEqual(
      expect.arrayContaining([
        "indexable",
        "canonical",
        "security-headers",
        "robots",
        "admin-protected",
        "cron-protected",
      ]),
    );
  });

  it("détecte un accueil sans données structurées, sans H1 unique ni image de partage (FA-219)", async () => {
    const results = await runLaunchChecks(
      site,
      fakeSite({
        "https://fortuna-auto.sn/": () =>
          new Response(
            '<link rel="canonical" href="https://fortuna-auto.sn"/><h1>A</h1><h1 class="x">B</h1>' +
              '<script type="application/ld+json">{invalide</script>',
            { status: 200 },
          ),
      }),
      () => 0,
    );
    const failed = results.filter((r) => r.status === "fail").map((r) => r.id);
    expect(failed).toEqual(expect.arrayContaining(["json-ld", "h1", "og-image"]));
    expect(results.find((r) => r.id === "h1")?.detail).toBe("2 titre(s) H1");
  });

  it("refuse une image de partage introuvable ou qui n'est pas une image", async () => {
    const results = await runLaunchChecks(
      site,
      fakeSite({
        "https://fortuna-auto.sn/opengraph-image": () => new Response("page", { status: 404 }),
      }),
      () => 0,
    );
    expect(results.find((r) => r.id === "og-image")?.status).toBe("fail");
  });

  it("lit les signaux de référencement quel que soit l'ordre des attributs", () => {
    expect(
      readSeoSignals(
        '<meta content="https://a.sn/og.png" property="og:image">' +
          '<script type="application/ld+json">[{"@type":"Article"},{"@type":"BreadcrumbList"}]</script>',
      ),
    ).toEqual({
      jsonLdTypes: ["Article", "BreadcrumbList"],
      h1Count: 0,
      ogImage: "https://a.sn/og.png",
    });
  });

  it("signale une page d'accueil lente comme avertissement", async () => {
    let t = 0;
    const results = await runLaunchChecks(site, fakeSite(), () => (t += 2000));
    expect(results.find((r) => r.id === "home-speed")?.status).toBe("warn");
  });

  it("lit l'adresse canonique quel que soit l'ordre des attributs", () => {
    expect(readHeadMeta('<link href="https://a.sn/" rel="canonical">').canonical).toBe(
      "https://a.sn/",
    );
  });
});
