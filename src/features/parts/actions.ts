"use server";

import { headers } from "next/headers";

import { clientIp, clientKey, verifyCaptcha } from "@/features/contact/anti-spam";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { looksAutomated } from "@/schemas/contact";
import { partsRequestSchema, type PartsRequestInput } from "@/schemas/parts";

export type PartsRequestResult = { ok: true } | { ok: false; error: string };

const SENT: PartsRequestResult = { ok: true };

/**
 * Envoi d'une demande de pièce détachée (FA-254). Même circuit que le formulaire de contact :
 * la fonction SQL `submit_parts_request` (rôle anonyme) valide à nouveau les champs, applique
 * la limitation de débit et range la demande dans « Demandes du site ».
 */
export async function submitPartsRequest(input: PartsRequestInput): Promise<PartsRequestResult> {
  const parsed = partsRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const data = parsed.data;
  // Robot probable : réponse identique à un succès, pour ne rien lui apprendre.
  if (looksAutomated(data)) return SENT;

  const ip = clientIp(await headers());
  const key = clientKey(ip, process.env.RATE_LIMIT_SECRET);
  if (!key) {
    console.error("RATE_LIMIT_SECRET manquant ou trop court : formulaire de pièces désactivé.");
    return {
      ok: false,
      error: "Formulaire momentanément indisponible. Contactez-nous sur WhatsApp.",
    };
  }
  if (!(await verifyCaptcha(data.captchaToken, ip))) {
    return { ok: false, error: "Vérification anti-robot échouée : réessayez." };
  }

  const { error, status } = await createSupabasePublicClient().rpc("submit_parts_request", {
    sender_name: data.name,
    sender_phone: data.phone,
    sender_email: data.email,
    vehicle: data.vehicle,
    part: data.part,
    details: data.details,
    client_key: key,
    target_part: data.partId,
  });
  if (!error) {
    // Notification de l'équipe : inscrite en base par trigger, envoyée après la réponse.
    dispatchEmailsAfterResponse();
    return SENT;
  }
  if (status === 429 || error.code === "PT429") {
    return {
      ok: false,
      error: "Trop de demandes : réessayez plus tard ou écrivez-nous sur WhatsApp.",
    };
  }
  // 22023 : contrôle de saisie en base, message déjà rédigé pour le visiteur.
  if (error.code === "22023") return { ok: false, error: `${error.message}.` };
  return {
    ok: false,
    error: "Envoi impossible pour le moment. Réessayez ou écrivez-nous sur WhatsApp.",
  };
}
