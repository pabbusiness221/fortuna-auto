"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { authorizeAction, type ActionResult } from "@/features/auth/session";
import { clientIp, clientKey, verifyCaptcha } from "@/features/contact/anti-spam";
import { dispatchEmailsAfterResponse } from "@/features/notifications/outbox";
import { dbMessage } from "@/lib/db-errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  answerProposalSchema,
  assignSchema,
  brokerageRequestSchema,
  brokerageStatusSchema,
  commissionSchema,
  convertReservationSchema,
  exchangeSchema,
  proposalSchema,
  staffBrokerageSchema,
  type BrokerageCriteria,
  type BrokerageRequestInput,
  type CommissionInput,
  type ExchangeInput,
  type ProposalInput,
  type StaffBrokerageInput,
} from "@/schemas/brokerage";
import { looksAutomated } from "@/schemas/contact";
import { SALE_CURRENCIES, decimalStringToMinor } from "@/utils/money";

import { percentToBp } from "./commission";

/**
 * Courtage (section 4.6). Toutes les écritures passent par les fonctions SQL (transitions,
 * historique, commission, transformation) ; ici : permissions, anti-spam, messages lisibles.
 */

const REFUSED = "Opération refusée.";
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? REFUSED;

/**
 * « 15.000.000 » ou « 15,000,000 » : séparateurs de milliers courants, acceptés pour une devise
 * sans décimales (F CFA). Sinon la saisie est laissée telle quelle.
 */
function groupedIntegerToPlain(value: string, decimals: number): string {
  const compact = value.replace(/\s/g, "");
  return decimals === 0 && /^\d{1,3}([.,]\d{3})+$/.test(compact)
    ? compact.replace(/[.,]/g, "")
    : value;
}

/** Critères → objet JSON attendu par `private.insert_brokerage` (montants en chaîne). */
function criteriaPayload(c: BrokerageCriteria): Record<string, string | null> | null {
  let budget: string | null = null;
  if (c.budget !== "") {
    const { decimals } = SALE_CURRENCIES[c.budgetCurrency];
    const minor = decimalStringToMinor(groupedIntegerToPlain(c.budget, decimals), decimals);
    if (minor === null || minor <= 0n) return null;
    budget = minor.toString();
  }
  return {
    kind: c.kind,
    brand: c.brand,
    model: c.model,
    year_min: c.yearMin?.toString() ?? null,
    year_max: c.yearMax?.toString() ?? null,
    budget_minor: budget,
    budget_currency: budget ? c.budgetCurrency : null,
    condition: c.condition,
    fuel: c.fuel,
    transmission: c.transmission,
    origin_country: c.originCountry,
    comments: c.comments,
  };
}

function revalidateBrokerage(id?: string) {
  revalidatePath("/admin/courtage");
  if (id) revalidatePath(`/admin/courtage/${id}`);
  revalidatePath("/compte", "layout");
}

/** `field` : champ du formulaire à corriger, pour l'afficher à côté de celui-ci. */
export type SubmitBrokerageResult =
  { ok: true; reference: string } | { ok: false; error: string; field?: string };

/** Champ concerné par la première erreur de validation (les critères sont aplatis). */
function issueField(e: z.ZodError): string | undefined {
  const path = e.issues[0]?.path ?? [];
  const name = path[0] === "criteria" ? path[1] : path[0];
  return typeof name === "string" ? name : undefined;
}

