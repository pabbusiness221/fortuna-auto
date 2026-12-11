"use client";

import { ArrowDown, ArrowUp, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

import { FormMessage } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  deletePartImage,
  movePartImage,
  updatePartImageAlt,
  uploadPartImage,
} from "@/features/parts/admin-actions";
import type { SparePartImageRow } from "@/features/parts/admin-queries";
import { partImageUrl } from "@/features/parts/images";
import { compressImage } from "@/features/vehicles/compress-image";

const ACCEPTED = "image/jpeg,image/png,image/webp,image/heic,image/heif";

/** FA-255 : photos d'une pièce ; la première sert de couverture dans le catalogue. */
export function PartImageManager({
  partId,
  images,
  readOnly,
}: {
  partId: string;
  images: SparePartImageRow[];
  readOnly: boolean;
}) {
  const { feedback, pending, run, setFeedback } = useActionFeedback();
  const [progress, setProgress] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList) {
    setFeedback(null);
    const list = Array.from(files);
    let failed = 0;
    for (const [index, file] of list.entries()) {
      setProgress(`Envoi ${index + 1} / ${list.length}…`);
      try {
        const data = new FormData();
        data.set("partId", partId);
        data.set("file", await compressImage(file), "photo.webp");
        const res = await uploadPartImage(data);
        if (!res.ok) {
          failed++;
          setFeedback({ tone: "error", text: `${file.name} : ${res.error}` });
        }
      } catch {
        failed++;
        setFeedback({
          tone: "error",
          text: `${file.name} : format non pris en charge par ce navigateur.`,
        });
      }
    }
    setProgress(null);
    if (input.current) input.current.value = "";
    if (!failed) {
      setFeedback({
        tone: "success",
        text: `${list.length} photo${list.length > 1 ? "s" : ""} ajoutée${list.length > 1 ? "s" : ""}.`,
      });
    }
  }

  return (
    <div className="grid gap-4">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}

      {readOnly ? null : (
        <div className="grid gap-2">
          <label htmlFor="photos-piece" className="text-sm font-medium">
            Ajouter des photos
          </label>
          <Input
            ref={input}
            id="photos-piece"
            type="file"
            accept={ACCEPTED}
            multiple
            disabled={pending || progress !== null}
            onChange={(e) => e.target.files?.length && void upload(e.target.files)}
            aria-describedby="photos-piece-aide"
          />
          <p id="photos-piece-aide" className="text-muted-foreground text-xs">
            JPEG, PNG ou WebP. Les photos sont réduites et leurs métadonnées (dont la position GPS)
            supprimées avant l&apos;envoi. La première photo sert de couverture.
          </p>
          {progress ? (
            <p role="status" className="text-sm">
              {progress}
            </p>
          ) : null}
        </div>
      )}

      {images.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucune photo pour le moment.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((image, index) => (
            <li key={image.id} className="grid gap-2 rounded-lg border bg-white p-2">
              <div className="relative">
                <Image
                  src={partImageUrl(image.storage_path)}
                  alt={image.alt_text ?? ""}
                  width={400}
                  height={300}
                  unoptimized
                  className="bg-muted aspect-[4/3] w-full rounded-md object-cover"
                />
                {index === 0 ? (
                  <span className="bg-brand-black absolute top-2 left-2 rounded px-2 py-0.5 text-xs text-white">
                    Couverture
                  </span>
                ) : null}
              </div>
              {readOnly ? null : (
                <>
                  <AltTextField imageId={image.id} initial={image.alt_text ?? ""} />
                  <div className="flex flex-wrap gap-1">
                    {index > 0 ? (
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          run(() => movePartImage({ imageId: image.id, direction: "first" }))
                        }
                      >
                        <Star aria-hidden="true" /> Couverture
                      </Button>
                    ) : null}
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      disabled={pending || index === 0}
                      aria-label="Monter"
                      onClick={() =>
                        run(() => movePartImage({ imageId: image.id, direction: "up" }))
                      }
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      disabled={pending || index === images.length - 1}
                      aria-label="Descendre"
                      onClick={() =>
                        run(() => movePartImage({ imageId: image.id, direction: "down" }))
                      }
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="text-destructive ml-auto"
                      disabled={pending}
                      aria-label="Supprimer la photo"
                      onClick={() => {
                        if (window.confirm("Supprimer cette photo ?"))
                          run(() => deletePartImage(image.id));
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AltTextField({ imageId, initial }: { imageId: string; initial: string }) {
  const { feedback, pending, run } = useActionFeedback();
  const [value, setValue] = useState(initial);
  const id = `alt-piece-${imageId}`;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium">
        Description de la photo
      </label>
      <div className="flex gap-1">
        <Input
          id={id}
          value={value}
          maxLength={160}
          placeholder="Ex. vue de face"
          className="h-8"
          onChange={(e) => setValue(e.target.value)}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={pending || value === initial}
          onClick={() => run(() => updatePartImageAlt({ imageId, altText: value }))}
        >
          OK
        </Button>
      </div>
      {feedback?.tone === "error" ? (
        <p role="alert" className="text-destructive text-xs">
          {feedback.text}
        </p>
      ) : null}
    </div>
  );
}
