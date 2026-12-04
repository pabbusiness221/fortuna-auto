import type { Metadata } from "next";

import { InviteStaffForm } from "@/components/admin/invite-staff-form";
import { PageHeader } from "@/components/admin/page-header";
import { StaffAccountRow } from "@/components/admin/staff-account-row";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listStaffAccounts } from "@/features/accounts/queries";
import { requirePermission } from "@/features/auth/session";

export const metadata: Metadata = { title: "Utilisateurs" };

/** FA-053 : comptes administratifs individuels, gérés par le super administrateur. */
export default async function UsersPage() {
  const me = await requirePermission("/admin/utilisateurs", "administration", "full");
  const { accounts, authAvailable } = await listStaffAccounts();

  return (
    <>
      <PageHeader
        title="Utilisateurs"
        description="Un compte individuel par membre du personnel. Un compte n'est jamais supprimé : il est désactivé."
      />

      {!authAvailable ? (
        <p
          role="status"
          className="mb-6 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm"
        >
          Clé serveur Supabase absente : adresses e-mail, invitations et blocage de connexion
          indisponibles (voir SUPABASE_SERVICE_ROLE_KEY dans .env.example).
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Personnel ({accounts.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-border grid divide-y">
              {accounts.map((account) => (
                <StaffAccountRow key={account.id} account={account} isSelf={account.id === me.id} />
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inviter un membre</CardTitle>
          </CardHeader>
          <CardContent>
            <InviteStaffForm disabled={!authAvailable} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
