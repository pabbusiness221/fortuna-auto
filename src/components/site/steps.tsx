/**
 * Étapes d'un déroulé, dans l'ordre (FA-280) : le numéro dit la place de chacune. À réserver aux
 * vraies suites (importation, courtage, demande de pièce).
 */
export function Steps({
  items,
  columns = 3,
}: {
  items: readonly { title: string; text: string }[];
  columns?: 2 | 3;
}) {
  return (
    <ol className={`grid gap-x-12 gap-y-12 ${columns === 2 ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
      {items.map(({ title, text }, i) => (
        <li key={title}>
          <p
            aria-hidden
            className="font-display text-brand-gold-deep text-5xl leading-none font-semibold tabular-nums"
          >
            {i + 1}
          </p>
          <h3 className="mt-4 text-xl font-semibold">
            <span className="sr-only">Étape {i + 1} : </span>
            {title}
          </h3>
          <p className="text-muted-foreground mt-2 max-w-prose">{text}</p>
        </li>
      ))}
    </ol>
  );
}
