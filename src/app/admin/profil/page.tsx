import type { Metadata } from "next";
import Link from "next/link";

import { ProfileForm } from "@/components/admin/profile-form";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ROLE_LABELS } from "@/features/auth/permissions";
import { requireStaff } from "@/features/auth/session";

export const metadata: Metadata = { title: "Mon profil" };

/** FA-048 : profil de l'utilisateur connecté. */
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
    </>
  );
}
