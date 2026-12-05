import type { Metadata } from "next";
import Link from "next/link";

import {
  CountryForm,
  CountryToggle,
  CurrencyForm,
  CurrencyToggle,
  EndRuleForm,
  RateForm,
  RuleForm,
} from "@/components/admin/imports/import-settings-forms";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { WORLD_REGIONS, worldRegionLabels } from "@/features/imports/labels";
import {
  listCurrencies,
  listExchangeRates,
  listImportRules,
  listOriginCountries,
} from "@/features/imports/reference-queries";
import { ruleValueLabel } from "@/features/imports/rules";
import { formatDate, todayInDakar } from "@/utils/dates";

export const metadata: Metadata = { title: "Paramètres des importations" };

/**
 * FA-099, FA-189, FA-190 : taux de change datés et sourcés, règles d'importation datées,
 * devises d'achat et pays d'origine. Rien n'est supprimé : désactivation ou fin de validité.
 */
export default async function ImportSettingsPage() {
  const user = await requirePermission("/admin/importations/parametres", "imports", "read");
  const canRules = can(user.role, "imports", "full");
  const canRates = can(user.role, "vehicle_costs", "read");
  const canAddRate = can(user.role, "vehicle_costs", "full");
  const canCurrencies = can(user.role, "administration", "full");
  const [currencies, rules, countries, rates] = await Promise.all([
    listCurrencies(),
    listImportRules(),
    listOriginCountries(),
    canRates ? listExchangeRates() : Promise.resolve([]),
  ]);
  const today = todayInDakar();

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/importations" className="underline underline-offset-4">
          ← Importations
        </Link>
      </p>
      <PageHeader title="Paramètres des importations" />
      <div className="grid max-w-5xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Règles d&apos;importation</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5">
            <p className="text-muted-foreground text-sm">
              Âge maximal, documents douaniers, taxes : chaque règle est datée et sourcée, et une
              nouvelle version remplace la précédente sans l&apos;effacer.
            </p>
            {rules.length === 0 ? (
              <p className="text-sm">Aucune règle renseignée.</p>
            ) : (
              <ul className="divide-y text-sm">
                {rules.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p>
                        <span className="font-medium">{r.label}</span> : {ruleValueLabel(r.value)}{" "}
                        <code className="text-muted-foreground text-xs">{r.code}</code>
                      </p>
                      <p className="text-muted-foreground text-xs">
                        Du {formatDate(r.valid_from)}
                        {r.valid_to ? ` au ${formatDate(r.valid_to)}` : ", sans date de fin"} ·
                        source : {r.source}
                        {r.verified_on ? ` · vérifiée le ${formatDate(r.verified_on)}` : ""}
                      </p>
                      {r.notes ? <p className="text-xs whitespace-pre-line">{r.notes}</p> : null}
                    </div>
                    {canRules && r.valid_to === null ? (
                      <EndRuleForm ruleId={r.id} today={today} />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {canRules ? <RuleForm today={today} /> : null}
          </CardContent>
        </Card>

        {canRates ? (
          <Card>
            <CardHeader>
              <CardTitle>Taux de change</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5">
              <p className="text-muted-foreground text-sm">
                Un taux enregistré n&apos;est plus modifiable : les montants convertis gardent le
                taux du jour de l&apos;opération.
              </p>
              {rates.length === 0 ? (
                <p className="text-sm">Aucun taux enregistré.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {rates.map((r) => (
                    <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>
                        1 {r.base_currency} = {r.rate} {r.quote_currency}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatDate(r.rate_date)} · {r.source}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {canAddRate ? <RateForm currencies={currencies} today={today} /> : null}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Devises</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5">
            <ul className="divide-y text-sm">
              {currencies.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium">{c.code}</span> · {c.name} · {c.decimals} décimale
                    {c.decimals > 1 ? "s" : ""}
                    {c.isSaleCurrency ? " · devise de vente" : ""}
                    {c.isActive ? "" : " · désactivée"}
                  </span>
                  {canCurrencies && !c.isSaleCurrency ? (
                    <CurrencyToggle code={c.code} active={c.isActive} />
                  ) : null}
                </li>
              ))}
            </ul>
            {canCurrencies ? <CurrencyForm /> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pays d&apos;origine</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5">
            {WORLD_REGIONS.map((region) => {
              const list = countries.filter((c) => c.region === region);
              if (list.length === 0) return null;
              return (
                <div key={region} className="grid gap-1">
                  <h3 className="text-sm font-semibold">{worldRegionLabels[region]}</h3>
                  <ul className="flex flex-wrap gap-2 text-sm">
                    {list.map((c) => (
                      <li
                        key={c.code}
                        className={`flex items-center gap-1 rounded-md border px-2 py-1 ${c.isActive ? "" : "opacity-60"}`}
                      >
                        {c.label}
                        {canRules ? <CountryToggle code={c.code} active={c.isActive} /> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {canRules ? <CountryForm /> : null}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
