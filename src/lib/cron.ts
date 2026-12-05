import "server-only";

import { timingSafeEqual } from "node:crypto";

/**
 * Authentification des tâches planifiées (FA-187) : en-tête `Authorization: Bearer <CRON_SECRET>`
 * (format envoyé par Vercel Cron). Comparaison à temps constant ; refus si le secret manque.
 */
export function isAuthorizedCron(
  authorization: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || secret.length < 16 || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorization);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
