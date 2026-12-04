import { LogOut, Menu } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { navFor } from "@/features/auth/navigation";
import { ROLE_LABELS, isStaffRole } from "@/features/auth/permissions";
import { getCurrentUser } from "@/features/auth/session";

/** Menu latéral (bureau) ou dépliant (mobile), filtré selon le rôle de l'utilisateur. */
export async function AdminSidebar() {
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role)) return <AdminSidebarSkeleton />;

  const items = navFor(user.role);
  const nav = (
    <nav aria-label="Administration" className="grid gap-1">
      {items.map((item) =>
        item.sprint ? (
          <span
            key={item.href}
            className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-white/40"
          >
            {item.label}
            <span className="text-[10px] tracking-wide uppercase">à venir</span>
          </span>
        ) : (
          <Link
            key={item.href}
            href={item.href}
            className="hover:text-brand-champagne rounded-md px-3 py-2 text-sm text-white/90 hover:bg-white/5"
          >
            {item.label}
          </Link>
        ),
      )}
    </nav>
  );

  const identity = (
    <div className="border-t border-white/10 pt-4">
      <p className="truncate text-sm font-medium text-white">{user.fullName ?? user.email}</p>
      <p className="text-brand-champagne text-xs">{ROLE_LABELS[user.role]}</p>
      <form action={signOut} className="mt-3">
        <Button type="submit" variant="outline" size="sm" className="w-full">
          <LogOut aria-hidden="true" /> Se déconnecter
        </Button>
      </form>
    </div>
  );

  return (
    <aside className="bg-brand-black text-white lg:sticky lg:top-0 lg:h-dvh">
      {/* Mobile : barre supérieure et menu dépliant natif (sans JavaScript). */}
      <details className="group lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
          <Logo variant="wordmark" tone="light" />
          <Menu aria-hidden="true" className="size-6" />
          <span className="sr-only">Ouvrir le menu</span>
        </summary>
        <div className="grid gap-4 px-4 pb-4">
          {nav}
          {identity}
        </div>
      </details>

      <div className="hidden h-full flex-col gap-8 p-5 lg:flex">
        <Link href="/admin/dashboard" aria-label="Tableau de bord">
          <Logo variant="wordmark" tone="light" />
        </Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        {identity}
      </div>
    </aside>
  );
}

export function AdminSidebarSkeleton() {
  return <aside className="bg-brand-black h-14 lg:h-dvh" aria-hidden="true" />;
}
