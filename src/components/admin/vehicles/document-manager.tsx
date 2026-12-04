"use client";

import { FileText, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { FormField, FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  deleteVehicleDocument,
  setDocumentPublic,
  uploadVehicleDocument,
} from "@/features/vehicles/actions";
import {
  COST_DOCUMENT_TYPES,
  VEHICLE_DOCUMENT_TYPES,
  vehicleDocumentTypeLabels,
  type VehicleDocumentType,
} from "@/features/vehicles/documents";
import type { VehicleDocumentRow } from "@/features/vehicles/queries";

const dateFormat = new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium" });

/** FA-059 : documents d'un véhicule, internes par défaut ; publiables sur la fiche publique. */
export function DocumentManager({
  vehicleId,
  documents,
  readOnly,
  canSeeCosts,
}: {
  vehicleId: string;
  documents: VehicleDocumentRow[];
  readOnly: boolean;
  canSeeCosts: boolean;
}) {
  const { feedback, pending, run } = useActionFeedback();
  const form = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<VehicleDocumentType>("registration");
  const costDocument = COST_DOCUMENT_TYPES.includes(type);
  const types = VEHICLE_DOCUMENT_TYPES.filter(
    (t) => canSeeCosts || !COST_DOCUMENT_TYPES.includes(t),
  );

  return (
    <div className="grid gap-5">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      {documents.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucun document.</p>
      ) : (
        <ul className="divide-border grid divide-y rounded-lg border bg-white">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 p-3">
              <FileText aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <a
                  href={`/admin/vehicules/documents/${d.id}`}
                  target="_blank"
                  rel="noopener"
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {d.title}
                </a>
                <p className="text-muted-foreground text-xs">
                  {vehicleDocumentTypeLabels[d.document_type]} ·{" "}
                  {dateFormat.format(new Date(d.created_at))}
                </p>
              </div>
              <Badge variant={d.is_public ? "default" : "outline"}>
                {d.is_public ? "Publiable" : "Interne"}
              </Badge>
              {readOnly ? null : (
                <div className="flex gap-1">
                  {!COST_DOCUMENT_TYPES.includes(d.document_type) ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={pending}
                      onClick={() =>
                        run(() => setDocumentPublic({ documentId: d.id, isPublic: !d.is_public }))
                      }
                    >
                      {d.is_public ? "Rendre interne" : "Rendre publiable"}
                    </Button>
                  ) : null}
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="text-destructive"
                    aria-label={`Supprimer ${d.title}`}
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm("Supprimer ce document ?"))
                        run(() => deleteVehicleDocument(d.id));
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {readOnly ? null : (
        <form
          ref={form}
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            data.set("vehicleId", vehicleId);
            data.set("isPublic", data.get("isPublic") === "on" ? "true" : "false");
            run(
              () => uploadVehicleDocument(data),
              () => form.current?.reset(),
            );
          }}
        >
          <FormField id="doc-title" label="Titre">
            <Input id="doc-title" name="title" required minLength={2} maxLength={120} />
          </FormField>
          <FormField id="doc-type" label="Type">
            <NativeSelect
              id="doc-type"
              name="documentType"
              value={type}
              onChange={(e) => setType(e.target.value as VehicleDocumentType)}
            >
              {types.map((t) => (
                <option key={t} value={t}>
                  {vehicleDocumentTypeLabels[t]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="doc-file" label="Fichier (PDF, JPEG ou PNG, 4 Mo max.)">
            <Input
              id="doc-file"
              name="file"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              required
            />
          </FormField>
          <label className="flex items-center gap-2 self-end pb-3 text-sm">
            <input type="checkbox" name="isPublic" disabled={costDocument} className="size-4" />
            Publiable sur la fiche publique
          </label>
          <Button
            type="submit"
            variant="secondary"
            disabled={pending}
            className="justify-self-start"
          >
            {pending ? "Envoi…" : "Ajouter le document"}
          </Button>
        </form>
      )}
    </div>
  );
}
