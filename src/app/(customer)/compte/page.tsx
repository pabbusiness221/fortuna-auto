import Link from "next/link";
import { Suspense } from "react";

import { ClaimRecordsButton } from "@/components/account/claim-records-button";
import { BrokerageStatusBadge } from "@/components/brokerage/brokerage-status-badge";
import { ImportStatusBadge } from "@/components/imports/import-status-badge";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { SalePaymentBadge } from "@/components/sales/sale-badges";
import { Card, CardContent } from "@/components/ui/card";
import {
  getMyCustomer,
  listMyBrokerageRequests,
  listMyImports,
  listMyReservations,
} from "@/features/account/queries";
import { requireCustomer } from "@/features/auth/session";
import { brokerageKindLabels } from "@/features/brokerage/labels";
import { documentKindLabels } from "@/features/documents/labels";
import { listMyDocuments } from "@/features/documents/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { remainingMinor, salePaymentState } from "@/features/sales/labels";
import { listMySales } from "@/features/sales/queries";
import { formatDate } from "@/utils/dates";

/** FA-199, FA-200 : réservations, achats, documents, importations et courtage du client. */
export default function AccountPage() {
  return (
    <Suspense fallback={<div className="bg-muted h-64 animate-pulse rounded-2xl" />}>
      <AccountContent />
    </Suspense>
  );
}

const ROW =
  "hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center";

async function AccountContent() {
  const user = await requireCustomer("/compte");
  const [customer, reservations, sales, documents, imports, brokerage] = await Promise.all([
    getMyCustomer(user.id),
    listMyReservations(),
    listMySales(),
    listMyDocuments(),
    listMyImports(),
    listMyBrokerageRequests(),
  ]);

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="font-display text-brand-black text-3xl font-bold tracking-tight">
          Bonjour{customer ? ` ${customer.first_name}` : ""}
        </h1>
        <p className="text-brand-gray-dark/70 mt-1 text-sm">
          {customer ? `Client ${customer.reference} · ` : ""}
          {user.email}
        </p>
      </header>

      {!customer ? (
        <Card className="border-brand-gold">
          <CardContent className="grid gap-2 text-sm">
            <p className="font-semibold">Complétez votre profil</p>
            <p>
              Indiquez vos nom et téléphone pour que nos équipes puissent vous recontacter au sujet
              de vos demandes.
            </p>
            <Link href="/compte/profil" className="font-medium underline underline-offset-4">
              Compléter mon profil
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="mes-reservations" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="mes-reservations" className="text-brand-black text-xl font-bold">
            Mes réservations
          </h2>
          <ClaimRecordsButton />
        </div>
        {reservations.length === 0 ? (
          <Card>
            <CardContent className="text-brand-gray-dark/80 py-8 text-center text-sm">
              Aucune réservation pour le moment.{" "}
              <Link href="/vehicules" className="font-medium underline underline-offset-4">
                Découvrir nos véhicules
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-3">
            {reservations.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/compte/reservations/${r.id}`}
                  className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.vehicle_label ?? "Véhicule"}</p>
                    <p className="text-brand-gray-dark/70 text-xs">
                      {r.reference} · demandée le {formatDate(r.created_at)} · acompte{" "}
                      {formatPaymentAmount(r.deposit_amount_minor, r.currency_code)}
                    </p>
                  </div>
                  <ReservationStatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {sales.length > 0 ? (
        <section aria-labelledby="mes-achats" className="grid gap-4">
          <h2 id="mes-achats" className="text-brand-black text-xl font-bold">
            Mes achats
          </h2>
          <ul className="grid gap-3">
            {sales.map((s) => {
              const left = remainingMinor(s.sale_price_minor, s.paid_minor);
              return (
                <li
                  key={s.id}
                  className="grid gap-2 rounded-xl border bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{s.vehicle_label ?? "Véhicule"}</p>
                    <p className="text-brand-gray-dark/70 text-xs">
                      {s.reference} · {formatDate(s.sale_date)} · prix{" "}
                      {formatPaymentAmount(s.sale_price_minor, s.currency_code)} · réglé{" "}
                      {formatPaymentAmount(s.paid_minor, s.currency_code)}
                      {left > 0n ? ` · reste ${formatPaymentAmount(left, s.currency_code)}` : ""}
                    </p>
                  </div>
                  <SalePaymentBadge state={salePaymentState(s.sale_price_minor, s.paid_minor)} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {documents.length > 0 ? (
        <section aria-labelledby="mes-documents" className="grid gap-4">
          <h2 id="mes-documents" className="text-brand-black text-xl font-bold">
            Mes documents
          </h2>
          <ul className="grid gap-3">
            {documents.map((d) => (
              <li key={d.id}>
                <Link href={`/compte/documents/${d.id}`} className={ROW}>
                  <p className="font-semibold">
                    {documentKindLabels[d.kind]} {d.number}
                  </p>
                  <p className="text-brand-gray-dark/70 text-xs tabular-nums">
                    {formatPaymentAmount(d.total_minor, d.currency_code)} ·{" "}
                    {formatDate(d.issued_at)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="mes-importations" className="grid gap-4">
        <h2 id="mes-importations" className="text-brand-black text-xl font-bold">
          Mes importations
        </h2>
        {imports.length === 0 ? (
          <Card>
            <CardContent className="text-brand-gray-dark/80 py-8 text-center text-sm">
              Aucun dossier d&apos;importation.{" "}
              <Link href="/importation" className="font-medium underline underline-offset-4">
                Découvrir l&apos;importation sur demande
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-3">
            {imports.map((i) => (
              <li key={i.id}>
                <Link href={`/compte/importations/${i.id}`} className={ROW}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {[i.requested_brand, i.requested_model].filter(Boolean).join(" ") ||
                        "Importation"}
                    </p>
                    <p className="text-brand-gray-dark/70 text-xs">
                      {i.reference} · mis à jour le {formatDate(i.updated_at)}
                    </p>
                  </div>
                  <ImportStatusBadge status={i.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mes-courtages" className="grid gap-4">
        <h2 id="mes-courtages" className="text-brand-black text-xl font-bold">
          Mes demandes de courtage et d&apos;importation
        </h2>
        {brokerage.length === 0 ? (
          <Card>
            <CardContent className="text-brand-gray-dark/80 py-8 text-center text-sm">
              Aucune demande de courtage ou d&apos;importation.{" "}
              <Link href="/courtage#demande" className="font-medium underline underline-offset-4">
                Confier une recherche
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-3">
            {brokerage.map((b) => (
              <li key={b.id}>
                <Link href={`/compte/courtage/${b.id}`} className={ROW}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {[b.brand, b.model].filter(Boolean).join(" ") ||
                        (b.kind === "import" ? "Importation de véhicule" : "Recherche de véhicule")}
                    </p>
                    <p className="text-brand-gray-dark/70 text-xs">
                      {brokerageKindLabels[b.kind]} · {b.reference} · envoyée le{" "}
                      {formatDate(b.created_at)}
                    </p>
                  </div>
                  <BrokerageStatusBadge status={b.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
