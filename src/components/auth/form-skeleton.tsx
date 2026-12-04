/** Silhouette affichée pendant le chargement d'un formulaire (frontière Suspense). */
export function FormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="grid gap-5" aria-hidden="true">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="grid gap-2">
          <div className="bg-muted h-4 w-24 rounded" />
          <div className="bg-muted h-11 rounded-md" />
        </div>
      ))}
      <div className="bg-muted h-11 rounded-md" />
    </div>
  );
}
