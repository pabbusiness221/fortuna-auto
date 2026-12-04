import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/layout/logo";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** Gabarit des pages d'authentification : mobile d'abord, carte centrée sur fond noir. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="bg-brand-black flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-8 rounded-xl bg-white p-2" aria-label="Retour à l'accueil">
        <Logo variant="full" className="w-48" />
      </Link>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl sm:p-8">{children}</div>
    </main>
  );
}
