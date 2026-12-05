import { cacheLife } from "next/cache";
import Link from "next/link";

import { Logo } from "@/components/layout/logo";
import type { PublicSettings } from "@/features/site/settings";
import { formatSenegalDisplay, telLink, whatsappLink } from "@/utils/phone";

import { CUSTOMER_AREA, LEGAL_NAV, MAIN_NAV } from "./navigation";

/** Année du copyright : calculée une fois par jour, la page reste prérendue. */
async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/** Pied de page (FA-023) : coordonnées (section 4.1, point 14), navigation et pages légales. */
export async function SiteFooter({ settings }: { settings: PublicSettings }) {
  const year = await currentYear();

  return (
    <footer className="dark bg-brand-black border-t border-white/10 text-white">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        {/* Logo complet officiel : fond clair obligatoire, d'où la carte blanche. */}
        <div>
          <div className="ring-brand-gold/30 w-full max-w-xs overflow-hidden rounded-2xl bg-white p-3 shadow-xl ring-1">
            <Logo variant="full" />
          </div>
        </div>

        <nav aria-label="Pages du site">
          <h2 className="text-brand-gold text-xs font-bold tracking-[0.25em] uppercase">Le site</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {[...MAIN_NAV, CUSTOMER_AREA].map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-white/75 hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-brand-gold text-xs font-bold tracking-[0.25em] uppercase">
            Nous contacter
          </h2>
          <ul className="mt-4 space-y-2 text-sm text-white/75">
            <li>
              <a href={telLink(settings.phoneE164)} className="hover:text-white">
                Tél. {formatSenegalDisplay(settings.phoneE164)}
              </a>
            </li>
            <li>
              <a
                href={whatsappLink(settings.phoneE164)}
                target="_blank"
                rel="noopener"
                className="hover:text-white"
              >
                WhatsApp
              </a>
            </li>
            {settings.contactEmail && (
              <li>
                <a href={`mailto:${settings.contactEmail}`} className="hover:text-white">
                  {settings.contactEmail}
                </a>
              </li>
            )}
            {settings.address && <li className="whitespace-pre-line">{settings.address}</li>}
            {settings.openingHours && (
              <li className="whitespace-pre-line">{settings.openingHours}</li>
            )}
          </ul>
        </div>

        <nav aria-label="Informations légales">
          <h2 className="text-brand-gold text-xs font-bold tracking-[0.25em] uppercase">
            Informations
          </h2>
          <ul className="mt-4 space-y-2 text-sm">
            {LEGAL_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-white/75 hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-5 text-xs text-white/55">
          © {year} {settings.legalName ?? settings.companyName}. Vente · Courtage · Importation.
        </p>
      </div>
    </footer>
  );
}
