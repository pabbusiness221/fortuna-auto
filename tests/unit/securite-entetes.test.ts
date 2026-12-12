import { describe, expect, it } from "vitest";

import {
  TURNSTILE_ORIGIN,
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "@/lib/security-headers";

// FA-164 : en-têtes de sécurité HTTP.
const SUPABASE = "https://exemple.supabase.co";

const directive = (csp: string, name: string) =>
  csp
    .split("; ")
    .find((d) => d.startsWith(`${name} `) || d === name)
    ?.split(" ")
    .slice(1);

describe("politique de sécurité du contenu (CSP)", () => {
  it("n'autorise que le site lui-même, et Supabase pour les photos et les appels", () => {
    const csp = buildContentSecurityPolicy({ supabaseUrl: SUPABASE, isDev: false });
    expect(directive(csp, "default-src")).toEqual(["'self'"]);
    expect(directive(csp, "img-src")).toEqual(["'self'", "blob:", "data:", SUPABASE]);
    expect(directive(csp, "connect-src")).toEqual([
      "'self'",
      SUPABASE,
      "wss://exemple.supabase.co",
    ]);
  });

  it("interdit l'incrustation, les plugins et les formulaires vers l'extérieur", () => {
    const csp = buildContentSecurityPolicy({ supabaseUrl: SUPABASE, isDev: false });
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "form-action")).toEqual(["'self'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
  });

  it("n'autorise eval qu'en développement, et jamais de script tiers", () => {
    const prod = buildContentSecurityPolicy({ supabaseUrl: SUPABASE, isDev: false });
    const dev = buildContentSecurityPolicy({ supabaseUrl: SUPABASE, isDev: true });
    expect(directive(prod, "script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
  });

  it("reste valide sans URL Supabase ou avec une URL invalide", () => {
    for (const supabaseUrl of [undefined, "pas une url"]) {
      const csp = buildContentSecurityPolicy({ supabaseUrl, isDev: false });
      expect(directive(csp, "img-src")).toEqual(["'self'", "blob:", "data:"]);
      expect(directive(csp, "connect-src")).toEqual(["'self'"]);
    }
  });

  it("n'ouvre Cloudflare Turnstile que si la clé publique est configurée (FA-260)", () => {
    const without = buildContentSecurityPolicy({ supabaseUrl: SUPABASE, isDev: false });
    const withKey = buildContentSecurityPolicy({
      supabaseUrl: SUPABASE,
      isDev: false,
      turnstile: true,
    });
    expect(directive(without, "frame-src")).toEqual(["'none'"]);
    expect(directive(withKey, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      TURNSTILE_ORIGIN,
    ]);
    expect(directive(withKey, "frame-src")).toEqual([TURNSTILE_ORIGIN]);
    // Le widget charge son script depuis cette origine (src/components/site/turnstile.tsx).
    expect(TURNSTILE_ORIGIN).toBe("https://challenges.cloudflare.com");
    expect(directive(withKey, "frame-ancestors")).toEqual(["'none'"]);
  });

  it("utilise ws: pour une instance Supabase locale en HTTP", () => {
    const csp = buildContentSecurityPolicy({ supabaseUrl: "http://127.0.0.1:54321", isDev: true });
    expect(directive(csp, "connect-src")).toContain("ws://127.0.0.1:54321");
  });
});

describe("en-têtes de sécurité", () => {
  it("fournit HSTS, anti-incrustation, anti-sniffing, référent et permissions", () => {
    const headers = Object.fromEntries(
      buildSecurityHeaders({ supabaseUrl: SUPABASE, isDev: false }).map((h) => [h.key, h.value]),
    );
    expect(headers["Strict-Transport-Security"]).toMatch(/max-age=\d{8}/);
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  });
});
