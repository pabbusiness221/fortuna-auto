import type { Metadata } from "next";
import { z } from "zod";

import { CustomerForm } from "@/components/admin/customers/customer-form";
import { PageHeader } from "@/components/admin/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { getInboxMessage } from "@/features/messages/queries";
import { EMPTY_CUSTOMER, type CustomerInput } from "@/schemas/customer";

export const metadata: Metadata = { title: "Nouveau client" };

/**
 * FA-107 : création d'une fiche. Depuis une demande du site (`?message=`), la fiche est
 * préremplie avec les coordonnées de l'expéditeur et la demande y est rattachée.
 */
export default async function NewCustomerPage({
  searchParams,
}: PageProps<"/admin/clients/nouveau">) {
  await requirePermission("/admin/clients/nouveau", "customers", "full");
  const { message } = await searchParams;
  const messageId = z.uuid().safeParse(message);
  const source = messageId.success ? await getInboxMessage(messageId.data) : null;

  const defaults: CustomerInput = { ...EMPTY_CUSTOMER };
  if (source && !source.customer) {
    const [first = "", ...rest] = (source.sender_name ?? "").trim().split(/\s+/);
    defaults.firstName = first;
    defaults.lastName = rest.join(" ");
    defaults.phone = source.sender_phone_e164 ?? "";
    defaults.email = source.sender_email ?? "";
    defaults.source = "web_form";
  }
  const linkable = source && !source.customer ? source.id : undefined;

  return (
    <>
      <PageHeader
        title="Nouveau client"
        description={
          linkable
            ? "Fiche préremplie depuis une demande du site : elle y sera rattachée."
            : "Le téléphone est enregistré au format international (+221…)."
        }
      />
      <Card>
        <CardContent>
          <CustomerForm defaultValues={defaults} messageId={linkable} />
        </CardContent>
      </Card>
    </>
  );
}
