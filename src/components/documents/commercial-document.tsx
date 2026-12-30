import Image from "next/image";

import { cn } from "@/lib/utils";
import { formatMoney, lineTotalMinor, sumMinor, type CurrencyFormat } from "@/utils/money";
import { formatSenegalDisplay } from "@/utils/phone";

/**
 * Modèle des documents commerciaux (FA-019, section 4.11) : confirmation de réservation,
 * reçu de paiement, facture de vente. Format A4, imprimable (voir `@media print`).
 *
 * Chaque document porte le logo, un numéro séquentiel continu (attribué en base, FA-206),
 * les montants dans la devise d'origine et les mentions légales de l'entreprise. Un document
 * émis passe `company` et `taxMention` figés à l'émission ; la confirmation de réservation passe
 * les paramètres du moment. Une mention absente est omise, jamais remplacée par un texte provisoire.
 */
export type CommercialDocumentKind =
  "reservation_confirmation" | "payment_receipt" | "sales_invoice";

export const documentTitles: Record<CommercialDocumentKind, string> = {
  reservation_confirmation: "Confirmation de réservation",
  payment_receipt: "Reçu de paiement",
  sales_invoice: "Facture",
};

export interface CommercialDocumentLine {
  label: string;
  quantity: number;
  unitMinor: bigint | number;
}

export interface DocumentCompany {
  name: string;
  slogan: string;
  legalName: string | null;
  legalForm?: string | null;
  ninea: string | null;
  rccm: string | null;
  address: string | null;
  phoneE164: string;
  /** FA-249 : second numéro, figé à l'émission comme le reste. */
  phoneSecondaryE164?: string | null;
}

export interface CommercialDocumentProps {
  kind: CommercialDocumentKind;
  /** Obligatoire (FA-282) : sans lui, le client voyait « PROVISOIRE » à la place de l'adresse. */
  company: DocumentCompany;
  /** Mention fiscale des factures (FA-207), figée à l'émission. */
  taxMention?: string;
  number: string;
  issuedAt: Date;
  customer: { name: string; phoneE164?: string; email?: string; address?: string };
  currency: CurrencyFormat;
  lines: CommercialDocumentLine[];
  /** Montant déjà réglé (acomptes confirmés), dans la même devise. */
  paidMinor?: bigint | number;
  /** Part de `paidMinor` rendue au client (FA-285) ; la ligne n'apparaît que s'il y en a une. */
  refundedMinor?: bigint;
  /** Faux pour une réservation close : le document ne réclame plus rien. */
  showRemaining?: boolean;
  paymentMethod?: string;
  notes?: string;
  className?: string;
  /** Le document est le contenu de sa page ; `h2` quand il est montré dans une autre page. */
  heading?: "h1" | "h2";
}

/** Lieu d'émission : le point de vente (FA-281). Texte fixe, pour qu'un document émis ne change pas. */
const ISSUE_CITY = "Sébikotane";

const dateFormatter = new Intl.DateTimeFormat("fr-SN", {
  dateStyle: "long",
  timeZone: "Africa/Dakar",
});

