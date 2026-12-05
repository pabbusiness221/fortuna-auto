import { Badge } from "@/components/ui/badge";
import {
  paymentStateLabels,
  saleStatusLabels,
  type SalePaymentState,
  type SaleStatus,
} from "@/features/sales/labels";

const statusStyles: Record<SaleStatus, string> = {
  draft: "border-sky-700/40 bg-sky-50 text-sky-900",
  finalized: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  cancelled: "border-zinc-500/40 bg-zinc-100 text-zinc-700",
};

const paymentStyles: Record<SalePaymentState, string> = {
  unpaid: "border-red-700/40 bg-red-50 text-red-900",
  partial: "border-amber-600/40 bg-amber-50 text-amber-900",
  paid: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  overpaid: "border-violet-700/40 bg-violet-50 text-violet-900",
};

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return (
    <Badge variant="outline" className={statusStyles[status]}>
      {saleStatusLabels[status]}
    </Badge>
  );
}

export function SalePaymentBadge({ state }: { state: SalePaymentState }) {
  return (
    <Badge variant="outline" className={paymentStyles[state]}>
      {paymentStateLabels[state]}
    </Badge>
  );
}
