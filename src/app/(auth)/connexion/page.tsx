import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { FormSkeleton } from "@/components/auth/form-skeleton";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-bold">Connexion</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">Accès à votre espace FORTUNA AUTO.</p>
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm />
      </Suspense>
      <p className="bg-brand-gray-light mt-6 rounded-lg p-3 text-center text-sm">
        Client ?{" "}
        <Link href="/inscription" className="font-medium underline underline-offset-4">
          Recevoir un code de connexion par e-mail
        </Link>
      </p>
    </>
  );
}
