import Link from "next/link";

/**
 * Pagination des listes de l'administration : liens « Précédent / Suivant » qui conservent les
 * filtres de la requête (paramètres vides et page 1 omis).
 */
export function ListPagination({
  basePath,
  params,
  page,
  pages,
}: {
  basePath: string;
  params: Record<string, string | number | undefined>;
  page: number;
  pages: number;
}) {
  if (pages <= 1) return null;
  const href = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "" && key !== "page") search.set(key, String(value));
    }
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return `${basePath}${query ? `?${query}` : ""}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-4 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className="underline underline-offset-4">
          Précédent
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">
        Page {page} sur {pages}
      </span>
      {page < pages ? (
        <Link href={href(page + 1)} className="underline underline-offset-4">
          Suivant
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
