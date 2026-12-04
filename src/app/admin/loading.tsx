export default function AdminLoading() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      <div className="bg-muted h-8 w-64 rounded" />
      <div className="bg-muted h-40 rounded-xl" />
    </div>
  );
}
