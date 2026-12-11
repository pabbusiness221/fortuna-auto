import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { processEmailOutbox } from "@/features/notifications/outbox";
import { isAuthorizedCron } from "@/lib/cron";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Tâche planifiée (FA-187, FA-256) : passe « Expirée » les réservations échues (véhicules
 * libérés, stock des pièces rendu), puis envoie les notifications. pg_cron fait la même expiration chaque heure dans la base ;
 * cette route en est le relais (Vercel Cron) et rafraîchit le catalogue public.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY manquante" }, { status: 503 });
  }
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.rpc("expire_reservations");
    if (error) throw new Error(error.message);
    const parts = await admin.rpc("expire_part_reservations");
    if (parts.error) throw new Error(parts.error.message);
    revalidateTag(CACHE_TAGS.catalogue, "max");
    if (parts.data) revalidateTag(CACHE_TAGS.parts, "max");
    const emails = await processEmailOutbox(50);
    return NextResponse.json(
      { expired: data ?? 0, expiredParts: parts.data ?? 0, emails },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Tâche réservations :", (error as Error).message);
    return NextResponse.json({ error: "Échec de l'expiration" }, { status: 500 });
  }
}
