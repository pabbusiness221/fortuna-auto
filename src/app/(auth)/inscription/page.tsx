import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CustomerCodeForm } from "@/components/auth/customer-code-form";
import { FormSkeleton } from "@/components/auth/form-skeleton";
import { GoogleSignInLink, OrDivider } from "@/components/auth/google-sign-in";
import { FormMessage } from "@/components/forms/form-field";
import { googleOutcomeMessage } from "@/features/auth/google";

export const metadata: Metadata = { title: "Espace client" };

/**
 * FA-195, FA-196, FA-245 : accès à l'espace client avec Google ou par code à usage unique
 * envoyé par e-mail. Aucun mot de passe.
 */
export default function CustomerAccessPage({ searchParams }: PageProps<"/inscription">) {
  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Espace client</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">
        Suivez vos réservations et vos demandes. Pas de mot de passe : continuez avec Google ou
        recevez un code par e-mail.
      </p>
      <Suspense fallback={<FormSkeleton />}>
        <AccessOptions searchParams={searchParams} />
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

async function AccessOptions({
  searchParams,
}: {
  searchParams: PageProps<"/inscription">["searchParams"];
}) {
  const { suivant, google } = await searchParams;
  const next = typeof suivant === "string" ? suivant : undefined;
  const googleMessage = googleOutcomeMessage(google);
  return (
    <>
      {googleMessage ? (
        <div className="mb-4">
          <FormMessage tone="error">{googleMessage}</FormMessage>
        </div>
      ) : null}
      <GoogleSignInLink next={next} />
      <OrDivider />
      <CustomerCodeForm next={next} />
    </>
  );
}
