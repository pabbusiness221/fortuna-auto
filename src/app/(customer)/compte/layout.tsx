import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/layout/logo";
import { signOut } from "@/features/auth/actions";

export const metadata: Metadata = {
  title: { default: "Mon espace", template: "%s | Espace client FORTUNA AUTO" },
  robots: { index: false, follow: false },
};

const NAV = [
  { href: "/compte", label: "Mes réservations" },
  { href: "/compte/profil", label: "Mon profil" },
  { href: "/vehicules", label: "Nos véhicules" },
];

/**
 * Espace client (section 3.2, EPIC 18). Le gabarit est statique : chaque page vérifie
 * elle-même la session (requireCustomer) et ne lit que les données du client (RLS).
 */
export default function CustomerLayout({ children }: LayoutProps<"/compte">) {
  return (
    <div className="bg-brand-gray-light flex min-h-dvh flex-col">
      <header className="bg-brand-black text-white">
        <div className="container-page flex flex-wrap items-center justify-between gap-4 py-4">
          <Link href="/" aria-label="Retour au site" className="rounded-md bg-white p-1">
            <Logo variant="full" className="w-32" />
          </Link>
          <nav aria-label="Espace client" className="flex flex-wrap items-center gap-4 text-sm">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="hover:text-brand-gold">
                {item.label}
              </Link>
            ))}
            <form action={signOut}>
              <button type="submit" className="hover:text-brand-gold underline underline-offset-4">
                Déconnexion
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="container-page flex-1 py-8 lg:py-12">{children}</main>
    </div>
  );
}
