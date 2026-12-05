import { Badge } from "@/components/ui/badge";
import { reservationStatusLabels, type ReservationStatus } from "@/features/reservations/labels";

const styles: Record<ReservationStatus, string> = {
  pending: "border-amber-600/40 bg-amber-50 text-amber-900",
  under_review: "border-sky-700/40 bg-sky-50 text-sky-900",
  awaiting_payment: "border-orange-600/40 bg-orange-50 text-orange-900",
  confirmed: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  refused: "border-red-700/40 bg-red-50 text-red-900",
  cancelled: "border-zinc-500/40 bg-zinc-100 text-zinc-800",
  expired: "border-zinc-500/40 bg-zinc-100 text-zinc-800",
  completed: "border-brand-gold bg-brand-gold/10 text-brand-black",
};

export function ReservationStatusBadge({ status }: { status: ReservationStatus }) {
  return (
    <Badge variant="outline" className={styles[status]}>
      {reservationStatusLabels[status]}
    </Badge>
  );
}
