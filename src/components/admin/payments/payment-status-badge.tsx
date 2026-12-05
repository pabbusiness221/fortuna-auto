import { Badge } from "@/components/ui/badge";
import { paymentStatusLabels, type PaymentStatus } from "@/features/payments/labels";

const styles: Record<PaymentStatus, string> = {
  pending: "border-amber-600/40 bg-amber-50 text-amber-900",
  confirmed: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  rejected: "border-red-700/40 bg-red-50 text-red-900",
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge variant="outline" className={styles[status]}>
      {paymentStatusLabels[status]}
    </Badge>
  );
}
