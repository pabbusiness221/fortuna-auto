"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isStaffRole } from "@/features/auth/permissions";
import { homePathFor, safeRedirectPath } from "@/features/auth/redirect";
import { getCurrentUser, type ActionResult } from "@/features/auth/session";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  cancelReservationSchema,
  customerProfileSchema,
  requestCodeSchema,
  verifyCodeSchema,
  type CustomerProfileInput,
  type RequestCodeInput,
  type VerifyCodeInput,
} from "@/schemas/account";

/**
 * Espace client (EPIC 18). Connexion sans mot de passe (FA-195, FA-196) : un code à usage
 * unique est envoyé à l'adresse e-mail ; le saisir prouve qu'on la possède. Ce n'est
 * qu'ensuite que les dossiers soumis sans compte avec cette adresse sont rattachés (FA-198).
 */

const RATE_LIMITED = "Trop de demandes. Patientez quelques minutes avant de réessayer.";

/** Étape 1 : envoi du code (compte créé au premier passage). Réponse identique dans tous les cas. */
export async function requestCustomerCode(input: RequestCodeInput): Promise<ActionResult> {
  const parsed = requestCodeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Adresse e-mail invalide." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      shouldCreateUser: true,
      data: parsed.data.fullName ? { full_name: parsed.data.fullName } : undefined,
      emailRedirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?suivant=/compte`,
    },
  });
  if (error?.status === 429 || error?.code === "over_email_send_rate_limit") {
    return { ok: false, error: RATE_LIMITED };
  }
  if (error) {
    console.error("Envoi du code client :", error.code ?? error.message);
    return {
      ok: false,
      error: "Envoi du code impossible pour le moment. Réessayez ou continuez avec Google.",
    };
  }
  return { ok: true, message: "Un code vient de vous être envoyé par e-mail." };
}

/** Étape 2 : vérification du code, ouverture de la session, rattachement des dossiers. */
export async function verifyCustomerCode(input: VerifyCodeInput): Promise<ActionResult> {
  const parsed = verifyCodeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Code invalide." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: "email",
  });
  if (error) {
    return {
      ok: false,
      error:
        error.status === 429
          ? RATE_LIMITED
          : "Code incorrect ou expiré. Vérifiez-le ou demandez un nouveau code.",
    };
  }

  // L'adresse est désormais vérifiée : rattachement des dossiers soumis sans compte.
  await supabase.rpc("claim_customer_records");
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Ce compte est désactivé. Contactez FORTUNA AUTO." };
  }
  redirect(safeRedirectPath(parsed.data.next, homePathFor(isStaffRole(user.role))));
}

async function requireCustomer() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: "Session expirée : reconnectez-vous." };
  if (user.role !== "customer") {
    return { ok: false as const, error: "Espace réservé aux comptes clients." };
  }
  return { ok: true as const, user };
}

/** Profil du client (section 3.2) : crée ou met à jour sa fiche. */
export async function saveCustomerProfile(input: CustomerProfileInput): Promise<ActionResult> {
  const auth = await requireCustomer();
  if (!auth.ok) return auth;
  const parsed = customerProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Profil invalide." };
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_my_customer_profile", {
    first_name: parsed.data.firstName,
    last_name: parsed.data.lastName,
    phone: parsed.data.phone,
    address: parsed.data.address,
    city: parsed.data.city,
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "22023" ? `${error.message}.` : "Enregistrement impossible. Réessayez.",
    };
  }
  revalidatePath("/compte", "layout");
  return { ok: true, message: "Profil enregistré." };
}

/** Rattachement manuel (par exemple après une demande faite sur un autre appareil). */
export async function claimMyRecords(): Promise<ActionResult> {
  const auth = await requireCustomer();
  if (!auth.ok) return auth;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("claim_customer_records");
  if (error) return { ok: false, error: "Rattachement impossible. Réessayez." };
  revalidatePath("/compte", "layout");
  const count = typeof data === "number" ? data : 0;
  return {
    ok: true,
    message:
      count > 0
        ? `${count} dossier${count > 1 ? "s" : ""} rattaché${count > 1 ? "s" : ""} à votre compte.`
        : "Aucun nouveau dossier à rattacher pour votre adresse e-mail.",
  };
}

/** FA-085 : annulation par le client d'une demande non encore confirmée. */
export async function cancelMyReservation(input: {
  reservationId: string;
  reason: string;
}): Promise<ActionResult> {
  const auth = await requireCustomer();
  if (!auth.ok) return auth;
  const parsed = cancelReservationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Refusé." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_my_reservation", {
    target: parsed.data.reservationId,
    reason: parsed.data.reason,
  });
  if (error) {
    return {
      ok: false,
      error:
        error.code === "22023" || error.code === "23514"
          ? `${error.message}.`
          : "Annulation impossible. Réessayez.",
    };
  }
  dispatchEmailsAfterResponse();
  revalidatePath("/compte", "layout");
  revalidatePath("/admin/reservations");
  return { ok: true, message: "Réservation annulée." };
}
