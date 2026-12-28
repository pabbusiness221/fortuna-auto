import Link from "next/link";

/** Page 403 (FA-050) : rendue par `forbidden()` quand le rôle ne donne pas accès. */
export default function Forbidden() {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-brand-gold-deep text-sm font-semibold tracking-widest uppercase">
        Accès refusé
      </p>
      <h1 className="font-display text-2xl font-semibold">
        Vous n&apos;avez pas l&apos;autorisation d&apos;ouvrir cette page.
      </h1>
      <p className="text-muted-foreground max-w-md text-sm">
        Si vous pensez qu&apos;il s&apos;agit d&apos;une erreur, contactez le super administrateur
        d&apos;AXIS AUTO.
      </p>
      <Link href="/" className="text-brand-gold-deep text-sm underline underline-offset-4">
        Retour à l&apos;accueil
      </Link>
    </main>
  );
}
