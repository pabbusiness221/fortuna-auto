import { BrokerageRequestForm } from "@/components/brokerage/brokerage-request-form";
import { getMyCustomer } from "@/features/account/queries";
import { getCurrentUser } from "@/features/auth/session";
import type { BrokerageKind } from "@/features/brokerage/labels";
import { listOriginCountries } from "@/features/imports/reference-queries";

/**
 * FA-089, FA-090, FA-246 : formulaire de demande (courtage ou importation), prérempli pour un
 * client connecté. À placer sous `<Suspense>` : il lit la session.
 */
export async function BrokerageFormSection({ kind }: { kind: BrokerageKind }) {
  const [user, countries] = await Promise.all([getCurrentUser(), listOriginCountries()]);
  const customer = user?.role === "customer" ? await getMyCustomer(user.id) : null;
  return (
    <BrokerageRequestForm
      countries={countries}
      kind={kind}
      defaults={{
        firstName: customer?.first_name ?? "",
        lastName: customer?.last_name ?? "",
        phone: customer?.phone_e164 ?? "",
        email: customer?.email ?? (user?.role === "customer" ? (user.email ?? "") : ""),
      }}
      signedIn={user?.role === "customer"}
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined}
    />
  );
}
