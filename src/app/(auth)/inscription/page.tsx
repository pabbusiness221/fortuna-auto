import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CustomerCodeForm } from "@/components/auth/customer-code-form";
import { FormSkeleton } from "@/components/auth/form-skeleton";

export const metadata: Metadata = { title: "Espace client" };

/** FA-195, FA-196 : accès à l'espace client par code à usage unique envoyé par e-mail. */
export default function CustomerAccessPage({ searchParams }: PageProps<"/inscription">) {
  return (
    <>
      <h1 className="font-display text-2xl font-bold">Espace client</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">
        Suivez vos réservations et vos demandes. Pas de mot de passe : un code vous est envoyé par
        e-mail.
      </p>
      <Suspense fallback={<FormSkeleton />}>
        <CodeFormWithNext searchParams={searchParams} />
      </Suspense>
      <p className="text-muted-foreground mt-6 text-center text-xs">
        Membre de l&apos;équipe ?{" "}
        <Link href="/connexion" className="underline underline-offset-4">
          Connexion par mot de passe
        </Link>
      </p>
    </>
  );
}

async function CodeFormWithNext({
  searchParams,
}: {
  searchParams: PageProps<"/inscription">["searchParams"];
}) {
  const { suivant } = await searchParams;
  return <CustomerCodeForm next={typeof suivant === "string" ? suivant : undefined} />;
}
