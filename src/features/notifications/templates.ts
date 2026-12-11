import { z } from "zod";

import { importStatusLabels, isImportStatus } from "@/features/imports/labels";
import { isPaymentMethod, paymentMethodLabels } from "@/features/payments/labels";
import { formatMoney } from "@/utils/money";
import { formatSenegalDisplay } from "@/utils/phone";

/**
 * Modèles d'e-mails (FA-137) : logique pure, testée unitairement. Chaque modèle reçoit le
 * contenu inscrit dans la file d'attente par la base (trigger) et produit un objet, une
 * version HTML (charte : noir, or) et une version texte.
 *
 * `audience` : `internal` (équipe, destinataires configurés) ou `customer` (client).
 */

export interface EmailContext {
  siteUrl: string;
  companyName: string;
  phoneE164: string;
  /** FA-249 : second numéro de l'entreprise, facultatif. */
  phoneSecondaryE164?: string | null;
}

/** Numéros de l'entreprise, principal en premier, au format d'affichage. */
function companyPhones(ctx: EmailContext): string[] {
  return [ctx.phoneE164, ctx.phoneSecondaryE164]
    .filter((phone): phone is string => Boolean(phone))
    .map(formatSenegalDisplay);
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  /** Adresse de réponse : celle du visiteur pour un message de contact. */
  replyTo?: string;
}

export type Audience = "internal" | "customer";

const money = z.object({
  amount_minor: z.string().regex(/^\d+$/),
  currency: z.string().length(3),
  decimals: z.number().int().min(0).max(4),
});
const fmt = (m: z.infer<typeof money>) =>
  formatMoney(BigInt(m.amount_minor), { code: m.currency, decimals: m.decimals });

