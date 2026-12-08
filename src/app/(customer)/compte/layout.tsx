import { ArrowLeft, LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AccountNav, AccountNavLinks } from "@/components/account/account-nav";
import { Logo } from "@/components/layout/logo";
import { signOut } from "@/features/auth/actions";

export const metadata: Metadata = {
  title: { default: "Mon espace", template: "%s | Espace client FORTUNA AUTO" },
  robots: { index: false, follow: false },
};

/**
 * Espace client (section 3.2, EPIC 18). Le gabarit est statique : chaque page vérifie
 * elle-même la session (requireCustomer) et ne lit que les données du client (RLS).
 * FA-250 : en-tête clair aux couleurs du site, page courante signalée, retour au site.
 */
export default function CustomerLayout({ children }: LayoutProps<"/compte">) {
  return (
    <div className="bg-brand-gray-light flex min-h-dvh flex-col">
      <header className="bg-background sticky top-0 z-40 border-b">
        <div className="container-page flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="FORTUNA AUTO – retour au site" className="shrink-0">
              <Logo variant="wordmark" />
            </Link>
            <span className="text-brand-gold-deep hidden text-xs font-bold tracking-[0.2em] uppercase sm:inline">
              Espace client
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="text-brand-gray-dark hover:text-brand-black hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium md:inline-flex"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Retour au site
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                title="Déconnexion"
                className="text-brand-gray-dark hover:bg-muted hover:text-brand-black inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-medium sm:px-3"
              >
                <LogOut className="size-4" aria-hidden />
                {/* Sur petit écran, l'icône seule tient à côté du logo ; le nom reste lu. */}
                <span className="sr-only sm:not-sr-only">Déconnexion</span>
              </button>
            </form>
          </div>
          <nav aria-label="Espace client" className="-mx-1 w-full overflow-x-auto px-1">
            <Suspense fallback={<AccountNavLinks pathname={null} />}>
              <AccountNav />
            </Suspense>
          </nav>
        </div>
      </header>
      <main className="container-page flex-1 py-8 lg:py-12">{children}</main>
    </div>
  );
}