/** FA-089, FA-090 : demande de courtage depuis le site, avec ou sans compte. */
export async function submitBrokerageRequest(
  input: BrokerageRequestInput,
): Promise<SubmitBrokerageResult> {
  const parsed = brokerageRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error), field: issueField(parsed.error) };
  }
  const data = parsed.data;
  if (looksAutomated(data)) {
    return { ok: false, error: "Envoi impossible : patientez quelques secondes puis réessayez." };
  }
  const criteria = criteriaPayload(data.criteria);
  if (!criteria) return { ok: false, error: "Budget invalide, ex. 15 000 000.", field: "budget" };

  const ip = clientIp(await headers());
  const key = clientKey(ip, process.env.RATE_LIMIT_SECRET);
  if (!key) {
    console.error("RATE_LIMIT_SECRET manquant ou trop court : courtage en ligne désactivé.");
    return {
      ok: false,
      error: "Demande en ligne momentanément indisponible. Contactez-nous sur WhatsApp.",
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
  } = await supabase.rpc("submit_brokerage_request", {
    first_name: data.firstName,
    last_name: data.lastName,
    phone: data.phone,
    email: data.email,
    criteria,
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
  revalidateBrokerage();
  return { ok: true, reference };
}

/** Demande saisie par l'équipe pour un client enregistré. */
export async function createStaffBrokerage(
  input: StaffBrokerageInput,
): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = staffBrokerageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const criteria = criteriaPayload(parsed.data.criteria);
  if (!criteria) return { ok: false, error: "Budget invalide." };

  const supabase = await createSupabaseServerClient();
  const { data: customer } = await supabase
    .from("customers")
    .select("id, merged_into_id")
    .eq("reference", parsed.data.customerReference)
    .maybeSingle<{ id: string; merged_into_id: string | null }>();
  if (!customer) return { ok: false, error: "Aucune fiche client avec cette référence." };

  const { data: id, error } = await supabase.rpc("create_brokerage_request", {
    target_customer: customer.merged_into_id ?? customer.id,
    criteria,
  });
  if (error || typeof id !== "string") return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateBrokerage();
  return { ok: true, data: { id }, message: "Demande enregistrée." };
}

/** FA-094 : changement de statut (motif obligatoire pour refuser ou annuler). */
export async function changeBrokerageStatus(input: {
  requestId: string;
  status: string;
  comment: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = brokerageStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_brokerage_status", {
    target: parsed.data.requestId,
    new_status: parsed.data.status,
    status_comment: parsed.data.comment,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateBrokerage(parsed.data.requestId);
  return { ok: true, message: "Statut mis à jour." };
}

/** FA-091 : affectation d'un commercial. */
export async function assignBrokerage(input: {
  requestId: string;
  assigneeId: string;
}): Promise<ActionResult> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("assign_brokerage", {
    target: parsed.data.requestId,
    assignee: parsed.data.assigneeId,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidateBrokerage(parsed.data.requestId);
  return {
    ok: true,
    message: parsed.data.assigneeId ? "Demande affectée." : "Affectation retirée.",
  };
}

/** FA-093 : commission fixe ou en pourcentage, dans la devise de l'opération. */
export async function setBrokerageCommission(input: CommissionInput): Promise<ActionResult> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = commissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;

  let fixed: string | null = null;
  let percent: number | null = null;
  if (v.type === "fixed") {
    const minor = decimalStringToMinor(v.amount, SALE_CURRENCIES[v.currency].decimals);
    if (minor === null || minor <= 0n) return { ok: false, error: "Montant invalide." };
    fixed = minor.toString();
  } else if (v.type === "percent") {
    percent = percentToBp(v.percent);
    if (percent === null) {
      return { ok: false, error: "Pourcentage invalide (0,01 à 100, deux décimales au plus)." };
    }
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_brokerage_commission", {
    target: v.requestId,
    commission_kind: v.type === "" ? null : v.type,
    fixed_amount_minor: fixed,
    percent_points: percent,
    currency: v.type === "" ? null : v.currency,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidateBrokerage(v.requestId);
  return { ok: true, message: v.type === "" ? "Commission retirée." : "Commission enregistrée." };
}

/** FA-092 : proposition de véhicule (prix facultatif, fiche véhicule facultative). */
export async function addBrokerageProposal(input: ProposalInput): Promise<ActionResult> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = proposalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const v = parsed.data;

  let price: string | null = null;
  if (v.price !== "") {
    const minor = decimalStringToMinor(v.price, SALE_CURRENCIES[v.currency].decimals);
    if (minor === null || minor <= 0n) return { ok: false, error: "Prix invalide." };
    price = minor.toString();
  }
  const supabase = await createSupabaseServerClient();
  let vehicleId: string | null = null;
  if (v.vehicleReference) {
    const { data } = await supabase
      .from("vehicles")
      .select("id")
      .eq("reference", v.vehicleReference)
      .maybeSingle<{ id: string }>();
    if (!data) return { ok: false, error: "Aucun véhicule avec cette référence." };
    vehicleId = data.id;
  }

  const { error } = await supabase.rpc("add_brokerage_proposal", {
    target: v.requestId,
    description: v.description,
    price_minor: price,
    currency: price ? v.currency : null,
    proposed_vehicle: vehicleId,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateBrokerage(v.requestId);
  return { ok: true, message: "Proposition ajoutée." };
}

/** Réponse du client à une proposition, enregistrée par l'équipe. */
export async function answerBrokerageProposal(input: {
  requestId: string;
  proposalId: string;
  accepted: boolean;
}): Promise<ActionResult> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = answerProposalSchema.safeParse(input);
  if (!parsed.success || !z.uuid().safeParse(input.requestId).success) {
    return { ok: false, error: REFUSED };
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("answer_brokerage_proposal", {
    proposal: parsed.data.proposalId,
    accepted: parsed.data.accepted,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateBrokerage(input.requestId);
  return {
    ok: true,
    message: parsed.data.accepted
      ? "Proposition acceptée : demande acceptée."
      : "Proposition écartée.",
  };
}

/** FA-094 : échange avec le client (WhatsApp, téléphone...) ou note interne. */
export async function logBrokerageExchange(input: ExchangeInput): Promise<ActionResult> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = exchangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { data: request } = await supabase
    .from("brokerage_requests")
    .select("customer_id")
    .eq("id", parsed.data.requestId)
    .maybeSingle<{ customer_id: string }>();
  if (!request) return { ok: false, error: "Demande introuvable." };
  const { error } = await supabase.from("messages").insert({
    brokerage_request_id: parsed.data.requestId,
    customer_id: request.customer_id,
    channel: parsed.data.channel,
    direction: parsed.data.direction,
    body: parsed.data.body,
  });
  if (error) return { ok: false, error: dbMessage(error) };
  revalidateBrokerage(parsed.data.requestId);
  return { ok: true, message: "Échange enregistré." };
}

/** FA-095 : demande acceptée → dossier d'importation (véhicule à acheter à l'étranger). */
export async function convertBrokerageToImport(input: {
  requestId: string;
}): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const id = z.uuid().safeParse(input.requestId);
  if (!id.success) return { ok: false, error: REFUSED };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("convert_brokerage_to_import", { target: id.data });
  if (error || typeof data !== "string") return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateBrokerage(id.data);
  revalidatePath("/admin/importations");
  return { ok: true, data: { id: data }, message: "Dossier d'importation ouvert." };
}

/** FA-095 : demande acceptée → réservation d'un véhicule disponible localement. */
export async function convertBrokerageToReservation(input: {
  requestId: string;
  vehicleReference: string;
}): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeAction("brokerage", "full");
  if (!auth.ok) return auth;
  const parsed = convertReservationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createSupabaseServerClient();
  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("id")
    .eq("reference", parsed.data.vehicleReference)
    .maybeSingle<{ id: string }>();
  if (!vehicle) return { ok: false, error: "Aucun véhicule avec cette référence." };
  const { data, error } = await supabase.rpc("convert_brokerage_to_reservation", {
    target: parsed.data.requestId,
    target_vehicle: vehicle.id,
  });
  if (error || typeof data !== "string") return { ok: false, error: dbMessage(error) };
  dispatchEmailsAfterResponse();
  revalidateBrokerage(parsed.data.requestId);
  revalidatePath("/admin/reservations");
  return { ok: true, data: { id: data }, message: "Réservation créée." };
}
