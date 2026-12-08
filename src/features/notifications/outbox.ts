import "server-only";

import { after } from "next/server";

import { getPublicSettings } from "@/features/site/settings";
import { publicEnv } from "@/lib/env";
import { emailConfig, internalRecipients, sendEmail } from "@/lib/email/resend";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { renderEmail } from "./templates";

/**
 * Expéditeur de la file d'attente des e-mails (FA-136 à FA-138). Les e-mails sont inscrits en
 * base par des triggers, dans la transaction de l'événement : rien n'est perdu si l'envoi
 * échoue. Tâche serveur identifiée utilisant la clé service_role (voir lib/supabase/admin.ts).
 */

type OutboxRow = {
  id: string;
  template: string;
  recipient: string | null;
  payload: unknown;
  attempts: number;
};

export type DispatchReport =
  { status: "disabled"; reason: string } | { status: "done"; sent: number; failed: number };

export async function processEmailOutbox(batchSize = 20): Promise<DispatchReport> {
  const config = emailConfig();
  if (!config) return { status: "disabled", reason: "RESEND_API_KEY ou EMAIL_FROM manquant" };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { status: "disabled", reason: "SUPABASE_SERVICE_ROLE_KEY manquante" };
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.rpc("claim_email_batch", { batch_size: batchSize });
  if (error) throw new Error(`File d'attente des e-mails inaccessible : ${error.message}`);
  const rows = (data ?? []) as OutboxRow[];
  if (rows.length === 0) return { status: "done", sent: 0, failed: 0 };

  const settings = await getPublicSettings();
  const ctx = {
    siteUrl: publicEnv().NEXT_PUBLIC_SITE_URL,
    companyName: settings.companyName,
    phoneE164: settings.phoneE164,
    phoneSecondaryE164: settings.phoneSecondaryE164,
  };
  const team = internalRecipients();

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const audience = row.recipient ? "customer" : "internal";
    const rendered = renderEmail(row.template, row.payload, audience, ctx);
    const to = row.recipient ? [row.recipient] : team;

    let result: { ok: true } | { ok: false; error: string };
    if (!rendered) result = { ok: false, error: `Modèle « ${row.template} » invalide` };
    else if (to.length === 0)
      result = { ok: false, error: "EMAIL_ADMIN_NOTIFICATIONS non configuré" };
    else result = await sendEmail(config, { to, ...rendered });

    await supabase.rpc("complete_email", {
      email_id: row.id,
      succeeded: result.ok,
      error_message: result.ok ? null : result.error,
    });
    if (result.ok) sent += 1;
    else failed += 1;
  }
  return { status: "done", sent, failed };
}

/**
 * Déclenche l'envoi juste après la réponse (sans la retarder). Au mieux : un envoi interrompu
 * reste dans la file et est repris par la tâche planifiée /api/cron/emails.
 */
export function dispatchEmailsAfterResponse(): void {
  after(async () => {
    try {
      const report = await processEmailOutbox();
      if (report.status === "done" && report.failed > 0) {
        console.error(`E-mails : ${report.failed} échec(s), nouvel essai programmé.`);
      }
    } catch (error) {
      console.error("Envoi des e-mails impossible :", (error as Error).message);
    }
  });
}
