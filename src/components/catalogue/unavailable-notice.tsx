import { ContactButtons } from "@/components/layout/contact-buttons";

/** Catalogue momentanément injoignable : le visiteur garde un moyen de contact direct. */
export function UnavailableNotice({ phoneE164 }: { phoneE164: string }) {
  return (
    <div role="status" className="bg-brand-gray-light mx-auto max-w-xl rounded-xl p-8 text-center">
      <p className="text-brand-black font-semibold">Le catalogue est momentanément indisponible.</p>
      <p className="text-brand-gray-dark/80 mt-2 text-sm">
        Réessayez dans quelques instants, ou contactez-nous directement.
      </p>
      <ContactButtons phoneE164={phoneE164} className="mt-6" />
    </div>
  );
}
