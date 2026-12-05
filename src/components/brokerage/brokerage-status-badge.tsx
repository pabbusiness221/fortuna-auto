import { Badge } from "@/components/ui/badge";
import { brokerageStatusLabels, type BrokerageStatus } from "@/features/brokerage/labels";

const styles: Record<BrokerageStatus, string> = {
  new: "border-amber-600/40 bg-amber-50 text-amber-900",
  in_progress: "border-sky-700/40 bg-sky-50 text-sky-900",
  proposal_sent: "border-indigo-700/40 bg-indigo-50 text-indigo-900",
  negotiating: "border-orange-600/40 bg-orange-50 text-orange-900",
  accepted: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  refused: "border-red-700/40 bg-red-50 text-red-900",
  converted: "border-brand-gold bg-brand-gold/10 text-brand-black",
  cancelled: "border-zinc-500/40 bg-zinc-100 text-zinc-800",
};

export function BrokerageStatusBadge({ status }: { status: BrokerageStatus }) {
  return (
    <Badge variant="outline" className={styles[status]}>
      {brokerageStatusLabels[status]}
    </Badge>
  );
}
