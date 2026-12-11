import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { PartForm } from "@/components/admin/parts/part-form";
import { PartImageManager } from "@/components/admin/parts/part-image-manager";
import { PartStatusPanel } from "@/components/admin/parts/part-status-panel";
import { FormMessage } from "@/components/forms/form-field";
import { PartAvailabilityBadge } from "@/components/parts/part-availability-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PublicationStatusBadge } from "@/components/vehicles/publication-status-badge";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { getPartReferenceData, getSparePart } from "@/features/parts/admin-queries";
import { partToFormValues } from "@/features/parts/form-values";
import { partAvailability } from "@/features/parts/labels";
import { partReservationStatusLabels } from "@/features/parts/reservation-labels";

import { listOpenReservationsForPart } from "@/features/parts/reservation-queries";

import { partPath } from "@/features/parts/url";

export const metadata: Metadata = { title: "Fiche pièce" };

/** FA-255 : fiche d'une pièce détachée dans l'administration. */
export default async function SparePartPage({
  params,
  searchParams,
}: PageProps<"/admin/pieces/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/pieces/${id}`, "vehicles", "read");
  if (!z.uuid().safeParse(id).success) notFound();

  const [details, reference, query] = await Promise.all([
    getSparePart(id),
    getPartReferenceData(),
    searchParams,
  ]);
  if (!details) notFound();
  const { part, images } = details;

  const archived = part.publication_status === "archived";
  const canManage = can(user.role, "vehicles", "full");
  const canEdit = canManage && !archived;
  // Réservations ouvertes (FA-256), pour les rôles qui ont accès aux réservations.
  const reservations = can(user.role, "reservations", "read")
    ? await listOpenReservationsForPart(part.id)
    : null;

  return (
    <>
      <Link
        href="/admin/pieces"
        className="text-muted-foreground mb-4 inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Pièces détachées
      </Link>
      <header className="mb-6">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{part.name}</h1>
        <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-sm">
          <span>{part.reference}</span>
          <PublicationStatusBadge status={part.publication_status} />
          <PartAvailabilityBadge
            availability={partAvailability(part.stock_quantity, part.orderable_when_out_of_stock)}
          />
          <span>Stock : {part.stock_quantity}</span>
          {part.publication_status === "published" ? (
            <Link
              href={partPath(part)}
              target="_blank"
              className="inline-flex items-center gap-1 underline underline-offset-4"
            >
              Voir sur le site <ExternalLink aria-hidden="true" className="size-3" />
            </Link>
          ) : null}
        </p>
      </header>

      {query.cree ? (
        <div className="mb-6">
          <FormMessage tone="success">
            Pièce créée en brouillon. Ajoutez maintenant les photos.
          </FormMessage>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="grid min-w-0 gap-6">
          <Section title={`Photos (${images.length})`}>
            <PartImageManager partId={part.id} images={images} readOnly={!canEdit} />
          </Section>
          <Section title="Fiche">
            <PartForm
              partId={part.id}
              defaultValues={partToFormValues(part)}
              categories={reference.categories}
              brands={reference.brands}
              readOnly={!canEdit}
            />
          </Section>
        </div>
        <aside className="grid content-start gap-6">
          {reservations ? (
            <Section title={`Réservations en cours (${reservations.length})`}>
              {reservations.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucune réservation en cours.</p>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {reservations.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/admin/reservations-pieces/${r.id}`}
                        className="underline underline-offset-4"
                      >
                        {r.reference}
                      </Link>{" "}
                      · {r.quantity} · {partReservationStatusLabels[r.status]}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-muted-foreground mt-3 text-xs">
                Le stock affiché tient déjà compte des réservations confirmées.
              </p>
            </Section>
          ) : null}
          {canManage ? (
            <Section title="Publication">
              <PartStatusPanel
                partId={part.id}
                publication={part.publication_status}
                imageCount={images.length}
                canDelete={can(user.role, "administration", "full")}
              />
            </Section>
          ) : null}
        </aside>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
