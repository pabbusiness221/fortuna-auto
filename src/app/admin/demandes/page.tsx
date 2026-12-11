import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { MessageActions } from "@/components/admin/messages/message-actions";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { MESSAGES_PAGE_SIZE, listInbox } from "@/features/messages/queries";
import { formatDateTime } from "@/utils/dates";
import { telLink, whatsappLink } from "@/utils/phone";

export const metadata: Metadata = { title: "Demandes du site" };

/**
 * FA-111 : demandes reçues par le formulaire de contact, à traiter puis à archiver. FA-254 :
 * demandes de pièces détachées, signalées par un badge et filtrables (`?type=pieces`).
 */
export default async function InboxPage({ searchParams }: PageProps<"/admin/demandes">) {
  const user = await requirePermission("/admin/demandes", "customers", "read");
  const query = await searchParams;
  const handled = query.traitees === "1";
  const partsOnly = query.type === "pieces";
  const rawPage =
    typeof query.page === "string" && /^\d{1,4}$/.test(query.page) ? Number(query.page) : 1;
  const page = Math.max(1, rawPage);
  const { rows, total } = await listInbox({
    handled,
    page,
    kind: partsOnly ? "parts" : undefined,
  });
  const pages = Math.max(1, Math.ceil(total / MESSAGES_PAGE_SIZE));
  const canEdit = can(user.role, "customers", "full");

  return (
    <>
      <PageHeader
        title="Demandes du site"
        description={`${total} demande${total > 1 ? "s" : ""}${partsOnly ? " de pièce" : ""} ${handled ? "traitée" : "à traiter"}${total > 1 ? "s" : ""}`}
      />
      <nav aria-label="Filtrer les demandes" className="mb-6 flex gap-4 text-sm">
        <Link
          href={partsOnly ? "/admin/demandes?type=pieces" : "/admin/demandes"}
          aria-current={handled ? undefined : "page"}
          className={handled ? "underline underline-offset-4" : "font-semibold"}
        >
          À traiter
        </Link>
        <Link
          href={`/admin/demandes?traitees=1${partsOnly ? "&type=pieces" : ""}`}
          aria-current={handled ? "page" : undefined}
          className={handled ? "font-semibold" : "underline underline-offset-4"}
        >
          Traitées
        </Link>
      </nav>
      <nav aria-label="Filtrer par type" className="-mt-3 mb-6 flex gap-4 text-sm">
        <Link
          href={handled ? "/admin/demandes?traitees=1" : "/admin/demandes"}
          aria-current={partsOnly ? undefined : "page"}
          className={partsOnly ? "underline underline-offset-4" : "font-semibold"}
        >
          Tous les types
        </Link>
        <Link
          href={`/admin/demandes?type=pieces${handled ? "&traitees=1" : ""}`}
          aria-current={partsOnly ? "page" : undefined}
          className={partsOnly ? "font-semibold" : "underline underline-offset-4"}
        >
          Pièces détachées
        </Link>
      </nav>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {handled ? "Aucune demande traitée." : "Aucune demande en attente."}
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {rows.map((m) => (
            <li key={m.id}>
              <Card>
                <CardContent className="grid gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {m.sender_name ?? "Expéditeur inconnu"}
                      {m.kind === "parts" ? (
                        <Badge variant="secondary">Pièce détachée</Badge>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground text-xs">{formatDateTime(m.created_at)}</p>
                  </div>
                  <p className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
                    {m.sender_phone_e164 ? (
                      <>
                        <a href={telLink(m.sender_phone_e164)} className="underline">
                          {m.sender_phone_e164}
                        </a>
                        <a
                          href={whatsappLink(m.sender_phone_e164)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          WhatsApp
                        </a>
                      </>
                    ) : null}
                    {m.sender_email ? (
                      <a href={`mailto:${m.sender_email}`} className="underline">
                        {m.sender_email}
                      </a>
                    ) : null}
                  </p>
                  {m.subject ? <p className="font-medium">{m.subject}</p> : null}
                  <p className="text-sm whitespace-pre-line">{m.body}</p>
                  {m.customer ? (
                    <p className="text-sm">
                      Fiche client :{" "}
                      <Link
                        href={`/admin/clients/${m.customer.id}`}
                        className="underline underline-offset-4"
                      >
                        {m.customer.reference} · {m.customer.first_name} {m.customer.last_name}
                      </Link>
                    </p>
                  ) : null}
                  {canEdit ? (
                    <MessageActions
                      messageId={m.id}
                      handled={handled}
                      linked={m.customer !== null}
                    />
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <ListPagination
        basePath="/admin/demandes"
        params={{ traitees: handled ? "1" : undefined, type: partsOnly ? "pieces" : undefined }}
        page={page}
        pages={pages}
      />
    </>
  );
}
