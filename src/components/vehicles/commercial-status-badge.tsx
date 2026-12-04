import { Badge } from "@/components/ui/badge";
import { commercialStatusLabels, type CommercialStatus } from "@/features/vehicles/status";
import { cn } from "@/lib/utils";

// Codes visuels des statuts commerciaux (section 4.2) : sobres, l'or reste réservé au « Disponible ».
const styles: Record<CommercialStatus, string> = {
  available: "bg-brand-champagne text-brand-black",
  reserved: "bg-brand-black text-white",
  in_import: "border-brand-gold bg-white text-brand-gold-deep",
  sold: "bg-brand-gray-dark text-white/80",
  unavailable: "bg-brand-gray-light text-brand-gray-dark",
};

export function CommercialStatusBadge({
  status,
  className,
}: {
  status: CommercialStatus;
  className?: string;
}) {
  return (
    <Badge className={cn("font-semibold", styles[status], className)}>
      {commercialStatusLabels[status]}
    </Badge>
  );
}
