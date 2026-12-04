import { Badge } from "@/components/ui/badge";
import { publicationStatusLabels, type PublicationStatus } from "@/features/vehicles/status";
import { cn } from "@/lib/utils";

const styles: Record<PublicationStatus, string> = {
  draft: "border-dashed border-brand-gray-dark/40 bg-white text-brand-gray-dark",
  published: "bg-emerald-700 text-white",
  unpublished: "bg-amber-100 text-amber-900",
  archived: "bg-brand-gray-light text-brand-gray-dark line-through",
};

export function PublicationStatusBadge({
  status,
  className,
}: {
  status: PublicationStatus;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-medium", styles[status], className)}>
      {publicationStatusLabels[status]}
    </Badge>
  );
}
