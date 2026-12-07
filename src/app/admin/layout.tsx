import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminShell } from "@/components/admin/admin-shell";
import { AdminNewCountsProvider } from "@/components/admin/notifications/admin-new-counts";
import { AdminSidebar, AdminSidebarSkeleton } from "@/components/admin/admin-sidebar";

export const metadata: Metadata = {
  title: { default: "Administration", template: "%s | Administration FORTUNA AUTO" },
  robots: { index: false, follow: false },
};

/**
 * Gabarit de l'administration (FA-050). Le menu lit la session : il est rendu derrière une
 * frontière Suspense (cacheComponents). Les pages vérifient elles-mêmes l'accès.
 * Sur grand écran, le menu peut être masqué (AdminShell).
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AdminNewCountsProvider>
      <AdminShell
        sidebar={
          <Suspense fallback={<AdminSidebarSkeleton />}>
            <AdminSidebar />
          </Suspense>
        }
      >
        {children}
      </AdminShell>
    </AdminNewCountsProvider>
  );
}
