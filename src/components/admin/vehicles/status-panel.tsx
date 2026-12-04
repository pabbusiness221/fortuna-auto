"use client";

import { Star } from "lucide-react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import {
  changeCommercialStatus,
  changePublication,
  deleteDraftVehicle,
  setFeatured,
} from "@/features/vehicles/actions";
import {
  COMMERCIAL_TRANSITIONS,
  PUBLICATION_TRANSITIONS,
  commercialStatusLabels,
  publicationActionLabels,
  type CommercialStatus,
  type PublicationStatus,
} from "@/features/vehicles/status";

type Props = {
  vehicleId: string;
  publication: PublicationStatus;
  commercial: CommercialStatus;
  featured: boolean;
  imageCount: number;
  canDelete: boolean;
};

/** FA-056, FA-063, FA-064, FA-065 : états du véhicule. Les transitions sont vérifiées en base. */
export function StatusPanel({
  vehicleId,
  publication,
  commercial,
  featured,
  imageCount,
  canDelete,
}: Props) {
  const { feedback, pending, run } = useActionFeedback();
  const publicationTargets = PUBLICATION_TRANSITIONS[publication];
  const commercialTargets = COMMERCIAL_TRANSITIONS[commercial];

  if (publication === "archived") {
    return (
      <p className="text-muted-foreground text-sm">
        Véhicule archivé : la fiche, les photos et les documents sont figés et l&apos;annonce
        n&apos;est plus visible.
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      <div className="grid gap-2">
        <p className="text-sm font-medium">Publication</p>
        {publication !== "published" && imageCount === 0 ? (
          <p className="text-xs text-amber-800">
            Conseil : ajoutez au moins une photo avant de publier.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {publicationTargets.map((target) => (
            <Button
              key={target}
              type="button"
              size="sm"
              variant={target === "archived" ? "outline" : "default"}
              disabled={pending}
              onClick={() => {
                if (
                  target === "archived" &&
                  !window.confirm(
                    "Archiver ce véhicule ? L'archivage est définitif : la fiche ne sera plus modifiable.",
                  )
                ) {
                  return;
                }
                run(() => changePublication({ vehicleId, status: target }));
              }}
            >
              {publicationActionLabels[target]}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <label htmlFor="commercial-status" className="text-sm font-medium">
          Statut commercial : {commercialStatusLabels[commercial]}
        </label>
        {commercialTargets.length ? (
          <NativeSelect
            id="commercial-status"
            value=""
            disabled={pending}
            onChange={(e) => {
              const status = e.target.value;
              if (status) run(() => changeCommercialStatus({ vehicleId, status }));
            }}
          >
            <option value="">Passer à…</option>
            {commercialTargets.map((s) => (
              <option key={s} value={s}>
                {commercialStatusLabels[s]}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <p className="text-muted-foreground text-xs">Statut final.</p>
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={pending}
        aria-pressed={featured}
        onClick={() => run(() => setFeatured({ vehicleId, featured: !featured }))}
      >
        <Star aria-hidden="true" className={featured ? "fill-brand-gold text-brand-gold" : ""} />
        {featured ? "Retirer des vedettes" : "Mettre en vedette"}
      </Button>

      {canDelete && publication === "draft" ? (
        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="justify-self-start"
          disabled={pending}
          onClick={() => {
            if (
              window.confirm("Supprimer définitivement ce brouillon, ses photos et ses documents ?")
            ) {
              run(() => deleteDraftVehicle(vehicleId));
            }
          }}
        >
          Supprimer le brouillon
        </Button>
      ) : null}
    </div>
  );
}
