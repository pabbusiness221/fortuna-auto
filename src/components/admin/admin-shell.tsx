"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";

import { NotificationBell } from "@/components/admin/notifications/notification-bell";
import { cn } from "@/lib/utils";

/**
 * Gabarit de l'administration : sur grand écran, le menu latéral peut être masqué pour
 * élargir la zone de travail. Le choix est mémorisé dans le navigateur (localStorage).
 * Sur mobile, le menu reste le bandeau dépliant habituel.
 */
const STORAGE_KEY = "fortuna-admin-menu";
const CHANGE_EVENT = "fortuna-admin-menu-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const readHidden = () => window.localStorage.getItem(STORAGE_KEY) === "hidden";

export function AdminShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);

  function toggle() {
    window.localStorage.setItem(STORAGE_KEY, hidden ? "shown" : "hidden");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  return (
    <div
      className={cn(
        "admin bg-brand-gray-light min-h-dvh lg:grid",
        hidden ? "lg:grid-cols-1" : "lg:grid-cols-[16rem_1fr]",
      )}
    >
      <div className={cn(hidden && "lg:hidden")}>{sidebar}</div>
      <main className="relative min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!hidden}
          title={hidden ? "Afficher le menu" : "Masquer le menu"}
          className="text-brand-gray-dark hover:text-brand-black focus-visible:ring-brand-gold hover:bg-brand-gray-light absolute top-1.5 left-1.5 hidden size-8 place-items-center rounded-md border border-black/10 bg-white shadow-xs focus-visible:ring-2 focus-visible:outline-none lg:grid"
        >
          {hidden ? (
            <PanelLeftOpen aria-hidden className="size-5" />
          ) : (
            <PanelLeftClose aria-hidden className="size-5" />
          )}
          <span className="sr-only">{hidden ? "Afficher le menu" : "Masquer le menu"}</span>
        </button>
        {/* Sur mobile, la cloche est dans le bandeau du menu (AdminSidebar). */}
        <NotificationBell className="absolute top-2 right-3 hidden lg:block" />
        {children}
      </main>
    </div>
  );
}
