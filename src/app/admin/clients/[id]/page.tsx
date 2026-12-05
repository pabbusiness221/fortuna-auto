import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { CustomerForm } from "@/components/admin/customers/customer-form";
import { MergeButton } from "@/components/admin/customers/merge-button";
import { NoteForm } from "@/components/admin/customers/note-form";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentStatusBadge } from "@/components/admin/payments/payment-status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import {
  messageChannelLabels,
  reservationStatusLabels,
  saleStatusLabels,
} from "@/features/customers/labels";
import { findDuplicates, getCustomerFile, vehicleLabel } from "@/features/customers/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { paymentMethodLabels } from "@/features/payments/labels";
import { customerSourceLabels, type CustomerInput } from "@/schemas/customer";
import { formatDate, formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Fiche client" };

const money = formatPaymentAmount;

/**
 * FA-108 à FA-114, FA-191 : fiche client, doublons possibles et fusion, demandes, réservations,
 * ventes, paiements et notes internes. L'historique des fiches absorbées est regroupé ici.
 */
export default async function CustomerPage({ params }: PageProps<"/admin/clients/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/clients/${id}`, "customers", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const file = await getCustomerFile(id);
  if (!file) notFound();

  const { customer: c } = file;
  const merged = c.merged_into_id !== null;
  const canEdit = can(user.role, "customers", "full") && !merged;
  const canReadReservations = can(user.role, "reservations", "read");
  const canCreateReservation = can(user.role, "reservations", "full") && !merged;
  const duplicates = canEdit
    ? await findDuplicates({ phone: c.phone_e164, email: c.email }, [c.id])
    : [];
  const values: CustomerInput = {
    firstName: c.first_name,
    lastName: c.last_name,
    phone: c.phone_e164,
    email: c.email ?? "",
    address: c.address ?? "",
    city: c.city ?? "",
    country: c.country,
    source: c.source,
  };

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/clients" className="underline underline-offset-4">
          ← Clients
        </Link>
      </p>
      <PageHeader
        title={`${c.first_name} ${c.last_name}`}
        description={`${c.reference} · ${customerSourceLabels[c.source]} · fiche créée le ${formatDate(c.created_at)}${c.profile_id ? " · compte client" : ""}`}
      />

      {merged && file.mergedInto ? (
        <p
          role="status"
          className="mb-6 rounded-md border border-amber-600/40 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          Fiche fusionnée le {c.merged_at ? formatDate(c.merged_at) : "—"} dans{" "}
          <Link
            href={`/admin/clients/${file.mergedInto.id}`}
            className="font-medium underline underline-offset-4"
          >
            {file.mergedInto.reference} · {file.mergedInto.first_name} {file.mergedInto.last_name}
          </Link>
          . Elle reste consultable mais n&apos;est plus modifiable.
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Coordonnées</CardTitle>
            </CardHeader>
            <CardContent>
              <CustomerForm customerId={c.id} defaultValues={values} readOnly={!canEdit} />
            </CardContent>
          </Card>

          <Section
            title="Réservations"
            empty="Aucune réservation."
            count={file.reservations.length}
          >
            {file.reservations.map((r) => (
              <Row
                key={r.id}
                title={`${r.reference} · ${vehicleLabel(r.vehicle)}`}
                detail={`${reservationStatusLabels[r.status]} · ${formatDate(r.created_at)}`}
                aside={`Acompte ${money(r.deposit_amount_minor, r.currency_code)}`}
                href={canReadReservations ? `/admin/reservations/${r.id}` : undefined}
              />
            ))}
          </Section>
          {canCreateReservation ? (
            <p className="-mt-3 text-sm">
              <Link
                href={`/admin/reservations/nouveau?client=${c.reference}`}
                className="underline underline-offset-4"
              >
                Nouvelle réservation pour ce client
              </Link>
            </p>
          ) : null}

          <Section title="Ventes" empty="Aucune vente." count={file.sales.length}>
            {file.sales.map((s) => (
              <Row
                key={s.id}
                title={`${s.reference} · ${vehicleLabel(s.vehicle)}`}
                detail={`${saleStatusLabels[s.status] ?? s.status} · ${formatDate(s.sale_date)}`}
                aside={money(s.sale_price_minor, s.currency_code)}
              />
            ))}
          </Section>

          <Section title="Paiements" empty="Aucun paiement." count={file.payments.length}>
            {file.payments.map((p) => (
              <Row
                key={p.id}
                href={`/admin/paiements/${p.id}`}
                title={`${p.reference} · ${money(p.amount_minor, p.currency_code)}`}
                detail={`${paymentMethodLabels[p.method]} · ${formatDate(p.paid_at)}`}
                aside={<PaymentStatusBadge status={p.status} />}
              />
            ))}
          </Section>

          <Section title="Demandes et échanges" empty="Aucun échange." count={file.messages.length}>
            {file.messages.map((m) => (
              <li key={m.id} className="grid gap-1 py-3 text-sm">
                <p className="text-muted-foreground text-xs">
                  {messageChannelLabels[m.channel] ?? m.channel} · {formatDateTime(m.created_at)}
                  {m.handled_at ? " · traitée" : ""}
                </p>
                {m.subject ? <p className="font-medium">{m.subject}</p> : null}
                <p className="whitespace-pre-line">{m.body}</p>
              </li>
            ))}
          </Section>
        </div>

        <div className="grid content-start gap-6">
          {canEdit && duplicates.length > 0 ? (
            <Card className="border-amber-600/40">
              <CardHeader>
                <CardTitle>Doublons possibles</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 text-sm">
                {duplicates.map((d) => (
                  <div key={d.id} className="grid gap-2 border-b pb-4 last:border-0 last:pb-0">
                    <p>
                      <Link
                        href={`/admin/clients/${d.id}`}
                        className="font-medium underline underline-offset-4"
                      >
                        {d.reference} · {d.name}
                      </Link>{" "}
                      <span className="text-muted-foreground">
                        (même {d.reasons.join(" et même ")})
                      </span>
                    </p>
                    <MergeButton sourceId={d.id} targetId={c.id} sourceLabel={d.reference} />
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {file.absorbed.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Fiches fusionnées ici</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-1 text-sm">
                  {file.absorbed.map((a) => (
                    <li key={a.id}>
                      <Link
                        href={`/admin/clients/${a.id}`}
                        className="underline underline-offset-4"
                      >
                        {a.reference}
                      </Link>
                      {a.merged_at ? ` · ${formatDate(a.merged_at)}` : ""}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Notes internes</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {canEdit ? <NoteForm customerId={c.id} /> : null}
              {file.notes.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucune note.</p>
              ) : (
                <ul className="divide-y">
                  {file.notes.map((n) => (
                    <li key={n.id} className="grid gap-1 py-3 text-sm">
                      <p className="text-muted-foreground text-xs">
                        {n.author?.full_name ?? "Équipe"} · {formatDateTime(n.created_at)}
                      </p>
                      <p className="whitespace-pre-line">{n.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function Section({
  title,
  empty,
  count,
  children,
}: {
  title: string;
  empty: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {title} <span className="text-muted-foreground text-sm font-normal">({count})</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {count === 0 ? (
          <p className="text-muted-foreground text-sm">{empty}</p>
        ) : (
          <ul className="divide-y">{children}</ul>
        )}
      </CardContent>
    </Card>
  );
}

function Row({
  title,
  detail,
  aside,
  href,
}: {
  title: string;
  detail: string;
  aside: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <div className="min-w-0">
        <p className="truncate font-medium">{title}</p>
        <p className="text-muted-foreground text-xs">{detail}</p>
      </div>
      <div className="shrink-0 text-right">{aside}</div>
    </>
  );
  return (
    <li className="py-3 text-sm">
      {href ? (
        <Link href={href} className="flex items-center justify-between gap-3 hover:underline">
          {body}
        </Link>
      ) : (
        <div className="flex items-center justify-between gap-3">{body}</div>
      )}
    </li>
  );
}
