import type { Metadata } from "next";
import Link from "next/link";

import { ListPagination } from "@/components/admin/list-pagination";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { requirePermission } from "@/features/auth/session";
import { DOCUMENT_KINDS, documentKindLabels } from "@/features/documents/labels";
import { DOCUMENTS_PAGE_SIZE, isDocumentKind, listDocuments } from "@/features/documents/queries";
import { formatPaymentAmount } from "@/features/payments/format";
import { formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Documents commerciaux" };

/** FA-122, FA-206 : registre des documents émis, numérotés en continu par type et par année. */
export default async function DocumentsPage({ searchParams }: PageProps<"/admin/documents">) {
  await requirePermission("/admin/documents", "sales", "read");
  const params = await searchParams;
  const kind = isDocumentKind(params.type) ? params.type : undefined;
  const page =
    typeof params.page === "string" && /^\d{1,4}$/.test(params.page) && Number(params.page) > 0
      ? Number(params.page)
      : 1;
  const { rows, total } = await listDocuments({ kind, page });
  const pages = Math.max(1, Math.ceil(total / DOCUMENTS_PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Documents commerciaux"
        description={`${total} document${total > 1 ? "s" : ""} émis · les numéros sont définitifs et continus.`}
      />
      <form method="get" className="mb-6 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="type">
          Type de document
        </label>
        <NativeSelect id="type" name="type" defaultValue={kind ?? ""} className="w-64">
          <option value="">Type : tous</option>
          {DOCUMENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {documentKindLabels[k]}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrer
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            Aucun document émis. Les reçus s&apos;émettent depuis un paiement confirmé, les factures
            depuis une vente finalisée.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {rows.map((d) => (
            <li key={d.id}>
              <Link
                href={`/admin/documents/${d.id}`}
                className="hover:border-brand-gold focus-visible:ring-ring/50 grid gap-1 rounded-xl border bg-white p-4 outline-none focus-visible:ring-[3px] sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <p className="font-semibold">
                  {d.number} · {documentKindLabels[d.kind]}
                </p>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {formatPaymentAmount(d.total_minor, d.currency_code)} ·{" "}
                  {formatDateTime(d.issued_at)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ListPagination
        basePath="/admin/documents"
        params={{ type: kind }}
        page={page}
        pages={pages}
      />
    </>
  );
}
