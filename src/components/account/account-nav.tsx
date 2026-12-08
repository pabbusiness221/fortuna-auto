"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const NAV = [
  { href: "/compte", label: "Tableau de bord" },
  { href: "/compte/profil", label: "Mon profil" },
] as const;

/** Le tableau de bord est actif sur ses pages de détail (réservation, dossier, document). */
export function isAccountNavActive(pathname: string, href: string): boolean {
  if (href === "/compte") return pathname === "/compte" || !pathname.startsWith("/compte/profil");
  return pathname.startsWith(href);
}

/**
 * FA-250 : navigation de l'espace client, avec la page courante signalée (aria-current).
 * `usePathname` suspend sur les pages à paramètre dynamique (cacheComponents) : le gabarit
 * l'enveloppe dans <Suspense> avec `AccountNavLinks` sans page active en repli.
 */
export function AccountNav() {
  return <AccountNavLinks pathname={usePathname()} />;
}

export function AccountNavLinks({ pathname }: { pathname: string | null }) {
  return (
    <ul className="flex items-center gap-1">
      {NAV.map((item) => {
        const active = pathname !== null && isAccountNavActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-brand-black text-white"
                  : "text-brand-gray-dark hover:bg-muted hover:text-brand-black",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
