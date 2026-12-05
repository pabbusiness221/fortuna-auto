/**
 * Squelette d'une page d'administration, affiché par les `loading.tsx` de chaque route : la
 * navigation entre pages est immédiate et les données (propres à l'utilisateur, jamais mises en
 * cache) arrivent ensuite en flux.
 */
export function AdminPageSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      <div className="bg-muted h-8 w-64 rounded" />
      <div className="bg-muted h-40 rounded-xl" />
    </div>
  );
}
