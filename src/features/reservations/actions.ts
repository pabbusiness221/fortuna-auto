"use server";

import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { clientIp, clientKey, verifyCaptcha } from "@/features/contact/anti-spam";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  depositTierSchema,
  reservationRequestSchema,
  reservationSettingsSchema,
  staffReservationSchema,
  statusChangeSchema,
  type DepositTierInput,
  type ReservationRequestInput,
  type ReservationSettingsInput,
  type StaffReservationInput,
} from "@/schemas/reservation";
import { decimalStringToMinor, SALE_CURRENCIES } from "@/utils/money";

import { looksAutomatedReservation } from "./rules";

/**
 * Réservations (section 4.5). Toutes les écritures passent par les fonctions SQL
 * transactionnelles (FA-186) : disponibilité, acompte, verrou et historique sont garantis par
 * la base ; ici, permissions, anti-spam et messages lisibles.
 */

const REFUSED = "Opération refusée.";

/** Messages métier rédigés en base (codes 22023 : saisie, 23514 : règle métier). */
function dbMessage(error: { code?: string; message?: string } | null): string {
  if (!error) return REFUSED;
  if (error.code === "22023" || error.code === "23514") return `${error.message}.`;
  if (error.code === "23505") return "Ce véhicule a déjà une réservation confirmée.";
  if (error.code === "42501") return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  return REFUSED;
}

export type SubmitReservationResult =
  { ok: true; reference: string } | { ok: false; error: string };

/** FA-078 : demande de réservation depuis le site, avec ou sans compte client. */
export async function submitReservation(
  input: ReservationRequestInput,
): Promise<SubmitReservationResult> {
  const parsed = reservationRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const data = parsed.data;
  // Robot probable : refus neutre, sans enregistrer de demande.
  if (looksAutomatedReservation(data)) {
    return { ok: false, error: "Envoi impossible : patientez quelques secondes puis réessayez." };
  }

  const ip = clientIp(await headers());
  const key = clientKey(ip, process.env.RATE_LIMIT_SECRET);
  if (!key) {
    console.error("RATE_LIMIT_SECRET manquant ou trop court : réservation en ligne désactivée.");
    return {
      ok: false,
      error: "Réservation en ligne momentanément indisponible. Contactez-nous sur WhatsApp.",
    };
  }
  if (!(await verifyCaptcha(data.captchaToken, ip))) {
    return { ok: false, error: "Vérification anti-robot échouée : réessayez." };
  }

  // Client de session : un client connecté voit la demande rattachée à sa fiche.
  const supabase = await createSupabaseServerClient();
  const {
    data: reference,
    error,
    status,
  } = await supabase.rpc("submit_reservation", {
    target_vehicle: data.vehicleId,
    first_name: data.firstName,
    last_name: data.lastName,
    phone: data.phone,
    email: data.email,
    note: data.comment,
    terms_accepted: data.termsAccepted,
    client_key: key,
  });
  if (error || typeof reference !== "string") {
    if (status === 429 || error?.code === "PT429") {
      return {
        ok: false,
        error: "Trop de demandes : réessayez plus tard ou écrivez-nous sur WhatsApp.",
      };
    }
    return { ok: false, error: dbMessage(error) };
  }

  dispatchEmailsAfterResponse();
  revalidatePath("/admin/reservations");
  revalidatePath("/compte");
  return { ok: true, reference };
}

function revalidateReservation(id?: string) {
  revalidatePath("/admin/reservations");
  if (id) revalidatePath(`/admin/reservations/${id}`);
  revalidatePath("/compte", "layout");
}

/** FA-083 à FA-085 : changement de statut par l'équipe (motif obligatoire pour refuser). */
export async function changeReservationStatus(input: {
  reservationId: string;
  status: string;
  comment: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("reservations", "full");
  if (!auth.ok) return auth;
  const parsed = statusChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_reservation_status", {
    target: parsed.data.reservationId,
    new_status: parsed.data.status,
    status_comment: parsed.data.comment,
  });
  if (error) return { ok: false, error: dbMessage(error) };

  // Confirmation et annulation modifient le statut commercial affiché au catalogue.
  if (["confirmed", "cancelled", "completed"].includes(parsed.data.status)) {
    updateTag(CACHE_TAGS.catalogue);
  }
  dispatchEmailsAfterResponse();
  revalidateReservation(parsed.data.reservationId);
  return { ok: true, message: "Statut mis à jour." };
}

