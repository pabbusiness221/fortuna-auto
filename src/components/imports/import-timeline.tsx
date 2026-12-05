import { Check } from "lucide-react";

import {
  IMPORT_STEPS,
  importStatusLabels,
  stepIndex,
  type ImportStatus,
} from "@/features/imports/labels";
import { formatDateTime } from "@/utils/dates";

/**
 * Suivi des 13 étapes d'un dossier (section 4.7) : étapes franchies datées, étape en cours,
 * étapes à venir. Les étapes sautées restent grisées.
 */
export function ImportTimeline({
  status,
  history,
}: {
  status: ImportStatus;
  history: { new_status: ImportStatus; changed_at: string }[];
}) {
  const reached = new Map<ImportStatus, string>();
  for (const h of history) reached.set(h.new_status, h.changed_at);
  const current = status === "cancelled" ? -1 : stepIndex(status);

  return (
    <ol className="grid gap-2 text-sm" aria-label="Étapes du dossier">
      {IMPORT_STEPS.map((step, i) => {
        const at = reached.get(step);
        const done = at !== undefined && i <= current;
        const isCurrent = i === current;
        return (
          <li key={step} className="flex items-start gap-3">
            <span
              aria-hidden
              className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                done
                  ? "border-brand-gold bg-brand-gold text-brand-black"
                  : "border-zinc-300 bg-white text-zinc-400"
              }`}
            >
              {done ? <Check className="size-3" /> : i + 1}
            </span>
            <span className={done ? "" : "text-muted-foreground"}>
              <span className={isCurrent ? "font-semibold" : undefined}>
                {importStatusLabels[step]}
              </span>
              {isCurrent ? <span className="sr-only"> (étape en cours)</span> : null}
              {at && done ? (
                <span className="text-muted-foreground block text-xs">{formatDateTime(at)}</span>
              ) : null}
            </span>
          </li>
        );
      })}
      {status === "cancelled" ? (
        <li className="font-semibold text-red-900">{importStatusLabels.cancelled}</li>
      ) : null}
    </ol>
  );
}
