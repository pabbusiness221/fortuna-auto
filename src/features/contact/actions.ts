"use server";

import { headers } from "next/headers";

import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { contactSchema, looksAutomated, type ContactInput } from "@/schemas/contact";

import { clientIp, clientKey, verifyCaptcha } from "./anti-spam";

export type ContactResult = { ok: true } | { ok: false; error: string };

const SENT: ContactResult = { ok: true };

/**
 * Envoi du formulaire de contact (FA-026, FA-188). Le visiteur n'est pas connecté : le message
 * est enregistré par la fonction SQL `submit_contact_message` (rôle anonyme, privilèges
 * limités), qui valide à nouveau les champs et applique la limitation de débit.
 */
export async function submitContact(input: ContactInput): Promise<ContactResult> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const data = parsed.data;
  // Robot probable : réponse identique à un succès, pour ne rien lui apprendre.
  if (looksAutomated(data)) return SENT;

  const ip = clientIp(await headers());
  const key = clientKey(ip, process.env.RATE_LIMIT_SECRET);
  if (!key) {
    console.error("RATE_LIMIT_SECRET manquant ou trop court : formulaire de contact désactivé.");
    return {
      ok: false,
      error: "Formulaire momentanément indisponible. Contactez-nous sur WhatsApp.",
    };
  }
  if (!(await verifyCaptcha(data.captchaToken, ip))) {
    return { ok: false, error: "Vérification anti-robot échouée : réessayez." };
  }

  const { error, status } = await createSupabasePublicClient().rpc("submit_contact_message", {
    sender_name: data.name,
    sender_phone: data.phone,
    sender_email: data.email,
    subject: data.subject,
    body: data.message,
    client_key: key,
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
