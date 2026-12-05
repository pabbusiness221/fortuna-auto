import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { GeneralSettingsForm } from "@/components/admin/settings/general-settings-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/features/auth/session";
import { getGeneralSettings } from "@/features/settings/queries";
import { formatDateTime } from "@/utils/dates";

export const metadata: Metadata = { title: "Paramètres" };

/** Autres réglages, chacun sur la page de son module. */
const SETTINGS_LINKS = [
  {
    href: "/admin/parametres/mise-en-ligne",
    label: "Mise en ligne",
    hint: "Points bloquants et vérifications avant l'ouverture au public.",
  },
  {
    href: "/admin/ventes/parametres",
    label: "Facturation et mentions légales",
    hint: "Raison sociale, NINEA, RCCM, adresse, mention fiscale.",
  },
  {
    href: "/admin/reservations/parametres",
    label: "Réservations",
    hint: "Acomptes, délais de validité et de paiement, conditions.",
  },
  {
    href: "/admin/importations/parametres",
    label: "Importations et taux de change",
    hint: "Règles d'importation datées, taux de change figés.",
  },
  {
    href: "/admin/importations/fournisseurs",
    label: "Fournisseurs et pays d'origine",
    hint: "Partenaires et pays proposés à l'achat.",
  },
  {
    href: "/admin/vehicules/referentiels",
    label: "Marques, modèles et catégories",
    hint: "Référentiels du catalogue.",
  },
  { href: "/admin/temoignages", label: "Témoignages", hint: "Avis clients affichés sur le site." },
  { href: "/admin/utilisateurs", label: "Utilisateurs", hint: "Comptes du personnel et rôles." },
  {
    href: "/admin/journal",
    label: "Journal d'activité",
    hint: "Historique des opérations sensibles.",
  },
] as const;

/** Paramètres généraux (FA-134) : Super administrateur ; les autres réglages sont regroupés ici. */
export default async function SettingsPage() {
  await requirePermission("/admin/parametres", "administration", "full");
  const settings = await getGeneralSettings();

  return (
    <>
      <PageHeader
        title="Paramètres"
        description="Coordonnées affichées sur le site public et accès aux réglages de chaque module."
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Coordonnées de l&apos;entreprise</CardTitle>
          </CardHeader>
          <CardContent>
            {settings ? (
              <>
                <GeneralSettingsForm defaults={settings} />
                {settings.updatedAt ? (
                  <p className="text-muted-foreground mt-4 text-xs">
                    Dernière modification : {formatDateTime(settings.updatedAt)}
                  </p>
                ) : null}
              </>
            ) : (
              <p role="alert" className="text-sm">
                Paramètres indisponibles. Réessayez dans un instant.
              </p>
            )}
          </CardContent>
        </Card>
        <nav aria-label="Autres réglages">
          <ul className="grid gap-2">
            {SETTINGS_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="hover:border-brand-gold block rounded-xl border bg-white p-4 transition-colors"
                >
                  <span className="block text-sm font-semibold">{l.label}</span>
                  <span className="text-muted-foreground block text-xs">{l.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