export function CommercialDocument({
  kind,
  company,
  taxMention,
  number,
  issuedAt,
  customer,
  currency,
  lines,
  paidMinor,
  refundedMinor = 0n,
  showRemaining = true,
  paymentMethod,
  notes,
  className,
  heading: Heading = "h1",
}: CommercialDocumentProps) {
  const total = sumMinor(lines.map((l) => lineTotalMinor(l.unitMinor, l.quantity)));
  const paid = paidMinor === undefined ? undefined : BigInt(paidMinor);
  const legalMentions = [
    company.name,
    company.legalName,
    company.ninea && `NINEA : ${company.ninea}`,
    company.rccm && `RCCM : ${company.rccm}`,
  ].filter(Boolean);
  const money = (amount: bigint | number) => formatMoney(amount, currency);

  return (
    <article
      data-print-root
      className={cn(
        "text-brand-gray-dark mx-auto w-full max-w-[210mm] bg-white p-8 text-sm shadow-xl [--display-width:100%] sm:p-12",
        className,
      )}
    >
      <header className="border-brand-gold flex flex-col gap-6 border-b-2 pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="w-48">
          <Image
            src="/logos/axis-auto-logo-complet.webp"
            alt={company.name}
            width={1080}
            height={700}
            className="h-auto w-full"
          />
        </div>
        <div className="sm:text-right">
          <Heading className="font-display text-brand-black text-xl font-bold tracking-tight uppercase">
            {documentTitles[kind]}
          </Heading>
          <p className="mt-1 font-semibold">N° {number}</p>
          <p className="text-brand-gray-dark/70">
            {ISSUE_CITY}, le {dateFormatter.format(issuedAt)}
          </p>
        </div>
      </header>

      <section className="grid gap-6 py-6 sm:grid-cols-2">
        <div>
          <h3 className="text-brand-gold-deep text-xs font-bold tracking-widest uppercase">
            Émetteur
          </h3>
          <p className="text-brand-black mt-2 font-semibold">{company.name}</p>
          {company.legalName && (
            <p>
              {company.legalName}
              {company.legalForm ? ` (${company.legalForm})` : ""}
            </p>
          )}
          {company.address && <p>{company.address}</p>}
          <p>
            Tél. {formatSenegalDisplay(company.phoneE164)}
            {company.phoneSecondaryE164
              ? ` / ${formatSenegalDisplay(company.phoneSecondaryE164)}`
              : null}
          </p>
        </div>
        <div>
          <h3 className="text-brand-gold-deep text-xs font-bold tracking-widest uppercase">
            Client
          </h3>
          <p className="text-brand-black mt-2 font-semibold">{customer.name}</p>
          {customer.address && <p>{customer.address}</p>}
          {customer.phoneE164 && <p>Tél. {formatSenegalDisplay(customer.phoneE164)}</p>}
          {customer.email && <p>{customer.email}</p>}
        </div>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-brand-black text-left text-white">
            <th className="px-3 py-2 font-semibold">Désignation</th>
            <th className="px-3 py-2 text-right font-semibold">Qté</th>
            <th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">
              Prix unitaire
            </th>
            <th className="px-3 py-2 text-right font-semibold">Montant</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.label} className="border-b border-black/10">
              <td className="px-3 py-3">{line.label}</td>
              <td className="px-3 py-3 text-right tabular-nums">{line.quantity}</td>
              <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">
                {money(line.unitMinor)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {money(lineTotalMinor(line.unitMinor, line.quantity))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-6 ml-auto grid max-w-xs grid-cols-2 gap-y-2 tabular-nums">
        <dt className="font-semibold">Total</dt>
        <dd className="font-display text-brand-black text-right text-base font-bold">
          {money(total)}
        </dd>
        {paid !== undefined && (
          <>
            <dt>Déjà réglé</dt>
            <dd className="text-right">{money(paid)}</dd>
            {refundedMinor > 0n && (
              <>
                <dt>Remboursé</dt>
                <dd className="text-right">{money(refundedMinor)}</dd>
              </>
            )}
            {showRemaining && (
              <>
                <dt className="font-semibold">Reste à payer</dt>
                <dd className="text-right font-semibold">{money(total - paid + refundedMinor)}</dd>
              </>
            )}
          </>
        )}
      </dl>

      {(paymentMethod ?? notes) && (
        <section className="bg-brand-gray-light mt-8 rounded-lg p-4">
          {paymentMethod && <p>Moyen de paiement : {paymentMethod}</p>}
          {notes && <p className="mt-1">{notes}</p>}
        </section>
      )}

      <footer className="text-brand-gray-dark/70 mt-10 border-t border-black/10 pt-4 text-xs">
        <p>{legalMentions.join(" · ")}</p>
        <p className="mt-1">
          Montants exprimés en {currency.code}.
          {kind === "sales_invoice"
            ? ` ${taxMention ?? "Régime de TVA : à définir avec le comptable (FA-207)."}`
            : ""}
        </p>
        <p className="font-script text-brand-gold-deep mt-1 text-base">{company.slogan}</p>
      </footer>
    </article>
  );
}
