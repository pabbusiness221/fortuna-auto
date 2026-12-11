import {
  ArrowRight,
  CalendarCheck,
  CarFront,
  Package,
  ReceiptText,
  SearchCheck,
  Ship,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { ClaimRecordsButton } from "@/components/account/claim-records-button";
import { BrokerageStatusBadge } from "@/components/brokerage/brokerage-status-badge";
import { PartReservationStatusBadge } from "@/components/parts/part-reservation-status-badge";
import { ImportStatusBadge } from "@/components/imports/import-status-badge";
import { ContactButtons } from "@/components/layout/contact-buttons";
import { ReservationStatusBadge } from "@/components/reservations/reservation-status-badge";
import { SalePaymentBadge } from "@/components/sales/sale-badges";
import { Button } from "@/components/ui/button";
import {
  getMyCustomer,
  listMyBrokerageRequests,
  listMyImports,
  listMyPartReservations,
  listMyReservations,
} from "@/features/account/queries";
import { requireCustomer } from "@/features/auth/session";
import { brokerageKindLabels } from "@/features/brokerage/labels";
import { documentKindLabels } from "@/features/documents/labels";
import { listMyDocuments } from "@/features/documents/queries";
import { partFulfilmentLabels } from "@/features/parts/reservation-labels";
import { formatPaymentAmount } from "@/features/payments/format";
import { remainingMinor, salePaymentState } from "@/features/sales/labels";
import { listMySales } from "@/features/sales/queries";
import { getPublicSettings } from "@/features/site/settings";
import { formatDate } from "@/utils/dates";
import { formatSenegalDisplay } from "@/utils/phone";

/**
 * FA-199, FA-200 : réservations, achats, documents, importations et courtage du client.
 * FA-258 : réservations de pièces détachées.
 * FA-250 : tableau de bord — synthèse chiffrée, sections affichées seulement si elles ont du
 * contenu, actions rapides, profil, rattachement des demandes et contact dans une colonne.
 */
export default function AccountPage() {
  return (
    <Suspense fallback={<div className="bg-muted h-64 animate-pulse rounded-2xl" />}>
      <AccountContent />
    </Suspense>
  );
}

const ROW =
  "hover:border-brand-gold focus-visible:ring-ring/50 grid gap-2 rounded-xl border bg-white p-4 outline-none transition-colors focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center";
const META = "text-brand-gray-dark/70 text-xs";

const QUICK_ACTIONS: { href: string; icon: LucideIcon; title: string; text: string }[] = [
  {
    href: "/vehicules",
    icon: CarFront,
    title: "Trouver un véhicule",
    text: "Parcourez les véhicules disponibles et réservez en ligne.",
  },
  {
    href: "/importation#demande",
    icon: Ship,
    title: "Importer une voiture",
    text: "Demandez l'importation d'un véhicule depuis l'étranger.",
  },
  {
    href: "/courtage#demande",
    icon: SearchCheck,
    title: "Confier une recherche",
    text: "Donnez vos critères et votre budget : nous trouvons la voiture.",
  },
];

async function AccountContent() {
  const user = await requireCustomer("/compte");
  const [customer, reservations, partReservations, sales, documents, imports, brokerage, settings] =
    await Promise.all([
      getMyCustomer(user.id),
      listMyReservations(),
      listMyPartReservations(),
      listMySales(),
      listMyDocuments(),
      listMyImports(),
      listMyBrokerageRequests(),
      getPublicSettings(),
    ]);

  const summary = [
    {
      id: "mes-reservations",
      label: "Réservations",
      count: reservations.length,
      icon: CalendarCheck,
    },
    {
      id: "mes-pieces",
      label: "Pièces réservées",
      count: partReservations.length,
      icon: Package,
    },
    { id: "mes-achats", label: "Achats", count: sales.length, icon: ReceiptText },
    { id: "mes-importations", label: "Importations", count: imports.length, icon: Ship },
    { id: "mes-demandes", label: "Demandes", count: brokerage.length, icon: SearchCheck },
  ];
  const hasActivity = summary.some((s) => s.count > 0) || documents.length > 0;

  return (
    <div className="grid gap-8">
      <header>
        <p className="text-brand-gold-deep text-xs font-bold tracking-[0.2em] uppercase">
          Mon espace
        </p>
        <h1 className="font-display text-brand-black mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          {customer ? `Bonjour ${customer.first_name}` : "Bienvenue dans votre espace"}
        </h1>
        <p className="text-brand-gray-dark/70 mt-2 text-sm">
          {customer ? `Client ${customer.reference} · ` : ""}
          {user.email}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-8">
          <ul
            aria-label="Synthèse de mon activité"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          >
            {summary.map(({ id, label, count, icon: Icon }) => {
              const body = (
                <>
                  <Icon className="text-brand-gold-deep size-5" aria-hidden />
                  <span className="font-display text-brand-black mt-3 block text-3xl font-bold tabular-nums">
                    {count}
                  </span>
                  <span className="text-brand-gray-dark/80 text-sm">{label}</span>
                </>
              );
              return (
                <li key={id}>
                  {count > 0 ? (
                    <a
                      href={`#${id}`}
                      className="hover:border-brand-gold focus-visible:ring-ring/50 block h-full rounded-2xl border bg-white p-4 transition-colors outline-none focus-visible:ring-[3px]"
                    >
                      {body}
                    </a>
                  ) : (
                    <div className="h-full rounded-2xl border bg-white/60 p-4">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>

          {!hasActivity ? (
            <section aria-labelledby="premiers-pas" className="grid gap-4">
              <div>
                <h2 id="premiers-pas" className="text-brand-black text-xl font-bold">
                  Que souhaitez-vous faire ?
                </h2>
                <p className="text-brand-gray-dark/80 mt-1 text-sm">
                  Vos réservations, achats, importations et demandes apparaîtront ici, avec leur
                  suivi.
                </p>
              </div>
              <QuickActions />
            </section>
          ) : null}

          {reservations.length > 0 ? (
            <section aria-labelledby="mes-reservations" className="grid scroll-mt-32 gap-4">
              <SectionTitle id="mes-reservations" count={reservations.length}>
                Mes réservations
              </SectionTitle>
              <ul className="grid gap-3">
                {reservations.map((r) => (
                  <li key={r.id}>
                    <Link href={`/compte/reservations/${r.id}`} className={ROW}>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.vehicle_label ?? "Véhicule"}</p>
                        <p className={META}>
                          {r.reference} · demandée le {formatDate(r.created_at)} · acompte{" "}
                          {formatPaymentAmount(r.deposit_amount_minor, r.currency_code)}
                        </p>
                      </div>
                      <ReservationStatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {partReservations.length > 0 ? (
            <section aria-labelledby="mes-pieces" className="grid scroll-mt-32 gap-4">
              <SectionTitle id="mes-pieces" count={partReservations.length}>
                Mes réservations de pièces
              </SectionTitle>
              <ul className="grid gap-3">
                {partReservations.map((r) => (
                  <li key={r.id}>
                    <Link href={`/compte/pieces/${r.id}`} className={ROW}>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {r.part_label}
                          {r.quantity > 1 ? ` × ${r.quantity}` : ""}
                        </p>
                        <p className={META}>
                          {r.reference} · demandée le {formatDate(r.created_at)} ·{" "}
                          {partFulfilmentLabels[r.fulfilment].toLowerCase()}
                        </p>
                      </div>
                      <PartReservationStatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {sales.length > 0 ? (
            <section aria-labelledby="mes-achats" className="grid scroll-mt-32 gap-4">
              <SectionTitle id="mes-achats" count={sales.length}>
                Mes achats
              </SectionTitle>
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
                        <p className={META}>
                          {s.reference} · {formatDate(s.sale_date)} · prix{" "}
                          {formatPaymentAmount(s.sale_price_minor, s.currency_code)} · réglé{" "}
                          {formatPaymentAmount(s.paid_minor, s.currency_code)}
                          {left > 0n
                            ? ` · reste ${formatPaymentAmount(left, s.currency_code)}`
                            : ""}
                        </p>
                      </div>
                      <SalePaymentBadge
                        state={salePaymentState(s.sale_price_minor, s.paid_minor)}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {documents.length > 0 ? (
            <section aria-labelledby="mes-documents" className="grid scroll-mt-32 gap-4">
              <SectionTitle id="mes-documents" count={documents.length}>
                Mes documents
              </SectionTitle>
              <ul className="grid gap-3">
                {documents.map((d) => (
                  <li key={d.id}>
                    <Link href={`/compte/documents/${d.id}`} className={ROW}>
                      <p className="font-semibold">
                        {documentKindLabels[d.kind]} {d.number}
                      </p>
                      <p className={`${META} tabular-nums`}>
                        {formatPaymentAmount(d.total_minor, d.currency_code)} ·{" "}
                        {formatDate(d.issued_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {imports.length > 0 ? (
            <section aria-labelledby="mes-importations" className="grid scroll-mt-32 gap-4">
              <SectionTitle id="mes-importations" count={imports.length}>
                Mes importations
              </SectionTitle>
              <ul className="grid gap-3">
                {imports.map((i) => (
                  <li key={i.id}>
                    <Link href={`/compte/importations/${i.id}`} className={ROW}>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {[i.requested_brand, i.requested_model].filter(Boolean).join(" ") ||
                            "Importation"}
                        </p>
                        <p className={META}>
                          {i.reference} · mis à jour le {formatDate(i.updated_at)}
                        </p>
                      </div>
                      <ImportStatusBadge status={i.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {brokerage.length > 0 ? (
            <section aria-labelledby="mes-demandes" className="grid scroll-mt-32 gap-4">
              <SectionTitle id="mes-demandes" count={brokerage.length}>
                Mes demandes de courtage et d&apos;importation
              </SectionTitle>
              <ul className="grid gap-3">
                {brokerage.map((b) => (
                  <li key={b.id}>
                    <Link href={`/compte/courtage/${b.id}`} className={ROW}>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {[b.brand, b.model].filter(Boolean).join(" ") ||
                            (b.kind === "import"
                              ? "Importation de véhicule"
                              : "Recherche de véhicule")}
                        </p>
                        <p className={META}>
                          {brokerageKindLabels[b.kind]} · {b.reference} · envoyée le{" "}
                          {formatDate(b.created_at)}
                        </p>
                      </div>
                      <BrokerageStatusBadge status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {hasActivity ? (
            <section aria-labelledby="nouvelle-demande" className="grid gap-4">
              <h2 id="nouvelle-demande" className="text-brand-black text-xl font-bold">
                Un nouveau projet ?
              </h2>
              <QuickActions />
            </section>
          ) : null}
        </div>

        <aside aria-label="Mon compte et aide" className="grid gap-4">
          <div className="rounded-2xl border bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="bg-brand-gray-light text-brand-gold-deep flex size-10 shrink-0 items-center justify-center rounded-full">
                <UserRound className="size-5" aria-hidden />
              </span>
              <h2 className="text-brand-black font-bold">Mon profil</h2>
            </div>
            {customer ? (
              <>
                <dl className="mt-4 grid gap-2 text-sm">
                  <div>
                    <dt className="sr-only">Nom</dt>
                    <dd className="font-medium">
                      {customer.first_name} {customer.last_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="sr-only">Téléphone</dt>
                    <dd className="text-brand-gray-dark/80 tabular-nums">
                      {formatSenegalDisplay(customer.phone_e164)}
                    </dd>
                  </div>
                </dl>
                <Link
                  href="/compte/profil"
                  className="text-brand-gold-deep mt-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
                >
                  Modifier mon profil <ArrowRight className="size-4" aria-hidden />
                </Link>
              </>
            ) : (
              <>
                <p className="text-brand-gray-dark/80 mt-3 text-sm">
                  Indiquez vos nom et téléphone pour que nos équipes puissent vous recontacter au
                  sujet de vos demandes.
                </p>
                <Button asChild className="mt-4 w-full">
                  <Link href="/compte/profil">Compléter mon profil</Link>
                </Button>
              </>
            )}
          </div>

          <div className="rounded-2xl border bg-white p-5">
            <h2 className="text-brand-black font-bold">Une demande faite sans compte ?</h2>
            <p className="text-brand-gray-dark/80 mt-2 mb-4 text-sm">
              Retrouvez les demandes envoyées avec votre adresse e-mail et rattachez-les à votre
              espace.
            </p>
            <ClaimRecordsButton />
          </div>

          <div className="bg-brand-black rounded-2xl p-5 text-white">
            <h2 className="font-bold">Besoin d&apos;aide ?</h2>
            <p className="mt-2 text-sm text-white/70">
              Un conseiller répond à vos questions sur vos réservations et vos dossiers.
            </p>
            <ContactButtons
              phoneE164={settings.phoneE164}
              phoneSecondaryE164={settings.phoneSecondaryE164}
              whatsappMessage={`Bonjour ${settings.companyName}, j'ai une question sur mon espace client${customer ? ` (${customer.reference})` : ""}.`}
              stacked
              className="dark mt-4"
            />
          </div>
        </aside>
      </div>
    </div>
  );
}

function SectionTitle({
  id,
  count,
  children,
}: {
  id: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <h2 id={id} className="text-brand-black flex items-center gap-3 text-xl font-bold">
      {children}
      <span className="bg-brand-black/5 text-brand-gray-dark rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums">
        {count}
      </span>
    </h2>
  );
}

function QuickActions() {
  return (
    <ul className="grid gap-3 md:grid-cols-3">
      {QUICK_ACTIONS.map(({ href, icon: Icon, title, text }) => (
        <li key={href}>
          <Link
            href={href}
            className="group hover:border-brand-gold focus-visible:ring-ring/50 flex h-full flex-col rounded-2xl border bg-white p-5 transition-colors outline-none focus-visible:ring-[3px]"
          >
            <Icon className="text-brand-gold-deep size-6" aria-hidden />
            <span className="text-brand-black mt-3 font-semibold">{title}</span>
            <span className="text-brand-gray-dark/80 mt-1 flex-1 text-sm">{text}</span>
            <ArrowRight
              className="text-brand-gold-deep mt-3 size-4 transition-transform group-hover:translate-x-1"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
