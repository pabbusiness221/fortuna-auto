import { Badge } from "@/components/ui/badge";
import { partAvailabilityLabels, type PartAvailability } from "@/features/parts/labels";
import { cn } from "@/lib/utils";

const styles: Record<PartAvailability, string> = {
  in_stock: "bg-emerald-700 text-white",
  on_order: "bg-amber-100 text-amber-900",
  out_of_stock: "bg-brand-gray-light text-brand-gray-dark",
};

/** Disponibilité d'une pièce (FA-255) : jamais la quantité exacte. */
export function PartAvailabilityBadge({
  availability,
  className,
}: {
  availability: PartAvailability;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-medium", styles[availability], className)}>
      {partAvailabilityLabels[availability]}
    </Badge>
  );
}
