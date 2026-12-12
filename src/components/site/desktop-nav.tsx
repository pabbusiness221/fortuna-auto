"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

import { isMainNavActive, MAIN_NAV } from "./navigation";

/**
 * Navigation principale sur grand écran (FA-020), page courante signalée.
 *
 * FA-271 : l'adresse lue par `usePathname()` n'est connue qu'à la demande. Sans `<Suspense>`,
 * Next.js (cacheComponents) ne peut plus régénérer les pages pré-générées à paramètres
 * (/vehicules/[slug], /marques/[slug]) après une modification dans l'administration : elles
 * répondaient en 500. Le rendu d'attente montre les mêmes liens, sans page signalée.
 */
export function DesktopNav() {
  return (
    <Suspense fallback={<DesktopNavList pathname={null} />}>
      <CurrentDesktopNav />
    </Suspense>
  );
}

function CurrentDesktopNav() {
  return <DesktopNavList pathname={usePathname()} />;
}

function DesktopNavList({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Navigation principale" className="hidden lg:block">
      <ul className="flex items-center gap-5 text-sm font-medium xl:gap-6">
        {MAIN_NAV.map((item) => {
          const active = isMainNavActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "text-muted-foreground hover:text-foreground whitespace-nowrap transition-colors",
                  active &&
                    "text-foreground decoration-brand-gold underline decoration-2 underline-offset-8",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
