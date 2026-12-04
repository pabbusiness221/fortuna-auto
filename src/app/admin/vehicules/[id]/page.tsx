import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { DocumentManager } from "@/components/admin/vehicles/document-manager";
import { ImageManager } from "@/components/admin/vehicles/image-manager";
import { PrivateForm } from "@/components/admin/vehicles/private-form";
import { StatusPanel } from "@/components/admin/vehicles/status-panel";
import { VehicleForm } from "@/components/admin/vehicles/vehicle-form";
import { VehicleHistory } from "@/components/admin/vehicles/vehicle-history";
import { FormMessage } from "@/components/forms/form-field";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CommercialStatusBadge } from "@/components/vehicles/commercial-status-badge";
import { PublicationStatusBadge } from "@/components/vehicles/publication-status-badge";
import { can, canSeeCosts } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { privateToFormValues, vehicleToFormValues } from "@/features/vehicles/form-values";
import { getReferenceData, getVehicle } from "@/features/vehicles/queries";

export const metadata: Metadata = { title: "Fiche véhicule" };

/** FA-055 à FA-066 : fiche complète d'un véhicule dans l'administration. */
export default async function VehiclePage({
  params,
  searchParams,
}: PageProps<"/admin/vehicules/[id]">) {
  const { id } = await params;
  const user = await requirePermission(`/admin/vehicules/${id}`, "vehicles", "read");
  if (!z.uuid().safeParse(id).success) notFound();

  const [details, reference, query] = await Promise.all([
    getVehicle(id),
    getReferenceData(false),
    searchParams,
  ]);
  if (!details) notFound();
  const { vehicle, images, documents, history } = details;

  const archived = vehicle.publication_status === "archived";
  const canEdit = can(user.role, "vehicles", "full") && !archived;
  const showCosts = canSeeCosts(user.role) && details.private !== null;
  const brand = reference.brands.find((b) => b.id === vehicle.brand_id);
  const model = brand?.models.find((m) => m.id === vehicle.model_id);
  // Une marque ou un modèle désactivé reste affiché pour le véhicule qui l'utilise.
  const brands = reference.brands
    .filter((b) => b.is_active || b.id === vehicle.brand_id)
    .map((b) => ({
      ...b,
      models: b.models.filter((m) => m.is_active || m.id === vehicle.model_id),
    }));

  return (
    <>
      <Link
        href="/admin/vehicules"
        className="text-muted-foreground mb-4 inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Véhicules
      </Link>
      <header className="mb-6">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">
          {brand?.name} {model?.name} {vehicle.version ?? ""}
        </h1>
        <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-sm">
          <span>{vehicle.reference}</span>
          <PublicationStatusBadge status={vehicle.publication_status} />
          <CommercialStatusBadge status={vehicle.commercial_status} />
        </p>
      </header>

      {query.cree ? (
        <div className="mb-6">
          <FormMessage tone="success">
            Véhicule créé en brouillon. Ajoutez maintenant les photos.
          </FormMessage>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="grid min-w-0 gap-6">
          <Section title={`Photos (${images.length})`}>
            <ImageManager vehicleId={vehicle.id} images={images} readOnly={!canEdit} />
          </Section>
          <Section title="Fiche">
            <VehicleForm
              vehicleId={vehicle.id}
              defaultValues={vehicleToFormValues(vehicle)}
              brands={brands}
              categories={reference.categories}
              readOnly={!canEdit}
            />
          </Section>
          <Section title={`Documents (${documents.length})`}>
            <DocumentManager
              vehicleId={vehicle.id}
              documents={documents}
              readOnly={!canEdit}
              canSeeCosts={canSeeCosts(user.role)}
            />
          </Section>
        </div>

        <aside className="grid content-start gap-6">
          {can(user.role, "vehicles", "full") ? (
            <Section title="États">
              <StatusPanel
                vehicleId={vehicle.id}
                publication={vehicle.publication_status}
                commercial={vehicle.commercial_status}
                featured={vehicle.is_featured}
                imageCount={images.length}
                canDelete={can(user.role, "administration", "full")}
              />
            </Section>
          ) : null}
          {showCosts ? (
            <Section title="Données internes">
              <PrivateForm
                vehicleId={vehicle.id}
                defaultValues={privateToFormValues(details.private!)}
                canEditCosts={can(user.role, "vehicle_costs", "full")}
                readOnly={archived}
              />
            </Section>
          ) : null}
          <Section title="Historique">
            <VehicleHistory history={history} />
          </Section>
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
