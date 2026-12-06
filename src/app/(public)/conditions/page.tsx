import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/site/legal-page";
import { pageMetadata } from "@/features/seo/metadata";
import { getPublicSettings } from "@/features/site/settings";

export const metadata: Metadata = pageMetadata({
  title: "Conditions générales et conditions de réservation",
  description:
    "Conditions générales de FORTUNA AUTO : véhicules et prix affichés, réservation en ligne, acompte, retrait du véhicule au point de vente et contact.",
  path: "/conditions",
});

/**
 * Conditions générales et conditions de réservation (FA-029, section 4.11). Ne reprend que les
 * règles du cahier des charges ; l'acompte, la durée de validité et les conditions
 * d'annulation et de remboursement restent à fixer par le propriétaire et un juriste.
 */
export default async function ConditionsPage() {
  const s = await getPublicSettings();

  return (
    <LegalPage
      title="Conditions générales et conditions de réservation"
      intro={`Règles applicables aux demandes, réservations et ventes de véhicules ${s.companyName}.`}
    >
      <section>
        <h2>1. Objet</h2>
        <p>
          Ces conditions encadrent la consultation du catalogue, les demandes (contact, courtage,
          importation), la réservation et l&apos;achat de véhicules auprès de {s.companyName}.
        </p>
      </section>

      <section>
        <h2>2. Véhicules et prix</h2>
        <ul>
          <li>Seuls les véhicules publiés au catalogue sont proposés à la réservation.</li>
          <li>
            Chaque prix est exprimé dans sa devise d&apos;origine (F CFA ou euro), sans conversion
            implicite.
          </li>
          <li>
            Un véhicule peut être disponible au point de vente, en cours d&apos;importation, réservé
            ou vendu : son statut figure sur sa fiche.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Réservation</h2>
        <ul>
          <li>
            Un véhicule ne peut faire l&apos;objet que d&apos;une seule réservation confirmée.
          </li>
          <li>
            La réservation devient effective après confirmation du paiement de l&apos;acompte par{" "}
            {s.companyName}.
          </li>
          <li>
            Le montant de l&apos;acompte, la durée de validité de la réservation et les conditions
            d&apos;annulation et de remboursement seront précisés ici avant l&apos;ouverture de la
            réservation en ligne.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Retrait du véhicule</h2>
        <p>
          Le véhicule est remis au point de vente ; aucune livraison à domicile n&apos;est proposée.
          Documents à fournir et modalités de remise des clés :{" "}
          <Link href="/contact#retrait" className="text-brand-gold-deep underline">
            page Contact
          </Link>
          .
        </p>
      </section>

      <section>
        <h2>5. Contact</h2>
        <p>
          Pour toute question sur ces conditions,{" "}
          <Link href="/contact" className="text-brand-gold-deep underline">
            contactez-nous
          </Link>
          .
        </p>
      </section>
    </LegalPage>
  );
}
