"use client";

import { Menu, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

import { cn } from "@/lib/utils";

import { CUSTOMER_AREA, MAIN_NAV } from "./navigation";

/**
 * Menu mobile (FA-021) : `<details>` natif, utilisable même avant le chargement du JavaScript.
 * Il se referme après le choix d'une page.
 */
export function MobileNav({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");

  return (
    <details ref={ref} className="group lg:hidden">
      <summary
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md text-white hover:bg-white/10 [&::-webkit-details-marker]:hidden"
        aria-label="Menu"
      >
        <Menu className="size-6 group-open:hidden" aria-hidden />
        <X className="hidden size-6 group-open:block" aria-hidden />
      </summary>
      <nav
        aria-label="Navigation principale"
        className="bg-brand-black absolute inset-x-0 top-full z-40 border-t border-white/10 shadow-2xl"
      >
        <ul className="container-page flex flex-col py-3">
          {MAIN_NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={close}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block rounded-md px-3 py-3 text-base text-white/85 hover:bg-white/5 hover:text-white",
                    active && "text-brand-gold",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li className="mt-2 border-t border-white/10 pt-2">
            <Link
              href={CUSTOMER_AREA.href}
              onClick={close}
              className="flex items-center gap-2 rounded-md px-3 py-3 text-base text-white/85 hover:bg-white/5 hover:text-white"
            >
              <UserRound className="size-5" aria-hidden />
              {CUSTOMER_AREA.label}
            </Link>
          </li>
        </ul>
        {children && <div className="container-page border-t border-white/10 py-4">{children}</div>}
      </nav>
    </details>
  );
}
