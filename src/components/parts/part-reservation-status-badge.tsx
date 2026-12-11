import { Badge } from "@/components/ui/badge";
import {
  partReservationStatusLabels,
  type PartReservationStatus,
} from "@/features/parts/reservation-labels";

const styles: Record<PartReservationStatus, string> = {
  pending: "border-amber-600/40 bg-amber-50 text-amber-900",
  confirmed: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  fulfilled: "border-brand-gold bg-brand-gold/10 text-brand-black",
  cancelled: "border-zinc-500/40 bg-zinc-100 text-zinc-800",
  expired: "border-zinc-500/40 bg-zinc-100 text-zinc-800",
};

export function PartReservationStatusBadge({ status }: { status: PartReservationStatus }) {
  return (
    <Badge variant="outline" className={styles[status]}>
      {partReservationStatusLabels[status]}
    </Badge>
  );
}
