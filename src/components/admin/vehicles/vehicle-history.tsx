import type { VehicleHistoryRow } from "@/features/vehicles/queries";
import {
  commercialStatusLabels,
  publicationStatusLabels,
  type CommercialStatus,
  type PublicationStatus,
} from "@/features/vehicles/status";

const dateFormat = new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeStyle: "short" });

/** Libellés des champs modifiés (colonnes de public.vehicles). */
const FIELD_LABELS: Record<string, string> = {
  brand_id: "marque",
  model_id: "modèle",
  version: "version",
  year: "année",
  condition: "état",
  category_id: "catégorie",
  mileage_km: "kilométrage",
  fuel: "carburant",
  transmission: "transmission",
  engine_displacement_cc: "cylindrée",
  power_hp: "puissance",
  color: "couleur",
  seats: "places",
  doors: "portes",
  origin_country: "provenance",
  price_minor: "prix",
  currency_code: "devise",
  description: "description",
  video_url: "vidéo",
  is_featured: "vedette",
  deposit_override_minor: "acompte spécifique",
};

export function describeHistoryEvent(
  h: Pick<VehicleHistoryRow, "event" | "old_value" | "new_value" | "changed_fields">,
): string {
  switch (h.event) {
    case "created":
      return "Véhicule créé";
    case "publication":
      return `Publication : ${publicationStatusLabels[h.old_value as PublicationStatus] ?? h.old_value} → ${publicationStatusLabels[h.new_value as PublicationStatus] ?? h.new_value}`;
    case "commercial_status":
      return `Statut commercial : ${commercialStatusLabels[h.old_value as CommercialStatus] ?? h.old_value} → ${commercialStatusLabels[h.new_value as CommercialStatus] ?? h.new_value}`;
    case "updated":
      return `Modifié : ${(h.changed_fields ?? []).map((f) => FIELD_LABELS[f] ?? f).join(", ")}`;
  }
}

/** FA-066 : historique alimenté par trigger (non modifiable). */
export function VehicleHistory({ history }: { history: VehicleHistoryRow[] }) {
  if (history.length === 0)
    return <p className="text-muted-foreground text-sm">Aucun événement.</p>;
  return (
    <ol className="grid gap-3 border-l pl-4">
      {history.map((h) => (
        <li key={h.id} className="text-sm">
          <p>{describeHistoryEvent(h)}</p>
          <p className="text-muted-foreground text-xs">
            {dateFormat.format(new Date(h.changed_at))}
            {h.author ? ` · ${h.author}` : " · système"}
          </p>
        </li>
      ))}
    </ol>
  );
}
