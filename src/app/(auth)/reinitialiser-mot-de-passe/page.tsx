import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

/**
 * FA-047 / FA-053 : choix d'un mot de passe après un lien de récupération ou une invitation.
 * La session est vérifiée par l'action serveur au moment de l'envoi.
 */
export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Nouveau mot de passe</h1>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">
        Choisissez un mot de passe que vous n&apos;utilisez sur aucun autre site.
      </p>
      <ResetPasswordForm />
    </>
  );
}