const contactPayload = z.object({
  message_id: z.string(),
  /** Type du message (FA-254) : absent des notifications plus anciennes. */
  kind: z.enum(["contact", "parts"]).optional(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  subject: z.string().nullable(),
  body: z.string(),
});

const paymentPayload = money.extend({
  payment_id: z.string(),
  reference: z.string(),
  method: z.string(),
  operation: z.string().nullable(),
  customer_name: z.string().nullable(),
});

const refundPayload = paymentPayload.extend({
  refund_reference: z.string(),
  reason: z.string(),
  refund: money,
});

const reservationPayload = money.extend({
  reservation_id: z.string(),
  reference: z.string(),
  customer_name: z.string(),
  customer_phone: z.string().nullable(),
  vehicle: z.string(),
  vehicle_reference: z.string(),
  expires_at: z.string().nullable(),
});

/** Réservation de pièce détachée (FA-256) : montants en texte, absents tant qu'inconnus. */
const partReservationPayload = z.object({
  reservation_id: z.string(),
  reference: z.string(),
  customer_name: z.string(),
  customer_phone: z.string().nullable(),
  part: z.string(),
  part_reference: z.string(),
  quantity: z.number().int().positive(),
  fulfilment: z.enum(["pickup", "delivery"]),
  delivery_address: z.string().nullable(),
  currency: z.string().length(3),
  decimals: z.number().int().min(0).max(4),
  unit_price_minor: z.string().regex(/^\d+$/).nullable(),
  delivery_fee_minor: z.string().regex(/^\d+$/).nullable(),
  expires_at: z.string().nullable(),
  reason: z.string().nullable(),
});

const brokeragePayload = z.object({
  request_id: z.string(),
  reference: z.string(),
  status: z.string(),
  customer_name: z.string(),
  customer_phone: z.string().nullable(),
  search: z.string().nullable(),
  // FA-246 : absent des e-mails mis en file avant l'ajout du type (traités comme une recherche).
  kind: z.enum(["search", "import"]).nullish(),
});

const importPayload = z.object({
  import_id: z.string(),
  reference: z.string(),
  status: z.string(),
  customer_name: z.string(),
  search: z.string().nullable(),
  comment: z.string().nullable(),
});

export const EMAIL_TEMPLATES = [
  "contact_received",
  "payment_recorded",
  "payment_confirmed",
  "refund_recorded",
  "reservation_received",
  "reservation_awaiting_payment",
  "reservation_confirmed",
  "reservation_refused",
  "reservation_cancelled",
  "reservation_expired",
  "part_reservation_received",
  "part_reservation_confirmed",
  "part_reservation_cancelled",
  "part_reservation_expired",
  "brokerage_received",
  "brokerage_proposal_sent",
  "brokerage_accepted",
  "brokerage_refused",
  "import_status",
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

interface Content {
  subject: string;
  heading: string;
  intro: string;
  rows?: [string, string][];
  quote?: string;
  cta?: { label: string; href: string };
  outro?: string;
  replyTo?: string;
}

const dateFormatter = new Intl.DateTimeFormat("fr-SN", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Africa/Dakar",
});
const dayFormatter = new Intl.DateTimeFormat("fr-SN", {
  dateStyle: "long",
  timeZone: "Africa/Dakar",
});
const methodLabel = (m: string) => (isPaymentMethod(m) ? paymentMethodLabels[m] : m);

/** Contenu d'un modèle ; `null` si le modèle est inconnu ou son contenu invalide. */
function content(
  template: string,
  payload: unknown,
  audience: Audience,
  ctx: EmailContext,
): Content | null {
  const admin = (path: string) => new URL(path, ctx.siteUrl).toString();
  const [mainPhone, otherPhone] = companyPhones(ctx);
  const signOff = otherPhone
    ? `Pour toute question, contactez-nous au ${mainPhone} ou au ${otherPhone}, ou sur WhatsApp.`
    : `Pour toute question, contactez-nous au ${mainPhone} ou sur WhatsApp.`;

  switch (template) {
    case "contact_received": {
      const p = contactPayload.safeParse(payload);
      if (!p.success || audience !== "internal") return null;
      const v = p.data;
      const isParts = v.kind === "parts";
      return {
        subject: isParts
          ? `Demande de pièce détachée : ${v.subject?.replace(/^Pièce : /, "") ?? v.name ?? "formulaire"}`
          : `Nouveau message : ${v.subject ?? v.name ?? "formulaire de contact"}`,
        heading: isParts ? "Nouvelle demande de pièce détachée" : "Nouveau message du site",
        intro: isParts
          ? "Un visiteur recherche une pièce détachée via le formulaire du site."
          : "Un visiteur a écrit via le formulaire de contact.",
        rows: [
          ["Nom", v.name ?? "—"],
          ["Téléphone", v.phone ?? "—"],
          ["E-mail", v.email ?? "—"],
          ["Objet", v.subject ?? "—"],
        ],
        quote: v.body,
        cta: { label: "Traiter la demande", href: admin("/admin/demandes") },
        replyTo: v.email ?? undefined,
      };
    }

    case "payment_recorded": {
      const p = paymentPayload.safeParse(payload);
      if (!p.success || audience !== "internal") return null;
      const v = p.data;
      return {
        subject: `Paiement à confirmer : ${v.reference} – ${fmt(v)}`,
        heading: "Paiement enregistré, en attente de confirmation",
        intro:
          "Un paiement vient d'être enregistré. Vérifiez la preuve avant de le confirmer (Comptable ou Super administrateur).",
        rows: paymentRows(v),
        cta: { label: "Vérifier le paiement", href: admin(`/admin/paiements/${v.payment_id}`) },
      };
    }

    case "payment_confirmed": {
      const p = paymentPayload.safeParse(payload);
      if (!p.success || audience !== "customer") return null;
      const v = p.data;
      return {
        subject: `Paiement ${v.reference} confirmé`,
        heading: "Votre paiement est confirmé",
        intro: `Bonjour ${v.customer_name ?? ""}, nous confirmons la bonne réception de votre paiement.`,
        rows: paymentRows(v),
        outro: signOff,
      };
    }

    case "refund_recorded": {
      const p = refundPayload.safeParse(payload);
      if (!p.success) return null;
      const v = p.data;
      const rows: [string, string][] = [
        ["Remboursement", v.refund_reference],
        ["Montant remboursé", fmt(v.refund)],
        ["Paiement d'origine", `${v.reference} (${fmt(v)})`],
        ["Motif", v.reason],
      ];
      return audience === "internal"
        ? {
            subject: `Remboursement ${v.refund_reference} – ${fmt(v.refund)}`,
            heading: "Remboursement enregistré",
            intro: `Remboursement validé pour ${v.customer_name ?? "le client"}.`,
            rows,
            cta: { label: "Voir le paiement", href: admin(`/admin/paiements/${v.payment_id}`) },
          }
        : {
            subject: `Remboursement ${v.refund_reference}`,
            heading: "Votre remboursement est enregistré",
            intro: `Bonjour ${v.customer_name ?? ""}, nous avons procédé au remboursement suivant.`,
            rows,
            outro: signOff,
          };
    }

    case "import_status": {
      const p = importPayload.safeParse(payload);
      if (!p.success || audience !== "customer" || !isImportStatus(p.data.status)) return null;
      const v = p.data;
      const step = importStatusLabels[v.status as keyof typeof importStatusLabels];
      return {
        subject: `Importation ${v.reference} : ${step}`,
        heading: "Votre dossier d'importation avance",
        intro: `Bonjour ${v.customer_name}, votre dossier d'importation est à l'étape « ${step} ».`,
        rows: [
          ["Dossier", v.reference],
          ["Véhicule recherché", v.search ?? "—"],
          ["Étape", step],
        ],
        quote: v.comment ?? undefined,
        cta: { label: "Suivre mon dossier", href: new URL("/compte", ctx.siteUrl).toString() },
        outro: signOff,
      };
    }

    default: {
      if (template.startsWith("brokerage_")) {
        const p = brokeragePayload.safeParse(payload);
        return p.success ? brokerageContent(template, p.data, audience, ctx, admin, signOff) : null;
      }
      if (template.startsWith("part_reservation_")) {
        const p = partReservationPayload.safeParse(payload);
        return p.success
          ? partReservationContent(template, p.data, audience, ctx, admin, signOff)
          : null;
      }
      if (!template.startsWith("reservation_")) return null;
      const p = reservationPayload.safeParse(payload);
      if (!p.success) return null;
      return reservationContent(template, p.data, audience, ctx, admin, signOff);
    }
  }
}

function paymentRows(v: z.infer<typeof paymentPayload>): [string, string][] {
  return [
    ["Référence", v.reference],
    ["Montant", fmt(v)],
    ["Moyen de paiement", methodLabel(v.method)],
    ["Opération", v.operation ?? "—"],
    ["Client", v.customer_name ?? "—"],
  ];
}

function reservationContent(
  template: string,
  v: z.infer<typeof reservationPayload>,
  audience: Audience,
  ctx: EmailContext,
  admin: (path: string) => string,
  signOff: string,
): Content | null {
  const rows: [string, string][] = [
    ["Réservation", v.reference],
    ["Véhicule", `${v.vehicle} (réf. ${v.vehicle_reference})`],
    ["Acompte", fmt(v)],
  ];
  const hello = `Bonjour ${v.customer_name},`;

  if (template === "reservation_received") {
    return audience === "internal"
      ? {
          subject: `Nouvelle réservation ${v.reference} : ${v.vehicle}`,
          heading: "Nouvelle demande de réservation",
          intro: `${v.customer_name}${v.customer_phone ? ` (${v.customer_phone})` : ""} souhaite réserver ce véhicule.`,
          rows,
          cta: {
            label: "Traiter la réservation",
            href: admin(`/admin/reservations/${v.reservation_id}`),
          },
        }
      : {
          subject: `Demande de réservation ${v.reference} reçue`,
          heading: "Nous avons bien reçu votre demande",
          intro: `${hello} votre demande de réservation est enregistrée. Notre équipe la vérifie et vous recontacte rapidement. Le véhicule n'est réservé qu'après confirmation de l'acompte.`,
          rows,
          outro: signOff,
        };
  }
  if (audience !== "customer") return null;

  const byStatus: Record<string, Pick<Content, "subject" | "heading" | "intro">> = {
    reservation_awaiting_payment: {
      subject: `Réservation ${v.reference} : acompte à régler`,
      heading: "Votre demande est acceptée",
      intro: `${hello} votre demande est acceptée. Réglez l'acompte pour confirmer la réservation ; notre équipe vous indique les modalités de paiement.`,
    },
    reservation_confirmed: {
      subject: `Réservation ${v.reference} confirmée`,
      heading: "Votre réservation est confirmée",
      intro: `${hello} votre acompte est confirmé : le véhicule vous est réservé${
        v.expires_at ? ` jusqu'au ${dateFormatter.format(new Date(v.expires_at))}` : ""
      }.`,
    },
    reservation_refused: {
      subject: `Réservation ${v.reference} non retenue`,
      heading: "Votre demande n'a pas pu être retenue",
      intro: `${hello} nous ne pouvons pas donner suite à votre demande de réservation. Contactez-nous : nous vous aiderons à trouver un autre véhicule.`,
    },
    reservation_cancelled: {
      subject: `Réservation ${v.reference} annulée`,
      heading: "Votre réservation est annulée",
      intro: `${hello} votre réservation est annulée. Si un acompte a été versé, son remboursement suit les conditions de réservation.`,
    },
    reservation_expired: {
      subject: `Réservation ${v.reference} expirée`,
      heading: "Votre réservation a expiré",
      intro: `${hello} le délai de votre réservation est écoulé et le véhicule est de nouveau disponible.`,
    },
  };
  const text = byStatus[template];
  return text
    ? {
        ...text,
        rows,
        cta: { label: "Voir nos véhicules", href: new URL("/vehicules", ctx.siteUrl).toString() },
        outro: signOff,
      }
    : null;
}

function partReservationContent(
  template: string,
  v: z.infer<typeof partReservationPayload>,
  audience: Audience,
  ctx: EmailContext,
  admin: (path: string) => string,
  signOff: string,
): Content | null {
  const currency = { code: v.currency, decimals: v.decimals };
  const unit = v.unit_price_minor === null ? null : BigInt(v.unit_price_minor);
  const fee = v.delivery_fee_minor === null ? null : BigInt(v.delivery_fee_minor);
  const delivery = v.fulfilment === "delivery";
  const rows: [string, string][] = [
    ["Réservation", v.reference],
    ["Pièce", `${v.part} (réf. ${v.part_reference})`],
    ["Quantité", String(v.quantity)],
    ["Remise", delivery ? `Livraison : ${v.delivery_address ?? "—"}` : "Retrait au point de vente"],
    ["Prix unitaire", unit === null ? "Sur demande" : formatMoney(unit, currency)],
  ];
  if (delivery) {
    rows.push([
      "Frais de livraison",
      fee === null ? "Fixés à la confirmation" : formatMoney(fee, currency),
    ]);
  }
  if (unit !== null && (!delivery || fee !== null)) {
    rows.push(["Total", formatMoney(unit * BigInt(v.quantity) + (fee ?? 0n), currency)]);
  }
  const hello = `Bonjour ${v.customer_name},`;
  const catalogue = {
    label: "Voir nos pièces détachées",
    href: new URL("/pieces-detachees", ctx.siteUrl).toString(),
  };

  if (template === "part_reservation_received") {
    return audience === "internal"
      ? {
          subject: `Nouvelle réservation de pièce ${v.reference} : ${v.part}`,
          heading: "Nouvelle réservation de pièce",
          intro: `${v.customer_name}${v.customer_phone ? ` (${v.customer_phone})` : ""} souhaite réserver cette pièce. Confirmez le prix${delivery ? ", les frais de livraison" : ""} et la date limite : le stock sera alors déduit.`,
          rows,
          cta: {
            label: "Traiter la réservation",
            href: admin(`/admin/reservations-pieces/${v.reservation_id}`),
          },
        }
      : {
          subject: `Réservation de pièce ${v.reference} reçue`,
          heading: "Nous avons bien reçu votre réservation",
          intro: `${hello} votre réservation est enregistrée. Un conseiller la vérifie et vous recontacte pour confirmer le prix${delivery ? ", les frais de livraison" : ""} et la date limite. Aucun paiement n'est demandé en ligne.`,
          rows,
          outro: signOff,
        };
  }
  if (audience !== "customer") return null;

  const deadline = v.expires_at ? dayFormatter.format(new Date(v.expires_at)) : null;
  const byStatus: Record<string, Pick<Content, "subject" | "heading" | "intro">> = {
    part_reservation_confirmed: {
      subject: `Réservation de pièce ${v.reference} confirmée`,
      heading: "Votre pièce est réservée",
      intro: `${hello} votre réservation est confirmée : la pièce vous est réservée${
        deadline ? ` jusqu'au ${deadline}` : ""
      }${delivery ? " pour la livraison à l'adresse indiquée" : " ; vous pouvez la retirer au point de vente"}.`,
    },
    part_reservation_cancelled: {
      subject: `Réservation de pièce ${v.reference} annulée`,
      heading: "Votre réservation est annulée",
      intro: `${hello} votre réservation de pièce est annulée${v.reason ? ` (motif : ${v.reason})` : ""}.`,
    },
    part_reservation_expired: {
      subject: `Réservation de pièce ${v.reference} expirée`,
      heading: "Votre réservation a expiré",
      intro: `${hello} la date limite de votre réservation est passée : la pièce n'est plus réservée. Contactez-nous si vous en avez toujours besoin.`,
    },
  };
  const text = byStatus[template];
  return text ? { ...text, rows, cta: catalogue, outro: signOff } : null;
}