/** Réservation saisie par l'équipe pour un client déjà enregistré (vente au point de vente). */
export async function createStaffReservation(
  input: StaffReservationInput,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("reservations", "full");
  if (!auth.ok) return auth;
  const parsed = staffReservationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };

  const supabase = await createSupabaseServerClient();
  const [{ data: customer }, { data: vehicle }] = await Promise.all([
    supabase
      .from("customers")
      .select("id, merged_into_id")
      .eq("reference", parsed.data.customerReference)
      .maybeSingle<{ id: string; merged_into_id: string | null }>(),
    supabase
      .from("vehicles")
      .select("id")
      .eq("reference", parsed.data.vehicleReference)
      .maybeSingle<{ id: string }>(),
  ]);
  if (!customer) return { ok: false, error: "Aucune fiche client avec cette référence." };
  if (!vehicle) return { ok: false, error: "Aucun véhicule avec cette référence." };

  const { data: id, error } = await supabase.rpc("create_reservation", {
    target_customer: customer.merged_into_id ?? customer.id,
    target_vehicle: vehicle.id,
    note: parsed.data.comment,
  });
  if (error || typeof id !== "string") return { ok: false, error: dbMessage(error) };

  dispatchEmailsAfterResponse();
  revalidateReservation();
  return { ok: true, data: { id }, message: "Réservation créée." };
}

const SETTINGS_PATH = "/admin/reservations/parametres";

function amountOrNull(value: string, currency: "XOF" | "EUR"): bigint | null | "invalid" {
  if (value === "") return null;
  const minor = decimalStringToMinor(value, SALE_CURRENCIES[currency].decimals);
  return minor !== null && minor > 0n ? minor : "invalid";
}

/** FA-079, FA-080 : montants par défaut, durées et conditions (Super administrateur). */
export async function saveReservationSettings(
  input: ReservationSettingsInput,
): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const parsed = reservationSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };
  const v = parsed.data;
  const xof = amountOrNull(v.depositXof, "XOF");
  const eur = amountOrNull(v.depositEur, "EUR");
  if (xof === "invalid") return { ok: false, error: "Acompte par défaut en FCFA invalide." };
  if (eur === "invalid") return { ok: false, error: "Acompte par défaut en euros invalide." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("business_settings")
    .update({
      deposit_default_xof_minor: xof?.toString() ?? null,
      deposit_default_eur_minor: eur?.toString() ?? null,
      reservation_validity_hours: v.validityHours,
      payment_delay_hours: v.paymentDelayHours,
      cancellation_terms: v.cancellationTerms,
      refund_terms: v.refundTerms,
    })
    .eq("id", true)
    .select("id")
    .returns<{ id: boolean }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };

  updateTag(CACHE_TAGS.settings);
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Paramètres enregistrés." };
}

/** Palier d'acompte selon le prix du véhicule (section 4.5, v2.1). */
export async function addDepositTier(input: DepositTierInput): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const parsed = depositTierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? REFUSED };
  const { currency } = parsed.data;
  const decimals = SALE_CURRENCIES[currency].decimals;
  const minPrice = decimalStringToMinor(parsed.data.minPrice, decimals);
  const deposit = decimalStringToMinor(parsed.data.deposit, decimals);
  if (minPrice === null) return { ok: false, error: "Prix minimum invalide." };
  if (deposit === null || deposit <= 0n) return { ok: false, error: "Acompte invalide." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("deposit_tiers").insert({
    currency_code: currency,
    min_price_minor: minPrice.toString(),
    deposit_minor: deposit.toString(),
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "23505" ? "Un palier existe déjà pour ce seuil." : dbMessage(error),
    };
  }
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Palier ajouté." };
}

export async function deleteDepositTier(input: { tierId: string }): Promise<ActionResult> {
  const auth = await authorizeAction("administration", "full");
  if (!auth.ok) return auth;
  const id = z.uuid().safeParse(input.tierId);
  if (!id.success) return { ok: false, error: REFUSED };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("deposit_tiers")
    .delete()
    .eq("id", id.data)
    .select("id")
    .returns<{ id: string }[]>();
  if (error || !data?.length) return { ok: false, error: dbMessage(error) };
  revalidatePath(SETTINGS_PATH);
  return { ok: true, message: "Palier supprimé." };
}
