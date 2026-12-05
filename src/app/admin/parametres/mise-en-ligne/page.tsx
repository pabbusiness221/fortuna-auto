import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { getLaunchData } from "@/features/launch/queries";
import {
  evaluateReadiness,
  readServerConfig,
  summarizeReadiness,
  type CheckStatus,
} from "@/features/launch/readiness";

export const metadata: Metadata = { title: "Mise en ligne" };

/** Icône + libellé : l'état ne repose jamais sur la seule couleur. */
const STATUS: Record<CheckStatus, { label: string; icon: typeof CircleCheck; className: string }> =
  {
    ok: { label: "Prêt", icon: CircleCheck, className: "text-emerald-700" },
    missing: { label: "Bloquant", icon: CircleAlert, className: "text-red-700" },
    warning: { label: "Recommandé", icon: TriangleAlert, className: "text-amber-700" },
    manual: { label: "À vérifier", icon: CircleDashed, className: "text-muted-foreground" },
  };

/** Contrôle de préparation à la mise en ligne (FA-174, FA-175) : Super administrateur. */
export default async function LaunchReadinessPage() {
  await requirePermission("/admin/parametres/mise-en-ligne", "administration", "full");
  const data = await getLaunchData();
  if (!data) {
    return (
      <>
        <PageHeader title="Mise en ligne" />
        <p role="alert" className="text-sm">
          Paramètres indisponibles. Réessayez dans un instant.
        </p>
      </>
    );
  }
  const groups = evaluateReadiness(data, readServerConfig(process.env));
  const summary = summarizeReadiness(groups);

  return (
    <>
      <PageHeader
        title="Mise en ligne"
        description="Ce qu'il reste à renseigner ou à vérifier avant d'ouvrir le site au public."
      />
      <p
        role="status"
        className={`mb-6 rounded-xl border p-4 text-sm font-medium ${
          summary.ready ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50"
        }`}
      >
        {summary.ready
          ? "Aucun point bloquant dans l'application."
          : `${summary.blocking} point(s) bloquant(s) à régler avant la mise en ligne.`}{" "}
        {summary.warnings} recommandation(s), {summary.manual} vérification(s) hors de
        l&apos;application.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        {groups.map((group) => (
          <Card key={group.title}>
            <CardHeader>
              <CardTitle>{group.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {group.checks.map((check) => {
                  const status = STATUS[check.status];
                  const Icon = status.icon;
                  return (
                    <li key={check.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${status.className}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          {check.label}{" "}
                          <span className={`text-xs font-medium ${status.className}`}>
                            · {status.label}
                          </span>
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {check.hint} <span className="whitespace-nowrap">({check.tickets})</span>
                        </p>
                        {check.href && check.status !== "ok" ? (
                          <Link
                            href={check.href}
                            className="text-brand-gold-deep mt-1 inline-block text-xs font-semibold underline-offset-4 hover:underline"
                          >
                            Corriger
                          </Link>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
