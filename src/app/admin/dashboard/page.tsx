import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PERMISSIONS,
  PERMISSION_LABELS,
  ACCESS_LEVEL_LABELS,
  ROLE_LABELS,
  accessLevel,
} from "@/features/auth/permissions";
import { requireStaff } from "@/features/auth/session";

export const metadata: Metadata = { title: "Tableau de bord" };

/**
 * Tableau de bord minimal (Sprint 3). Les indicateurs arrivent avec leurs modules ; la page
 * affiche dès maintenant les droits du rôle connecté (FA-185), utiles à la validation.
 */
export default async function DashboardPage() {
  const user = await requireStaff("/admin/dashboard");

  return (
    <>
      <PageHeader
        title={`Bonjour${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`}
        description={`Connecté en tant que ${ROLE_LABELS[user.role]}.`}
      />
      <Card>
        <CardHeader>
          <CardTitle>Vos droits d&apos;accès</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-border grid divide-y text-sm">
            {PERMISSIONS.map((permission) => (
              <div key={permission} className="flex items-center justify-between gap-4 py-2">
                <dt>{PERMISSION_LABELS[permission]}</dt>
                <dd className="text-muted-foreground shrink-0 font-medium">
                  {ACCESS_LEVEL_LABELS[accessLevel(user.role, permission)]}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
