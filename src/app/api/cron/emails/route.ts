import { NextResponse } from "next/server";

import { processEmailOutbox } from "@/features/notifications/outbox";
import { isAuthorizedCron } from "@/lib/cron";

/**
 * Tâche planifiée : envoie les e-mails en attente et réessaie les échecs (FA-136).
 * Protégée par CRON_SECRET ; jamais mise en cache.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  try {
    const report = await processEmailOutbox(50);
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Tâche e-mails :", (error as Error).message);
    return NextResponse.json({ error: "Échec de l'envoi" }, { status: 500 });
  }
}
