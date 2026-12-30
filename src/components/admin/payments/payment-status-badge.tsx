import { Badge } from "@/components/ui/badge";
import { refundState, type RefundablePayment } from "@/features/payments/format";
import {
  paymentStatusLabels,
  refundStateLabels,
  type PaymentStatus,
} from "@/features/payments/labels";

const styles: Record<PaymentStatus, string> = {
  pending: "border-amber-600/40 bg-amber-50 text-amber-900",
  confirmed: "border-emerald-700/40 bg-emerald-50 text-emerald-900",
  rejected: "border-red-700/40 bg-red-50 text-red-900",
};

/** Statut du paiement, suivi de la mention « Remboursé » ou « Remboursé en partie » (FA-283). */
export function PaymentStatusBadge({
  payment,
}: {
  payment: RefundablePayment & { status: PaymentStatus };
}) {
  const refund = refundState(payment);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant="outline" className={styles[payment.status]}>
        {paymentStatusLabels[payment.status]}
      </Badge>
      {refund ? (
        <Badge variant="outline" className="border-slate-600/40 bg-slate-100 text-slate-900">
          {refundStateLabels[refund]}
        </Badge>
      ) : null}
    </span>
  );
}
