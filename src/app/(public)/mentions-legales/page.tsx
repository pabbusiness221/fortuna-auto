import type { Metadata } from "next";

import { LegalPage, ToComplete } from "@/components/site/legal-page";
import { pageMetadata } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";
import { formatSenegalDisplay } from "@/utils/phone";

export const metadata: Metadata = pageMetadata({
  title: "Mentions légales",
  description:
    "Mentions légales du site FORTUNA AUTO : éditeur du site, hébergement, propriété intellectuelle et informations sur les prix des véhicules.",
  path: "/mentions-legales",
});

/** Mentions légales (FA-029, section 4.11) : lues dans les paramètres de l'entreprise. */
export default async function MentionsLegalesPage() {
  const s = await getPublicSettings();
  const rows: [string, React.ReactNode][] = [
    ["Raison sociale", <ToComplete key="l" value={s.legalName} />],
    ["Forme juridique", <ToComplete key="f" value={s.legalForm} />],
    ["Nom commercial", s.companyName],
    ["NINEA", <ToComplete key="n" value={s.ninea} />],
    ["RCCM", <ToComplete key="r" value={s.rccm} />],
    ["Adresse", <ToComplete key="a" value={s.address} />],
    [
      "Téléphone",
      [s.phoneE164, s.phoneSecondaryE164]
        .filter((p): p is string => Boolean(p))
        .map((p) => `+221 ${formatSenegalDisplay(p)}`)
        .join(" / "),
    ],
    ["E-mail", <ToComplete key="e" value={s.contactEmail} />],
    ["Directeur de la publication", <ToComplete key="d" value={s.publicationDirector} />],
  ];
  const complete = Boolean(s.legalName && s.ninea && s.rccm && s.address);

  return (
    <LegalPage title="Mentions légales" provisional={!complete}>
      <section>
        <h2>Éditeur du site</h2>
        <dl className="mt-4 divide-y divide-black/10 border-y border-black/10">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr]">
              <dt className="text-brand-gray-dark/70">{label}</dt>
              <dd className="text-brand-black">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>Hébergement</h2>
        <p>
          Site hébergé par Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis
          (vercel.com).
        </p>
        <p>
          Base de données et fichiers hébergés par Supabase Inc. (supabase.com), sur des serveurs
          situés dans l&apos;Union européenne.
        </p>
      </section>

      <section>
        <h2>Propriété intellectuelle</h2>
        <p>
          Le nom, le logo, les textes et les photographies de ce site appartiennent à{" "}
          {s.companyName} ou à leurs auteurs. Toute reproduction sans autorisation est interdite.
        </p>
      </section>

      <section>
        <h2>Prix et informations sur les véhicules</h2>
        <p>
          Les prix sont affichés dans la devise indiquée sur chaque fiche (F CFA ou euro), sans
          conversion. Les caractéristiques sont communiquées à titre indicatif et confirmées lors de
          la réservation ou de la vente.
        </p>
      </section>
    </LegalPage>
  );
}
