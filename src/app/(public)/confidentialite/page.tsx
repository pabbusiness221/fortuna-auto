import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/site/legal-page";
import { pageMetadata } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";

export const metadata: Metadata = pageMetadata({
  title: "Politique de confidentialité et de cookies",
  description:
    "Comment FORTUNA AUTO collecte, utilise et protège vos données personnelles : responsable du traitement, hébergement, cookies et exercice de vos droits.",
  path: "/confidentialite",
});

/**
 * Politique de confidentialité et de cookies (FA-029, sections 4.11 et 14.4). Les durées de
 * conservation et les formalités auprès de la CDP restent à valider.
 */
export default async function ConfidentialitePage() {
  const s = await getPublicSettings();

  return (
    <LegalPage
      title="Politique de confidentialité et de cookies"
      intro="Les données que vous nous confiez et la façon dont nous les protégeons."
    >
      <section>
        <h2>Responsable du traitement</h2>
        <p>
          {s.legalName ?? s.companyName}
          {s.address ? `, ${s.address}` : ""}.
        </p>
      </section>

      <section>
        <h2>Données collectées</h2>
        <ul>
          <li>
            Formulaires (contact, courtage, importation, réservation) : nom, téléphone, adresse
            e-mail facultative et contenu de votre demande.
          </li>
          <li>Espace client : vos dossiers, réservations, paiements et documents.</li>
          <li>
            Sécurité : une empreinte chiffrée de votre adresse IP, conservée 24 heures, pour limiter
            les envois abusifs.
          </li>
        </ul>
      </section>

      <section>
        <h2>Utilisation</h2>
        <p>
          Vos données servent uniquement à répondre à vos demandes, à gérer vos réservations et
          achats, et à respecter nos obligations légales. Elles ne sont ni vendues ni cédées.
        </p>
      </section>

      <section>
        <h2>Hébergement et transferts</h2>
        <p>
          Nos prestataires d&apos;hébergement (Vercel, Supabase) disposent de serveurs situés hors
          du Sénégal. Ce transfert est encadré conformément à la réglementation sénégalaise sur la
          protection des données personnelles et examiné avec la Commission de protection des
          données personnelles (CDP).
        </p>
      </section>

      <section>
        <h2>Mesure d&apos;audience</h2>
        <p>
          Pour améliorer le site, nous utilisons Vercel Web Analytics et Vercel Speed Insights, des
          outils de mesure d&apos;audience et de performance sans cookie : ils ne déposent aucun
          traceur sur votre appareil et ne servent pas à vous identifier. Ils comptent les pages
          consultées (adresse de la page, sans ses paramètres), le type d&apos;appareil, le
          navigateur et le pays, et mesurent la vitesse d&apos;affichage. Aucune mesure n&apos;est
          réalisée dans l&apos;espace client ni dans l&apos;administration.
        </p>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>
          Le site n&apos;utilise aucun cookie publicitaire ni de mesure d&apos;audience. Seuls des
          cookies techniques sont déposés lorsque vous vous connectez à votre espace, pour maintenir
          votre session. Une vérification anti-robot peut être affichée sur les formulaires.
        </p>
      </section>

      <section>
        <h2>Vos droits</h2>
        <p>
          Vous pouvez demander l&apos;accès, la rectification ou la suppression de vos données en{" "}
          <Link href="/contact" className="text-brand-gold-deep underline">
            nous contactant
          </Link>
          . Vous pouvez également saisir la CDP.
        </p>
      </section>
    </LegalPage>
  );
}
