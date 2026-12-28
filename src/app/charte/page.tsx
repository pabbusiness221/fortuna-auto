import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommercialDocument } from "@/components/documents/commercial-document";
import { ContactButtons } from "@/components/layout/contact-buttons";
import { Logo } from "@/components/layout/logo";
import { Section } from "@/components/layout/section";
import { ImportMap } from "@/components/site/import-map";
import { Button } from "@/components/ui/button";
import { CommercialStatusBadge } from "@/components/vehicles/commercial-status-badge";
import { VehicleCard, type VehicleCardData } from "@/components/vehicles/vehicle-card";
import { COMMERCIAL_STATUSES } from "@/features/vehicles/status";
import { brandColors } from "@/lib/brand";
import { businessDefaults } from "@/lib/business-defaults";
import { SALE_CURRENCIES } from "@/utils/money";

/*
 * Charte graphique et maquettes (Sprint 1, EPIC 02) – page interne de validation.
 * Hors de l'arborescence publique : non indexée et indisponible en production.
 * Toutes les données affichées sont FICTIVES.
 */
export const metadata: Metadata = {
  title: "Charte graphique (interne)",
  robots: { index: false, follow: false },
};

const swatches = [
  {
    name: "Noir profond",
    hex: brandColors.black,
    usage: "Texte, actions, pied de page",
    text: "text-white",
  },
  {
    name: "Or principal",
    hex: brandColors.gold,
    usage: "Or du logo : WhatsApp, routes, filets",
    text: "text-brand-black",
  },
  {
    name: "Or champagne",
    hex: brandColors.champagne,
    usage: "Statut « Disponible »",
    text: "text-brand-black",
  },
  {
    name: "Blanc",
    hex: brandColors.white,
    usage: "Fonds, texte sur sombre",
    text: "text-brand-black",
  },
  {
    name: "Gris clair",
    hex: brandColors.grayLight,
    usage: "Sections secondaires",
    text: "text-brand-black",
  },
  { name: "Gris foncé", hex: brandColors.grayDark, usage: "Textes, surfaces", text: "text-white" },
  {
    name: "Or assombri",
    hex: brandColors.goldDeep,
    usage: "Petits textes dorés sur clair",
    text: "text-white",
  },
];

const demoVehicles: VehicleCardData[] = [
  {
    reference: "FA-2026-0001",
    brand: "Mercedes-Benz",
    model: "Classe E",
    version: "E 300 AMG Line",
    year: 2023,
    condition: "used",
    mileageKm: 28_500,
    fuel: "Essence",
    transmission: "Automatique",
    priceMinor: 32_500_000,
    currency: SALE_CURRENCIES.XOF,
    commercialStatus: "available",
  },
  {
    reference: "FA-2026-0002",
    brand: "Toyota",
    model: "Land Cruiser",
    version: "VX 3.3 D",
    year: 2025,
    condition: "new",
    fuel: "Diesel",
    transmission: "Automatique",
    priceMinor: 8_950_000,
    currency: SALE_CURRENCIES.EUR,
    commercialStatus: "in_import",
  },
  {
    reference: "FA-2026-0003",
    brand: "Hyundai",
    model: "Tucson",
    version: "Hybride Executive",
    year: 2024,
    condition: "used",
    mileageKm: 12_000,
    fuel: "Hybride",
    transmission: "Automatique",
    priceMinor: 21_000_000,
    currency: SALE_CURRENCIES.XOF,
    commercialStatus: "reserved",
  },
];

