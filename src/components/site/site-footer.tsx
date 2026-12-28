import { cacheLife } from "next/cache";
import Link from "next/link";

import { Logo } from "@/components/layout/logo";
import { brandPath } from "@/features/catalogue/brands";
import type { PublicSettings } from "@/features/site/settings";
import { formatSenegalDisplay, telLink, whatsappLink } from "@/utils/phone";

import { CUSTOMER_AREA, LEGAL_NAV, MAIN_NAV, SECONDARY_NAV } from "./navigation";
import { SocialLinksList } from "./social-links";

/** Année du copyright : calculée une fois par jour, la page reste prérendue. */
async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

/** Pied de page (FA-023) : coordonnées (section 4.1, point 14), navigation et pages légales. */
export async function SiteFooter({
  settings,
  brands,
}: {
  settings: PublicSettings;
  /** Marques ayant au moins un véhicule publié (FA-212). */
  brands: { slug: string; name: string }[];
}) {
  const year = await currentYear();

  // Rendu différé hors écran (audit BUG-008, FA-265).
  return (
    <footer className="dark bg-brand-black render-later text-white">
      <div className="container-page">
        <div className="grid gap-10 border-t border-white/15 pt-14 pb-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.2fr_1fr]">
          {/* Logo complet officiel : fond clair obligatoire, d'où la carte blanche. */}
          <div>
            <div className="w-full max-w-xs overflow-hidden rounded-md bg-white p-3">
              <Logo variant="full" />
            </div>
          </div>

          <nav aria-label="Pages du site">
            <h2 className="font-display text-base font-semibold">Le site</h2>
            <ul className="mt-4 space-y-2.5 text-base max-sm:columns-2">
              {[...MAIN_NAV, ...SECONDARY_NAV, CUSTOMER_AREA].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-white/80 hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h2 className="font-display text-base font-semibold">Nous contacter</h2>
            <ul className="mt-4 space-y-2.5 text-base text-white/80">
              {/* FA-249 : un seul libellé « Tél. », les numéros à la suite. */}
              <li className="tabular-nums">
                Tél.{" "}
                <a href={telLink(settings.phoneE164)} className="hover:text-white">
                  {formatSenegalDisplay(settings.phoneE164)}
                </a>
                {settings.phoneSecondaryE164 ? (
                  <>
                    <span aria-hidden className="mx-1.5 text-white/40">
                      ·
                    </span>
                    <span className="sr-only"> ou </span>
                    <a href={telLink(settings.phoneSecondaryE164)} className="hover:text-white">
                      {formatSenegalDisplay(settings.phoneSecondaryE164)}
                    </a>
                  </>
                ) : null}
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
            <SocialLinksList links={settings.social} companyName={settings.companyName} />
          </div>

          <nav aria-label="Informations légales">
            <h2 className="font-display text-base font-semibold">Informations</h2>
            <ul className="mt-4 space-y-2.5 text-base">
              {LEGAL_NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-white/80 hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
      {brands.length > 0 && (
        <nav aria-label="Marques du catalogue" className="border-t border-white/15">
          <ul className="container-page flex flex-wrap gap-x-4 gap-y-2 py-5 text-sm">
            {brands.map((b) => (
              <li key={b.slug}>
                <Link href={brandPath(b.slug)} className="text-white/60 hover:text-white">
                  Voitures {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="border-t border-white/15">
        <p className="container-page py-5 text-center text-xs text-white/60">
          © {year} {settings.legalName ?? settings.companyName}. Vente · Courtage · Importation ·
          Pièces détachées.
        </p>
      </div>
    </footer>
  );
}
