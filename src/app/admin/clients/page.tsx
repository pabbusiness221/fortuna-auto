import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { CUSTOMERS_PAGE_SIZE, listCustomers } from "@/features/customers/queries";
import { customerListSchema, customerSourceLabels } from "@/schemas/customer";
import { formatDate } from "@/utils/dates";

export const metadata: Metadata = { title: "Clients" };

/** FA-107, FA-109 : liste des fiches actives et recherche (nom, téléphone, e-mail, référence). */
export default async function CustomersPage({ searchParams }: PageProps<"/admin/clients">) {
  const user = await requirePermission("/admin/clients", "customers", "read");
  const filters = customerListSchema.parse(await searchParams);
  const { rows, total } = await listCustomers(filters);
  const pages = Math.max(1, Math.ceil(total / CUSTOMERS_PAGE_SIZE));

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 [&>header]:mb-0">
        <PageHeader title="Clients" description={`${total} fiche${total > 1 ? "s" : ""}`} />
        {can(user.role, "customers", "full") ? (
          <Button asChild>
            <Link href="/admin/clients/nouveau">
              <Plus aria-hidden="true" /> Nouveau client
            </Link>
          </Button>
        ) : null}
      </div>

      <form method="get" className="mb-6 flex flex-wrap gap-2" role="search">
        <label className="sr-only" htmlFor="q">
          Rechercher un client
        </label>
        <Input
          id="q"
          name="q"
          defaultValue={filters.q}
          placeholder="Nom, téléphone, e-mail ou référence CLI-…"
          className="max-w-md"
        />
        <Button type="submit" variant="secondary">
          Rechercher
        </Button>
        {filters.q ? (
          <Button variant="ghost" asChild>
            <Link href="/admin/clients">Effacer</Link>
          </Button>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {filters.q ? "Aucun client ne correspond à cette recherche." : "Aucune fiche client."}
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((c) => (
            <li key={c.id}>
              <Link
                href={`/admin/clients/${c.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-1 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {c.first_name} {c.last_name}
                    {c.profile_id ? (
                      <span className="text-muted-foreground ml-2 text-xs font-normal">
                        compte client
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {c.reference} · {c.phone_e164}
                    {c.email ? ` · ${c.email}` : ""}
                  </p>
                </div>
                <p className="text-muted-foreground text-xs sm:text-right">
                  {customerSourceLabels[c.source]}
                  <br />
                  {formatDate(c.created_at)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/clients"
        params={filters}
        page={filters.page}
        pages={pages}
      />
    </>
  );
}
