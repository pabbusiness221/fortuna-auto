import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { FormSkeleton } from "@/components/auth/form-skeleton";
import { LoginForm } from "@/components/auth/login-form";
import { FormMessage } from "@/components/forms/form-field";
import { googleOutcomeMessage } from "@/features/auth/google";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Connexion</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">Accès à votre espace AXIS AUTO.</p>
      <Suspense fallback={null}>
        <GoogleOutcome searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm />
      </Suspense>
      <p className="bg-brand-gray-light mt-6 rounded-lg p-3 text-center text-sm">
        Client ?{" "}
        <Link href="/inscription" className="font-medium underline underline-offset-4">
          Accéder à l&apos;espace client
        </Link>
      </p>
    </>
  );
}

/** FA-245 : un membre du personnel passé par Google est renvoyé ici avec une explication. */
async function GoogleOutcome({
  searchParams,
}: {
  searchParams: PageProps<"/connexion">["searchParams"];
}) {
  const { google } = await searchParams;
  const message = googleOutcomeMessage(google);
  return message ? (
    <div className="mb-4">
      <FormMessage tone="error">{message}</FormMessage>
    </div>
  ) : null;
}
