import { Badge } from "@/components/ui/badge";
import { importStatusLabels, type ImportStatus } from "@/features/imports/labels";

function style(status: ImportStatus): string {
  if (status === "cancelled") return "border-zinc-500/40 bg-zinc-100 text-zinc-800";
  if (status === "closed") return "border-brand-gold bg-brand-gold/10 text-brand-black";
  if (status === "handed_over" || status === "available_at_showroom") {
    return "border-emerald-700/40 bg-emerald-50 text-emerald-900";
  }
  if (status === "request_received") return "border-amber-600/40 bg-amber-50 text-amber-900";
  return "border-sky-700/40 bg-sky-50 text-sky-900";
}

export function ImportStatusBadge({ status }: { status: ImportStatus }) {
  return (
    <Badge variant="outline" className={style(status)}>
      {importStatusLabels[status]}
    </Badge>
  );
}
