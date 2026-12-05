import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { IssuedDocument } from "@/components/documents/issued-document";
import { PrintButton } from "@/components/documents/print-button";
import { requireCustomer } from "@/features/auth/session";
import { getDocument } from "@/features/documents/queries";

export const metadata: Metadata = { title: "Mon document" };

/** FA-200 : confirmation, reçu ou facture du client, imprimable ou enregistrable en PDF. */
export default function MyDocumentPage({ params }: PageProps<"/compte/documents/[id]">) {
  return (
    <Suspense fallback={<div className="bg-muted h-[60vh] animate-pulse rounded-2xl" />}>
      <DocumentContent params={params} />
    </Suspense>
  );
}

async function DocumentContent({ params }: Pick<PageProps<"/compte/documents/[id]">, "params">) {
  const { id } = await params;
  await requireCustomer(`/compte/documents/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  // RLS : le client ne lit que les documents de ses réservations, paiements et achats.
  const document = await getDocument(id);
  if (!document) notFound();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/compte" className="text-sm underline underline-offset-4">
          ← Mon espace
        </Link>
        <PrintButton />
      </div>
      <IssuedDocument document={document} />
    </div>
  );
}
