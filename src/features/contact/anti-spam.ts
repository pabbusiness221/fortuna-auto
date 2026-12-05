import "server-only";

import { createHmac } from "node:crypto";

import { z } from "zod";

/**
 * Protection des formulaires publics (FA-188), côté serveur :
 * - clé client : empreinte HMAC de l'adresse IP (jamais stockée en clair), utilisée par la
 *   limitation de débit en base (`private.enforce_form_rate_limit`) ;
 * - vérification Cloudflare Turnstile, si la clé secrète est configurée.
 */

const secretSchema = z.string().min(32);

/** Empreinte de l'adresse IP (64 caractères hexadécimaux) ; `null` si le secret manque. */
export function clientKey(ip: string, secret: string | undefined): string | null {
  const parsed = secretSchema.safeParse(secret);
  if (!parsed.success) return null;
  return createHmac("sha256", parsed.data).update(ip).digest("hex");
}

/** Adresse IP du visiteur transmise par l'hébergeur (première entrée de `x-forwarded-for`). */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "inconnue";
}

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Vérifie le jeton Turnstile. Sans clé secrète configurée, la vérification est désactivée
 * (la limitation de débit et le champ piège restent actifs).
 */
export async function verifyCaptcha(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}
