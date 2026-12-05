import "server-only";

import { z } from "zod";

/**
 * Envoi d'e-mails par l'API Resend (FA-136), sans dépendance supplémentaire : un appel HTTPS.
 * Secrets lus dans les variables d'environnement, jamais exposés au navigateur.
 */

const RESEND_URL = "https://api.resend.com/emails";

const configSchema = z.object({
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(3),
});

export type EmailConfig = z.infer<typeof configSchema>;

/** Configuration Resend, ou `null` si l'envoi n'est pas configuré (développement, CI). */
export function emailConfig(
  env: Record<string, string | undefined> = process.env,
): EmailConfig | null {
  const parsed = configSchema.safeParse({
    RESEND_API_KEY: env.RESEND_API_KEY,
    EMAIL_FROM: env.EMAIL_FROM,
  });
  return parsed.success ? parsed.data : null;
}

/** Destinataires des notifications internes (liste séparée par des virgules). */
export function internalRecipients(
  env: Record<string, string | undefined> = process.env,
): string[] {
  return (env.EMAIL_ADMIN_NOTIFICATIONS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => z.email().safeParse(s).success);
}

export interface OutgoingEmail {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export type SendResult = { ok: true } | { ok: false; error: string };

export async function sendEmail(
  config: EmailConfig,
  email: OutgoingEmail,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  try {
    const response = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.EMAIL_FROM,
        to: email.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(email.replyTo ? { reply_to: email.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { ok: true };
    const detail = await response.text().catch(() => "");
    return { ok: false, error: `Resend ${response.status} ${detail.slice(0, 300)}` };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}
