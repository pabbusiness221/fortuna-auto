"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { useAdminNewCounts } from "@/components/admin/notifications/admin-new-counts";
import {
  ADMIN_NEW_KINDS,
  badgeLabel,
  totalNew,
  type AdminNewCounts,
} from "@/features/notifications/admin-kinds";
import { cn } from "@/lib/utils";

/**
 * Cloche de l'administration (FA-242) : un badge indique d'un coup d'œil le nombre de
 * nouvelles demandes ; le panneau détaille chaque rubrique et mène à la liste filtrée.
 * `tone="light"` pour le bandeau noir (mobile), `"dark"` pour la zone de travail (bureau).
 */
export function NotificationBell({
  tone = "dark",
  className,
}: {
  tone?: "light" | "dark";
  className?: string;
}) {
  const counts = useAdminNewCounts();
  return <NotificationBellView counts={counts} tone={tone} className={className} />;
}

export function NotificationBellView({
  counts,
  tone = "dark",
  className,
  defaultOpen = false,
}: {
  counts: AdminNewCounts | null;
  tone?: "light" | "dark";
  className?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const kinds = ADMIN_NEW_KINDS.filter((k) => counts?.[k.kind] !== null);
  // Rôle sans accès à aucune des listes concernées : pas de cloche.
  if (counts && kinds.length === 0) return null;

  const total = totalNew(counts);
  // Avant la première réponse, ne rien affirmer : « aucune » serait faux s'il y en a.
  const label = !counts
    ? "Notifications"
    : total > 0
      ? `Notifications : ${total} ${total > 1 ? "nouvelles demandes" : "nouvelle demande"}`
      : "Notifications : aucune nouvelle demande";

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        title={label}
        className={cn(
          "focus-visible:ring-brand-gold relative grid place-items-center rounded-md focus-visible:ring-2 focus-visible:outline-none",
          tone === "dark"
            ? "text-brand-gray-dark hover:text-brand-black hover:bg-brand-gray-light size-8 border border-black/10 bg-white shadow-xs"
            : "hover:text-brand-champagne size-9 text-white hover:bg-white/10",
        )}
      >
        <Bell aria-hidden className="size-5" />
        {total > 0 && (
          <span
            aria-hidden
            className={cn(
              "bg-brand-gold text-brand-black absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.6875rem] leading-none font-bold tabular-nums",
              tone === "dark" ? "ring-2 ring-white" : "ring-brand-black ring-2",
            )}
          >
            {badgeLabel(total)}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Nouvelles demandes"
          className="text-brand-black absolute top-full right-0 z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-black/10 bg-white shadow-lg"
        >
          <p className="border-b border-black/10 px-4 py-3 text-sm font-semibold">
            Nouvelles demandes
          </p>
          {!counts ? (
            <p className="text-brand-gray-dark px-4 py-3 text-sm">Chargement…</p>
          ) : (
            <>
              {total === 0 && (
                <p className="text-brand-gray-dark px-4 pt-3 text-sm">Aucune nouvelle demande.</p>
              )}
              <ul className="grid py-1.5">
                {kinds.map((k) => {
                  const n = counts[k.kind] ?? 0;
                  return (
                    <li key={k.kind}>
                      <Link
                        href={k.href}
                        onClick={() => setOpen(false)}
                        className="hover:bg-brand-gray-light focus-visible:bg-brand-gray-light flex items-center gap-3 px-4 py-2 focus-visible:outline-none"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{k.label}</span>
                          <span className="text-brand-gray-dark block truncate text-xs">
                            {n > 0 ? `${n} ${n > 1 ? k.unit[1] : k.unit[0]}` : "Rien de nouveau"}
                          </span>
                        </span>
                        {n > 0 && (
                          <span className="bg-brand-gold text-brand-black inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums">
                            {badgeLabel(n)}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
