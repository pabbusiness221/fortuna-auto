"use client";

import "./globals.css";

import { ErrorScreen } from "@/components/site/error-screen";

/** Erreur dans la mise en page racine (FA-171) : remplace tout le document. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body className="flex min-h-full flex-col antialiased">
        <title>Erreur | FORTUNA AUTO</title>
        <ErrorScreen
          error={error}
          retry={retry}
          home={{ href: "/", label: "Retour à l'accueil" }}
        />
      </body>
    </html>
  );
}
