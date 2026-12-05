import "server-only";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { publicEnv } from "@/lib/env";

/**
 * Client Supabase « service_role » : contourne la RLS. SECRET, serveur uniquement
 * (`server-only` fait échouer la compilation s'il est importé côté navigateur).
 *
 * Tâches identifiées autorisées à l'utiliser (règle 3 du prompt) :
 * - FA-053 : administration des comptes du personnel par le super administrateur
 *   (invitation, liste des adresses e-mail, blocage de connexion d'un compte désactivé) ;
 * - FA-053 : amorçage du premier super administrateur (scripts/create-admin.mjs, hors Next.js) ;
 * - FA-136 : expéditeur de la file d'attente des e-mails (features/notifications/outbox.ts),
 *   limité aux fonctions `claim_email_batch` et `complete_email`, ouvertes au seul service_role ;
 * - FA-187 : expiration planifiée des réservations (app/api/cron/reservations), limitée à la
 *   fonction `expire_reservations`, ouverte au seul service_role, derrière CRON_SECRET.
 * Toute nouvelle utilisation doit être ajoutée à cette liste et justifiée.
 * Hors tâches planifiées (protégées par CRON_SECRET), l'appelant DOIT avoir vérifié la
 * permission `administration`.
 */
const serviceKeySchema = z.string().min(1);

export function createSupabaseAdminClient() {
  const parsed = serviceKeySchema.safeParse(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!parsed.success) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante : voir .env.example.");
  }
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, parsed.data, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
