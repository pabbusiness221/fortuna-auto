import type { Metadata } from "next";
import { Suspense } from "react";

import { FormSkeleton } from "@/components/auth/form-skeleton";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Mot de passe oublié</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">
        Indiquez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de
        passe.
      </p>
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <ForgotPasswordForm />
      </Suspense>
    </>
  );
}
