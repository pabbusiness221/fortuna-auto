"use client";

import { Menu, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useRef } from "react";

import { cn } from "@/lib/utils";

import { CUSTOMER_AREA, isMainNavActive, MAIN_NAV } from "./navigation";

/**
 * Menu mobile (FA-021) : `<details>` natif, utilisable même avant le chargement du JavaScript.
 * Il se referme après le choix d'une page.
 *
 * FA-271 : `usePathname()` sous `<Suspense>`, comme la navigation sur grand écran ; le rendu
 * d'attente est la même liste, sans page signalée.
 *
 * FA-284 : seule la liste est sous `<Suspense>`, jamais le `<details>`. Sinon la version finale
 * remplace le menu entier et le referme si le visiteur vient de l'ouvrir.
 */
export function MobileNav({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");

  return (
    <details ref={ref} className="group lg:hidden">
      <summary
        className="text-foreground hover:bg-muted flex size-11 cursor-pointer list-none items-center justify-center rounded-md [&::-webkit-details-marker]:hidden"
        aria-label="Menu"
      >
        <Menu className="size-6 group-open:hidden" aria-hidden />
        <X className="hidden size-6 group-open:block" aria-hidden />
      </summary>
      <nav
        aria-label="Navigation principale"
        className="bg-background absolute inset-x-0 top-full z-40 border-y shadow-xl"
      >
        <Suspense fallback={<MobileNavLinks pathname={null} onNavigate={close} />}>
          <CurrentMobileNavLinks onNavigate={close} />
        </Suspense>
        {children && <div className="container-page border-t py-4">{children}</div>}
      </nav>
    </details>
  );
}

function CurrentMobileNavLinks({ onNavigate }: { onNavigate: () => void }) {
  return <MobileNavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

function MobileNavLinks({
  pathname,
  onNavigate,
}: {
  pathname: string | null;
  onNavigate: () => void;
}) {
  return (
    <ul className="container-page flex flex-col py-3">
      {MAIN_NAV.map((item) => {
        const active = isMainNavActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "text-muted-foreground hover:bg-muted hover:text-foreground block rounded-md px-3 py-3 text-base font-medium",
                active &&
                  "text-foreground decoration-brand-gold underline decoration-2 underline-offset-8",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
      <li className="mt-2 border-t pt-2">
        <Link
          href={CUSTOMER_AREA.href}
          onClick={onNavigate}
          className="text-muted-foreground hover:bg-muted hover:text-foreground flex items-center gap-2 rounded-md px-3 py-3 text-base font-medium"
        >
          <UserRound className="size-5" aria-hidden />
          {CUSTOMER_AREA.label}
        </Link>
      </li>
    </ul>
  );
}
