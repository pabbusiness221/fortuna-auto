import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { IssuedDocument } from "@/components/documents/issued-document";
import { PrintButton } from "@/components/documents/print-button";
import { requirePermission } from "@/features/auth/session";
import { getDocument } from "@/features/documents/queries";

export const metadata: Metadata = { title: "Document commercial" };

/** Document émis, imprimable ou enregistrable en PDF depuis le navigateur. */
export default async function DocumentPage({ params }: PageProps<"/admin/documents/[id]">) {
  const { id } = await params;
  await requirePermission(`/admin/documents/${id}`, "sales", "read");
  if (!z.uuid().safeParse(id).success) notFound();
  const document = await getDocument(id);
  if (!document) notFound();

  const back = document.sale_id
    ? { href: `/admin/ventes/${document.sale_id}`, label: "Vente" }
    : document.payment_id
      ? { href: `/admin/paiements/${document.payment_id}`, label: "Paiement" }
      : { href: `/admin/reservations/${document.reservation_id}`, label: "Réservation" };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/admin/documents" className="underline underline-offset-4">
            ← Documents
          </Link>
          <Link href={back.href} className="underline underline-offset-4">
            {back.label} {document.snapshot.operation_reference}
          </Link>
        </div>
        <PrintButton />
      </div>
      <IssuedDocument document={document} />
    </div>
  );
}