export default function CharteGraphiquePage() {
  if (process.env.NEXT_PUBLIC_APP_ENV === "production") notFound();

  const { name, slogan, phoneE164 } = businessDefaults;

  return (
    <main className="bg-white">
      <div className="bg-brand-gold/15 text-brand-black px-4 py-2 text-center text-xs font-semibold">
        Page interne de validation – Sprint 1 · Données fictives · Non publiée en production
      </div>

      {/* La plaque du logo et la carte vue de Dakar : les deux signes propres à AXIS AUTO (FA-280). */}
      <div className="dark bg-brand-black overflow-hidden text-white">
        <div className="container-page grid items-center gap-10 py-12 lg:grid-cols-2">
          <div>
            <Logo variant="wordmark" tone="light" />
            <h1 className="font-display mt-8 text-4xl leading-[1.04] font-semibold text-balance sm:text-5xl">
              Charte graphique
            </h1>
            <p className="mt-4 text-lg text-white/75">{slogan}</p>
            <ContactButtons phoneE164={phoneE164} className="mt-8 max-w-md" />
          </div>
          <ImportMap />
        </div>
      </div>

      <Section
        tone="muted"
        title="Véhicules disponibles"
        intro="Présentation du catalogue (FA-068) : la photo d'abord, sans cadre ni ombre."
      >
        <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {demoVehicles.map((v) => (
            <VehicleCard key={v.reference} vehicle={v} />
          ))}
        </div>
      </Section>

      <Section
        title="Couleurs"
        intro="L'or est un accent, jamais la couleur dominante. Or principal en texte : uniquement sur fond noir."
      >
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
          {swatches.map((s) => (
            <li key={s.hex} className="overflow-hidden rounded-md border">
              <div
                className={`flex h-24 items-end p-3 font-mono text-xs ${s.text}`}
                style={{ backgroundColor: s.hex }}
              >
                {s.hex}
              </div>
              <div className="p-3">
                <p className="text-brand-black text-sm font-semibold">{s.name}</p>
                <p className="text-muted-foreground text-xs">{s.usage}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        tone="muted"
        title="Typographies"
        intro="Archivo est la police du logotype. Une seule police pour tout le site : la largeur fait la différence."
      >
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <p className="text-muted-foreground text-sm">Titres : Archivo élargi (120 %)</p>
            <p className="font-display mt-2 text-3xl leading-tight font-semibold">
              Votre voiture importée
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">Textes : Archivo, largeur normale</p>
            <p className="mt-2 text-lg">
              Vous nous décrivez la voiture souhaitée et votre budget. Rien n&apos;est acheté sans
              votre validation.
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-sm">
              Slogan des documents commerciaux : Great Vibes
            </p>
            <p className="font-script text-brand-gold-deep mt-2 text-4xl">{slogan}</p>
          </div>
        </div>
      </Section>

      <Section title="Logos et composants">
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-8 rounded-md border p-6">
              <Logo variant="wordmark" tagline />
              <Logo variant="icon" size={56} />
            </div>
            <div className="bg-brand-black flex flex-wrap items-center gap-8 rounded-md p-6">
              <Logo variant="wordmark" tone="light" tagline />
            </div>
            <p className="text-muted-foreground text-xs">
              Logotype et icône provisoires : à redessiner à partir du fichier original de {name}.
            </p>
          </div>
          <div className="space-y-6">
            <div className="flex flex-wrap gap-3">
              <Button>Réserver ce véhicule</Button>
              <Button variant="secondary">Demander une importation</Button>
              <Button variant="gold">Écrire sur WhatsApp</Button>
              <Button variant="plaque">Appeler</Button>
              <Button variant="outline">Voir le catalogue</Button>
              <Button variant="link">En savoir plus</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {COMMERCIAL_STATUSES.map((status) => (
                <CommercialStatusBadge key={status} status={status} />
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section
        tone="dark"
        title="Documents commerciaux"
        intro="Modèle commun : confirmation de réservation, reçu de paiement et facture. Imprimable au format A4."
      >
        <CommercialDocument
          heading="h2"
          kind="reservation_confirmation"
          company={businessDefaults}
          number="RES-2026-000001"
          issuedAt={new Date("2026-12-04T10:00:00Z")}
          customer={{
            name: "Client fictif",
            phoneE164: "+221770000000",
            email: "client@example.com",
          }}
          currency={SALE_CURRENCIES.XOF}
          lines={[
            {
              label: "Mercedes-Benz Classe E 300 AMG Line (2023) – Réf. FA-2026-0001",
              quantity: 1,
              unitMinor: 32_500_000,
            },
          ]}
          paidMinor={1_000_000}
          paymentMethod="Wave"
          notes="Véhicule bloqué jusqu'au 11 décembre 2026, selon les conditions de réservation."
          className="text-left"
        />
      </Section>
    </main>
  );
}
