import Link from "next/link";
import type { ReactNode } from "react";

import { barPercent, type CurrencyAmount, type MonthlySeries } from "@/features/dashboard/figures";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatNumber } from "@/utils/number";

/** Éléments du tableau de bord (section 5). Les montants restent par devise, jamais additionnés. */

export function DashboardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-8">
      <h2 className="text-muted-foreground mb-3 text-xs font-bold tracking-[0.2em] uppercase">
        {title}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
    </section>
  );
}

export function StatTile({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: number;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="font-display mt-1 text-3xl font-bold tabular-nums">{formatNumber(value)}</p>
      {hint ? <p className="text-muted-foreground mt-1 text-xs">{hint}</p> : null}
    </>
  );
  const className = "rounded-xl border bg-white p-4";
  return href ? (
    <Link href={href} className={`${className} hover:border-brand-gold transition-colors`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Une ligne par devise ; « aucun » plutôt qu'un zéro inventé dans une devise arbitraire. */
export function AmountTile({
  label,
  amounts,
  hint,
}: {
  label: string;
  amounts: CurrencyAmount[];
  hint?: string;
}) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      {amounts.length === 0 ? (
        <p className="font-display mt-1 text-2xl font-bold">—</p>
      ) : (
        <ul className="mt-1 grid gap-0.5">
          {amounts.map((a) => (
            <li key={a.currency} className="font-display text-xl font-bold tabular-nums">
              {formatPaymentAmount(a.amountMinor, a.currency)}
            </li>
          ))}
        </ul>
      )}
      {hint ? <p className="text-muted-foreground mt-1 text-xs">{hint}</p> : null}
    </div>
  );
}

const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("fr-SN", { month: "short", year: "2-digit", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

/**
 * Chiffre d'affaires mensuel : un petit graphique par devise (une seule échelle chacun, jamais
 * deux devises sur le même axe). Valeur au survol et au focus, et tableau équivalent : la
 * couleur de marque seule n'atteint pas 3:1 sur fond blanc.
 */
export function MonthlyRevenueChart({ series }: { series: MonthlySeries[] }) {
  if (series.length === 0) {
    return (
      <p className="text-muted-foreground rounded-xl border bg-white p-4 text-sm">
        Aucune vente finalisée sur la période.
      </p>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {series.map((s) => (
        <figure key={s.currency} className="rounded-xl border bg-white p-4">
          <figcaption className="mb-1 text-sm font-semibold">
            Chiffre d&apos;affaires mensuel ({s.currency})
          </figcaption>
          <p className="text-muted-foreground mb-3 text-xs tabular-nums">
            Maximum : {formatPaymentAmount(s.maxMinor, s.currency)}
          </p>
          <div
            aria-hidden="true"
            className="flex h-40 items-end gap-0.5 border-b border-neutral-300"
          >
            {s.points.map((p) => {
              const pct = barPercent(p.amountMinor, s.maxMinor);
              return (
                <div
                  key={p.month}
                  className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
                >
                  <div
                    className="bg-brand-gold w-full max-w-10 rounded-t-[4px]"
                    style={{ height: `${pct}%`, minHeight: p.amountMinor > 0n ? 2 : 0 }}
                  />
                  <span className="bg-brand-black pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block">
                    {monthLabel(p.month)} : {formatPaymentAmount(p.amountMinor, s.currency)} ·{" "}
                    {p.count} vente{p.count > 1 ? "s" : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <div aria-hidden="true" className="mt-1 flex gap-0.5">
            {s.points.map((p, i) => (
              <span
                key={p.month}
                className="text-muted-foreground min-w-0 flex-1 truncate text-center text-[10px]"
              >
                {s.points.length <= 12 || i % Math.ceil(s.points.length / 12) === 0
                  ? monthLabel(p.month)
                  : ""}
              </span>
            ))}
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer underline underline-offset-4">
              Voir le tableau
            </summary>
            <table className="mt-2 w-full text-left text-xs tabular-nums">
              <caption className="sr-only">Chiffre d&apos;affaires mensuel en {s.currency}</caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className="py-1">
                    Mois
                  </th>
                  <th scope="col" className="py-1 text-right">
                    Ventes
                  </th>
                  <th scope="col" className="py-1 text-right">
                    Montant
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.points.map((p) => (
                  <tr key={p.month} className="border-b last:border-0">
                    <th scope="row" className="py-1 font-normal">
                      {monthLabel(p.month)}
                    </th>
                    <td className="py-1 text-right">{p.count}</td>
                    <td className="py-1 text-right">
                      {formatPaymentAmount(p.amountMinor, s.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </figure>
      ))}
    </div>
  );
}
