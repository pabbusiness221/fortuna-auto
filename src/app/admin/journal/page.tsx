import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  ACTIVITY_ACTIONS,
  ACTIVITY_TABLES,
  activityActionLabels,
  activityTableLabels,
  changedFields,
  tableLabel,
} from "@/features/activity/labels";
import { ACTIVITY_PAGE_SIZE, listActivity } from "@/features/activity/queries";
import { ROLE_LABELS, isRole } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { activityListSchema } from "@/schemas/activity";
import { formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Journal d'activité" };

/** Au plus ce nombre de champs détaillés par ligne ; le reste est résumé. */
const MAX_FIELDS = 8;

/**
 * Journal d'activité (FA-135, FA-182) : écrit par les triggers de la base, en lecture seule
 * pour le Super administrateur. Aucune ligne ne peut être modifiée ni supprimée.
 */
export default async function ActivityPage({ searchParams }: PageProps<"/admin/journal">) {
  await requirePermission("/admin/journal", "administration", "full");
  const filters = activityListSchema.parse(await searchParams);
  const { rows, total, actors } = await listActivity(filters);
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Journal d'activité"
        description={`${total} opération${total > 1 ? "s" : ""} enregistrée${total > 1 ? "s" : ""} automatiquement par la base. Aucune ligne n'est modifiable.`}
      />

      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <label htmlFor="table" className="text-xs font-medium">
            Module
          </label>
          <NativeSelect id="table" name="table" defaultValue={filters.table ?? ""} className="w-56">
            <option value="">Tous les modules</option>
            {ACTIVITY_TABLES.map((t) => (
              <option key={t} value={t}>
                {activityTableLabels[t]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1">
          <label htmlFor="action" className="text-xs font-medium">
            Opération
          </label>
          <NativeSelect
            id="action"
            name="action"
            defaultValue={filters.action ?? ""}
            className="w-44"
          >
            <option value="">Toutes</option>
            {ACTIVITY_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {activityActionLabels[a]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1">
          <label htmlFor="du" className="text-xs font-medium">
            Du
          </label>
          <Input id="du" name="du" type="date" defaultValue={filters.du} className="w-40" />
        </div>
        <div className="grid gap-1">
          <label htmlFor="au" className="text-xs font-medium">
            Au
          </label>
          <Input id="au" name="au" type="date" defaultValue={filters.au} className="w-40" />
        </div>
        <div className="grid gap-1">
          <label htmlFor="ligne" className="text-xs font-medium">
            Identifiant de la ligne
          </label>
          <Input id="ligne" name="ligne" defaultValue={filters.ligne} className="w-72" />
        </div>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/admin/journal">Réinitialiser</Link>
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border bg-white p-4 text-sm">
          Aucune opération sur cette sélection.
        </p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => {
            const changes = r.action === "UPDATE" ? changedFields(r.old_data, r.new_data) : [];
            const actor = r.actor_id ? (actors.get(r.actor_id) ?? "Compte inconnu") : "Système";
            const role = isRole(r.actor_role) ? ROLE_LABELS[r.actor_role] : r.db_role;
            return (
              <li key={r.id} className="rounded-xl border bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={r.action === "DELETE" ? "destructive" : "secondary"}>
                    {activityActionLabels[r.action]}
                  </Badge>
                  <span className="font-semibold">{tableLabel(r.table_name)}</span>
                  {r.record_id ? (
                    <Link
                      href={`/admin/journal?table=${r.table_name}&ligne=${encodeURIComponent(r.record_id)}`}
                      className="text-muted-foreground font-mono text-xs underline underline-offset-4"
                      title="Historique de cette ligne"
                    >
                      {r.record_id}
                    </Link>
                  ) : null}
                </div>
                <p className="text-muted-foreground mt-1 text-xs">
                  {formatDateTime(r.occurred_at)} · {actor} ({role})
                </p>
                {changes.length > 0 ? (
                  <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-[12rem_1fr]">
                    {changes.slice(0, MAX_FIELDS).map((c) => (
                      <div key={c.field} className="contents">
                        <dt className="font-mono">{c.field}</dt>
                        <dd className="min-w-0 break-words">
                          <span className="text-muted-foreground line-through">{c.before}</span>
                          {" → "}
                          <span>{c.after}</span>
                        </dd>
                      </div>
                    ))}
                    {changes.length > MAX_FIELDS ? (
                      <p className="text-muted-foreground sm:col-span-2">
                        + {changes.length - MAX_FIELDS} autre(s) champ(s) modifié(s)
                      </p>
                    ) : null}
                  </dl>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <ListPagination
        basePath="/admin/journal"
        params={filters}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
