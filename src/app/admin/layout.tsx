import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminSidebar, AdminSidebarSkeleton } from "@/components/admin/admin-sidebar";

export const metadata: Metadata = {
  title: { default: "Administration", template: "%s | Administration FORTUNA AUTO" },
  robots: { index: false, follow: false },
};

/**
 * Gabarit de l'administration (FA-050). Le menu lit la session : il est rendu derrière une
 * frontière Suspense (cacheComponents). Les pages vérifient elles-mêmes l'accès.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="bg-brand-gray-light min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <Suspense fallback={<AdminSidebarSkeleton />}>
        <AdminSidebar />
      </Suspense>
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}