function brokerageContent(
  template: string,
  v: z.infer<typeof brokeragePayload>,
  audience: Audience,
  ctx: EmailContext,
  admin: (path: string) => string,
  signOff: string,
): Content | null {
  const isImport = v.kind === "import";
  const label = isImport ? "Importation" : "Courtage";
  const rows: [string, string][] = [
    ["Demande", v.reference],
    [isImport ? "Véhicule" : "Recherche", v.search ?? "Voir le détail de la demande"],
  ];
  const hello = `Bonjour ${v.customer_name},`;
  const follow = { label: "Suivre ma demande", href: new URL("/compte", ctx.siteUrl).toString() };

  if (template === "brokerage_received") {
    return audience === "internal"
      ? {
          subject: `Nouvelle demande ${isImport ? "d'importation" : "de courtage"} ${v.reference}`,
          heading: `Nouvelle demande ${isImport ? "d'importation" : "de courtage"}`,
          intro: `${v.customer_name}${v.customer_phone ? ` (${v.customer_phone})` : ""} nous confie ${isImport ? "l'importation d'un véhicule" : "une recherche de véhicule"}.`,
          rows,
          cta: { label: "Traiter la demande", href: admin(`/admin/courtage/${v.request_id}`) },
        }
      : {
          subject: `Demande ${isImport ? "d'importation" : "de courtage"} ${v.reference} reçue`,
          heading: "Nous avons bien reçu votre demande",
          intro: `${hello} votre demande ${isImport ? "d'importation" : "de recherche"} est enregistrée. Un conseiller vous recontacte rapidement pour la préciser.`,
          rows,
          cta: follow,
          outro: signOff,
        };
  }
  if (audience !== "customer") return null;
  const byStatus: Record<string, Pick<Content, "subject" | "heading" | "intro">> = {
    brokerage_proposal_sent: {
      subject: `${label} ${v.reference} : nouvelle proposition`,
      heading: "Nous avons une proposition pour vous",
      intro: `${hello} nous avons trouvé un véhicule qui correspond à votre ${isImport ? "demande" : "recherche"}. Votre conseiller vous en présente le détail.`,
    },
    brokerage_accepted: {
      subject: `${label} ${v.reference} : proposition acceptée`,
      heading: "Votre accord est enregistré",
      intro: `${hello} nous préparons la suite : importation ou réservation du véhicule retenu.`,
    },
    brokerage_refused: {
      subject: `${label} ${v.reference} : demande non retenue`,
      heading: "Nous ne pouvons pas donner suite",
      intro: `${hello} nous ne pouvons pas donner suite à cette demande. Contactez-nous pour l'adapter.`,
    },
  };
  const text = byStatus[template];
  return text ? { ...text, rows, cta: follow, outro: signOff } : null;
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Produit l'e-mail final, ou `null` si le modèle ne s'applique pas à ce destinataire. */
export function renderEmail(
  template: string,
  payload: unknown,
  audience: Audience,
  ctx: EmailContext,
): RenderedEmail | null {
  const c = content(template, payload, audience, ctx);
  if (!c) return null;

  const rowsHtml = (c.rows ?? [])
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:#6b6b6b;white-space:nowrap;vertical-align:top">${escapeHtml(k)}</td><td style="padding:6px 0;color:#101010;font-weight:600">${escapeHtml(v)}</td></tr>`,
    )
    .join("");
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(c.subject)}</title></head>
<body style="margin:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:#292929">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#101010;padding:20px 28px;font-size:20px;font-weight:900;font-style:italic;letter-spacing:-0.5px"><span style="color:#ffffff">AXIS</span> <span style="color:#c99a32">AUTO</span></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:20px;color:#101010">${escapeHtml(c.heading)}</h1>
<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(c.intro)}</p>
${rowsHtml ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:14px">${rowsHtml}</table>` : ""}
${c.quote ? `<blockquote style="margin:0 0 16px;padding:12px 16px;background:#f4f4f2;border-left:3px solid #c99a32;white-space:pre-line">${escapeHtml(c.quote)}</blockquote>` : ""}
${c.cta ? `<p style="margin:24px 0"><a href="${escapeHtml(c.cta.href)}" style="background:#101010;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:700;display:inline-block">${escapeHtml(c.cta.label)}</a></p>` : ""}
${c.outro ? `<p style="margin:0;line-height:1.5;color:#6b6b6b">${escapeHtml(c.outro)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;background:#f4f4f2;font-size:12px;color:#6b6b6b">${escapeHtml(ctx.companyName)} · Vente · Courtage · Importation · Pièces détachées · ${escapeHtml(companyPhones(ctx).join(" · "))}</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    c.heading,
    "",
    c.intro,
    ...(c.rows ?? []).map(([k, v]) => `${k} : ${v}`),
    ...(c.quote ? ["", c.quote] : []),
    ...(c.cta ? ["", `${c.cta.label} : ${c.cta.href}`] : []),
    ...(c.outro ? ["", c.outro] : []),
    "",
    `${ctx.companyName} · ${companyPhones(ctx).join(" · ")}`,
  ].join("\n");

  return { subject: c.subject, html, text, replyTo: c.replyTo };
}
