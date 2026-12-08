import { CommercialDocument } from "@/components/documents/commercial-document";
import type { DocumentDetail } from "@/features/documents/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { paymentMethodLabels } from "@/features/payments/labels";
import { formatDate } from "@/utils/dates";

/** Document émis (FA-122, FA-206), affiché uniquement à partir de son contenu figé. */
export function IssuedDocument({ document }: { document: DocumentDetail }) {
  const s = document.snapshot;
  const notes = [
    s.notes,
    s.paid_at ? `Paiement du ${formatDate(s.paid_at)}.` : null,
    s.external_reference ? `Référence de transaction : ${s.external_reference}.` : null,
    s.converted
      ? `Contre-valeur au taux enregistré : ${formatPaymentAmount(
          BigInt(s.converted.amount_minor),
          s.converted.currency_code,
        )}.`
      : null,
    s.sale_date ? `Vente ${s.operation_reference} du ${formatDate(s.sale_date)}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <CommercialDocument
      kind={document.kind}
      number={document.number}
      issuedAt={new Date(document.issued_at)}
      company={{
        name: s.company.name,
        slogan: s.company.slogan,
        legalName: s.company.legal_name,
        legalForm: s.company.legal_form,
        ninea: s.company.ninea,
        rccm: s.company.rccm,
        address: s.company.address,
        phoneE164: s.company.phone_e164,
        phoneSecondaryE164: s.company.phone_secondary_e164,
      }}
      taxMention={s.tax_mention}
      customer={{
        name: s.customer.name,
        phoneE164: s.customer.phone_e164 ?? undefined,
        email: s.customer.email ?? undefined,
        address: s.customer.address ?? undefined,
      }}
      currency={s.currency}
      lines={s.lines.map((l) => ({
        label: l.label,
        quantity: l.quantity,
        unitMinor: BigInt(l.unit_minor),
      }))}
      paidMinor={s.paid_minor === undefined ? undefined : BigInt(s.paid_minor)}
      paymentMethod={s.payment_method ? paymentMethodLabels[s.payment_method] : undefined}
      notes={notes || undefined}
    />
  );
}
