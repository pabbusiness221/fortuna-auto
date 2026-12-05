import type { Metadata } from "next";
import Link from "next/link";

import { ProfileForm } from "@/components/admin/profile-form";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ACCESS_LEVEL_LABELS,
  PERMISSIONS,
  PERMISSION_LABELS,
  ROLE_LABELS,
  accessLevel,
} from "@/features/auth/permissions";
import { requireStaff } from "@/features/auth/session";

export const metadata: Metadata = { title: "Mon profil" };

/** FA-048 : profil de l'utilisateur connecté et ses droits d'accès (FA-185). */
export default async function ProfilePage() {
  const user = await requireStaff("/admin/profil");

  return (
    <>
      <PageHeader
        title="Mon profil"
        description={`${user.email ?? ""} · ${ROLE_LABELS[user.role]}`}
      />
      <Card className="max-w-lg">
        <CardContent>
          <ProfileForm defaultValues={{ fullName: user.fullName ?? "", phone: user.phone ?? "" }} />
          <p className="text-muted-foreground mt-6 text-sm">
            <Link
              href="/reinitialiser-mot-de-passe"
              className="text-brand-gold-deep underline underline-offset-4"
            >
              Changer mon mot de passe
            </Link>
          </p>
        </CardContent>
      </Card>
      <Card className="mt-6 max-w-lg">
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
