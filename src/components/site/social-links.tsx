import type { ReactNode } from "react";

import {
  filledSocialLinks,
  type SocialLinks,
  type SocialNetwork,
} from "@/features/site/business-profile";

/** Pictogrammes simplifiés des réseaux (décoratifs : le libellé est porté par le lien). */
const ICONS: Record<SocialNetwork, ReactNode> = {
  facebook: (
    <path
      fill="currentColor"
      d="M13.5 21v-7.2h2.4l.4-2.9h-2.8V9.1c0-.8.2-1.4 1.4-1.4h1.5V5.1c-.3 0-1.1-.1-2.2-.1-2.2 0-3.6 1.3-3.6 3.7v2.2H8.1v2.9h2.5V21h2.9Z"
    />
  ),
  instagram: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </g>
  ),
  tiktok: (
    <path
      fill="currentColor"
      d="M16.6 3c.3 2.1 1.6 3.6 3.9 3.8v2.9a7 7 0 0 1-3.9-1.2v6.2a5.6 5.6 0 1 1-5.6-5.6c.3 0 .6 0 .9.1v3a2.7 2.7 0 1 0 1.8 2.5V3h2.9Z"
    />
  ),
  youtube: (
    <>
      <path
        fill="currentColor"
        d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8Z"
      />
      <path fill="var(--color-brand-black, #101010)" d="m10 15 5.2-3L10 9v6Z" />
    </>
  ),
};

/**
 * Réseaux sociaux de l'entreprise (FA-215) : seuls les réseaux renseignés dans les paramètres
 * sont affichés ; rien quand aucun ne l'est. Liens externes en `noopener noreferrer`.
 */
export function SocialLinksList({
  links,
  companyName,
}: {
  links: SocialLinks;
  companyName: string;
}) {
  const filled = filledSocialLinks(links);
  if (filled.length === 0) return null;
  return (
    <ul className="mt-5 flex gap-3" aria-label="Réseaux sociaux">
      {filled.map((network) => (
        <li key={network.key}>
          <a
            href={network.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${companyName} sur ${network.label} (nouvel onglet)`}
            className="hover:border-brand-gold hover:text-brand-gold flex size-10 items-center justify-center rounded-full border border-white/20 text-white/80 transition-colors"
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-5">
              {ICONS[network.key]}
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
