import { LogOut, Menu } from "lucide-react";
import Link from "next/link";

import { AdminNewCountsActivator } from "@/components/admin/notifications/admin-new-counts";
import { NavNewBadge } from "@/components/admin/notifications/nav-new-badge";
import { NotificationBell } from "@/components/admin/notifications/notification-bell";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { navFor } from "@/features/auth/navigation";
import { ROLE_LABELS, isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";
import { kindForNavHref } from "@/features/notifications/admin-kinds";

/**
 * Menu latéral (bureau) ou dépliant (mobile), filtré selon le rôle de l'utilisateur.
 * Les rubriques qui reçoivent des demandes portent un badge de nouveautés (FA-242).
 * Sur bureau, le menu tient dans la hauteur de l'écran : seule la liste défile si besoin.
 */
export async function AdminSidebar() {
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role)) return <AdminSidebarSkeleton />;

  const items = navFor(user.role);
  const nav = (
    <nav aria-label="Administration" className="grid gap-0.5">
      {items.map((item) => {
        const kind = kindForNavHref(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className="hover:text-brand-champagne flex min-w-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm text-white/90 hover:bg-white/5"
          >
            <span className="min-w-0 truncate">{item.label}</span>
            {kind && <NavNewBadge kind={kind} />}
          </Link>
        );
      })}
    </nav>
  );

  const identity = (
    <div className="min-w-0 shrink-0 border-t border-white/10 pt-4">
      <p className="truncate text-sm font-medium text-white">{user.fullName ?? user.email}</p>
      <p className="text-brand-champagne truncate text-xs">{ROLE_LABELS[user.role]}</p>
      <form action={signOut} className="mt-3">
        <Button type="submit" variant="outline" size="sm" className="w-full">
          <LogOut aria-hidden="true" /> Se déconnecter
        </Button>
      </form>
    </div>
  );

  return (
    <aside className="bg-brand-black relative text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-hidden">
      {/* Personnel seulement : les compteurs de nouveautés peuvent être lus (FA-274). */}
      <AdminNewCountsActivator />
      {/* Mobile : barre supérieure et menu dépliant natif (sans JavaScript). */}
      <details className="group lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 pr-4 pl-4">
          <Logo variant="wordmark" tone="light" />
          <Menu aria-hidden="true" className="size-6 shrink-0" />
          <span className="sr-only">Ouvrir le menu</span>
        </summary>
        <div className="grid gap-4 px-4 pb-4">
          {nav}
          {identity}
        </div>
      </details>
      {/* Hors du <summary> pour ne pas déplier le menu au clic. */}
      <NotificationBell tone="light" className="absolute top-2 right-13 lg:hidden" />

      <div className="hidden h-full min-h-0 flex-col gap-5 p-5 lg:flex">
        <Link href="/admin/dashboard" aria-label="Tableau de bord" className="shrink-0">
          {/* Hauteur réduite : le logotype tient dans la largeur du panneau (16rem). */}
          <Logo variant="wordmark" tone="light" className="max-w-full [&>svg]:h-5" />
        </Link>
        <div className="-mx-2 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2">
          {nav}
        </div>
        {identity}
      </div>
    </aside>
  );
}

export function AdminSidebarSkeleton() {
  return <aside className="bg-brand-black h-14 lg:h-dvh" aria-hidden="true" />;
}
