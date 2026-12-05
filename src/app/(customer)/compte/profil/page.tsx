import type { Metadata } from "next";
import { Suspense } from "react";

import { CustomerProfileForm } from "@/components/account/profile-form";
import { Card, CardContent } from "@/components/ui/card";
import { getMyCustomer } from "@/features/account/queries";
import { requireCustomer } from "@/features/auth/session";

export const metadata: Metadata = { title: "Mon profil" };

/** Profil personnel du client (sections 3.2 et 4.8). */
export default function ProfilePage() {
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="font-display-wide text-brand-black text-3xl font-black tracking-tight">
        Mon profil
      </h1>
      <Suspense fallback={<div className="bg-muted h-80 animate-pulse rounded-2xl" />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  const user = await requireCustomer("/compte/profil");
  const customer = await getMyCustomer(user.id);
  const [first = "", ...rest] = (user.fullName ?? "").trim().split(/\s+/);
  return (
    <Card>
      <CardContent>
        <CustomerProfileForm
          email={user.email}
          defaultValues={{
            firstName: customer?.first_name ?? first,
            lastName: customer?.last_name ?? rest.join(" "),
            phone: customer?.phone_e164 ?? user.phone ?? "",
            address: customer?.address ?? "",
            city: customer?.city ?? "",
          }}
        />
      </CardContent>
    </Card>
  );
}
