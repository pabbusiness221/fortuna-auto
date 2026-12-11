"use server";

import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { CACHE_TAGS } from "@/features/catalogue/cache-tags";
import { clientIp, clientKey, verifyCaptcha } from "@/features/contact/anti-spam";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { looksAutomatedReservation } from "@/features/reservations/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  confirmPartReservationSchema,
  partReservationRequestSchema,
  partReservationStatusSchema,
  type ConfirmPartReservationInput,
  type PartReservationRequestInput,
  type PartReservationStatusInput,
} from "@/schemas/part-reservation";
import { decimalStringToMinor, SALE_CURRENCIES } from "@/utils/money";

import { deadlineFromDay } from "./reservation-labels";

/**
 * Réservations de pièces (FA-256). Toutes les écritures passent par les fonctions SQL :
 * disponibilité, stock (déduit à la confirmation, rendu à l'annulation) et verrous sont
 * garantis par la base ; ici, permissions, anti-spam et messages lisibles.
 */

const REFUSED = "Opération refusée.";

function dbMessage(error: { code?: string; message?: string } | null): string {
  if (!error) return REFUSED;
  if (error.code === "22023" || error.code === "23514") return `${error.message}.`;
  if (error.code === "42501") return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  return REFUSED;
}

export type SubmitPartReservationResult =
  { ok: true; reference: string } | { ok: false; error: string };

/** Réservation d'une pièce depuis sa fiche, avec ou sans compte client. */
export async function submitPartReservation(
  input: PartReservationRequestInput,
): Promise<SubmitPartReservationResult> {
  const parsed = partReservationRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const data = parsed.data;
  if (looksAutomatedReservation(data)) {
    return { ok: false, error: "Envoi impossible : patientez quelques secondes puis réessayez." };
  }

  const ip = clientIp(await headers());
  const key = clientKey(ip, process.env.RATE_LIMIT_SECRET);
  if (!key) {
    console.error("RATE_LIMIT_SECRET manquant ou trop court : réservation de pièces désactivée.");
    return {
      ok: false,
      error: "Réservation en ligne momentanément indisponible. Contactez-nous sur WhatsApp.",
    };
  }
  if (!(await verifyCaptcha(data.captchaToken, ip))) {
    return { ok: false, error: "Vérification anti-robot échouée : réessayez." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: reference,
    error,
    status,
  } = await supabase.rpc("submit_part_reservation", {
    target_part: data.partId,
    quantity: data.quantity,
    fulfilment: data.fulfilment,
    delivery_address: data.deliveryAddress,
    delivery_city: data.deliveryCity,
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
  revalidatePath("/admin/reservations-pieces");
  return { ok: true, reference };
}

function revalidatePartReservation(id: string) {
  // Le stock change : la disponibilité affichée au catalogue aussi.
  updateTag(CACHE_TAGS.parts);
  revalidatePath("/admin/reservations-pieces");
  revalidatePath(`/admin/reservations-pieces/${id}`);
  revalidatePath("/admin/pieces", "layout");
}

/** Confirmation : prix unitaire, frais de livraison et date limite ; le stock est déduit. */
export async function confirmPartReservation(
  input: ConfirmPartReservationInput & { currency: string },
): Promise<ActionResult> {
  const auth = await authorizeAction("reservations", "full");
  if (!auth.ok) return auth;
  const parsed = confirmPartReservationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const currency = SALE_CURRENCIES[input.currency as keyof typeof SALE_CURRENCIES];
  if (!currency) return { ok: false, error: "Devise invalide." };

  const unitPrice = decimalStringToMinor(parsed.data.unitPrice, currency.decimals);
  if (unitPrice === null || unitPrice <= 0n) {
    return { ok: false, error: "Prix unitaire invalide." };
  }
  let deliveryFee: bigint | null = null;
  if (parsed.data.deliveryFee !== "") {
    deliveryFee = decimalStringToMinor(parsed.data.deliveryFee, currency.decimals);
    if (deliveryFee === null) return { ok: false, error: "Frais de livraison invalides." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("confirm_part_reservation", {
    target: parsed.data.reservationId,
    unit_price_minor: Number(unitPrice),
    delivery_fee_minor: deliveryFee === null ? null : Number(deliveryFee),
    deadline: deadlineFromDay(parsed.data.deadlineDay) as string,
  });
  if (error) return { ok: false, error: dbMessage(error) };

  dispatchEmailsAfterResponse();
  revalidatePartReservation(parsed.data.reservationId);
  return { ok: true, message: "Réservation confirmée : le stock a été déduit." };
}

/** Remise effectuée, ou annulation (motif obligatoire ; stock rendu si déjà déduit). */
export async function changePartReservationStatus(
  input: PartReservationStatusInput,
): Promise<ActionResult> {
  const auth = await authorizeAction("reservations", "full");
  if (!auth.ok) return auth;
  const parsed = partReservationStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_part_reservation_status", {
    target: parsed.data.reservationId,
    new_status: parsed.data.status,
    reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: dbMessage(error) };

  dispatchEmailsAfterResponse();
  revalidatePartReservation(parsed.data.reservationId);
  return {
    ok: true,
    message:
      parsed.data.status === "fulfilled"
        ? "Remise enregistrée."
        : "Réservation annulée : le stock éventuellement retenu a été rendu.",
  };
}
