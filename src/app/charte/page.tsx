import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommercialDocument } from "@/components/documents/commercial-document";
import { ContactButtons } from "@/components/layout/contact-buttons";
import { Logo } from "@/components/layout/logo";
import { Section } from "@/components/layout/section";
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
  { name: "Noir profond", hex: brandColors.black, usage: "Fonds, navigation", text: "text-white" },
  {
    name: "Or principal",
    hex: brandColors.gold,
    usage: "Accents de marque",
    text: "text-brand-black",
  },
  {
    name: "Or champagne",
    hex: brandColors.champagne,
    usage: "Boutons, détails",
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

      {/* Maquette : en-tête + bannière d'accueil (FA-020, FA-022 au Sprint 5) */}
      <div className="dark bg-brand-black text-white">
        <header className="container-page flex items-center justify-between py-5">
          <Logo variant="wordmark" tone="light" />
          <nav
            className="hidden items-center gap-8 text-sm text-white/80 lg:flex"
            aria-label="Maquette"
          >
            <span>Véhicules</span>
            <span>Importation</span>
            <span>Courtage</span>
            <span>Contact</span>
          </nav>
          <Button size="sm">WhatsApp</Button>
        </header>
        <div className="container-page grid items-center gap-10 pt-6 pb-16 md:pt-12 md:pb-24 lg:grid-cols-2">
          <div>
            <p className="text-brand-gold text-xs font-bold tracking-[0.3em] uppercase">
              Vente · Courtage · Importation · Pièces détachées
            </p>
            <h1 className="font-display mt-4 text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl lg:text-6xl">
              Le véhicule qui vous ressemble,{" "}
              <span className="text-brand-champagne">sans compromis.</span>
            </h1>
            <p className="font-script text-brand-champagne mt-4 text-3xl sm:text-4xl">{slogan}</p>
            <p className="mt-6 max-w-lg text-white/75">
              Véhicules neufs et d&apos;occasion, sélectionnés et importés d&apos;Europe,
              d&apos;Asie, d&apos;Amérique et des Émirats, disponibles au Sénégal.
            </p>
            <ContactButtons phoneE164={phoneE164} className="mt-8 max-w-md" />
          </div>
          <div className="ring-brand-gold/30 overflow-hidden rounded-2xl bg-white p-4 shadow-2xl ring-1">
            <Logo variant="full" preload />
          </div>
        </div>
      </div>

      <Section
        tone="muted"
        eyebrow="Notre sélection"
        title="Véhicules disponibles"
        intro="Maquette des cartes du catalogue (FA-068) : la photo occupe la place centrale, l'or reste un accent."
      >
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {demoVehicles.map((v) => (
            <VehicleCard key={v.reference} vehicle={v} />
          ))}
        </div>
      </Section>

      <Section
        eyebrow="FA-013"
        title="Couleurs"
        intro="L'or est un accent, jamais la couleur dominante. Or principal en texte : uniquement sur fond noir."
      >
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-7">
          {swatches.map((s) => (
            <li key={s.hex} className="overflow-hidden rounded-xl border border-black/10">
              <div
                className={`flex h-24 items-end p-3 font-mono text-xs ${s.text}`}
                style={{ backgroundColor: s.hex }}
              >
                {s.hex}
              </div>
              <div className="p-3">
                <p className="text-brand-black text-sm font-semibold">{s.name}</p>
                <p className="text-brand-gray-dark/70 text-xs">{s.usage}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="muted" eyebrow="FA-014" title="Typographies">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <p className="text-brand-gray-dark/70 text-xs">Titres – Archivo élargi</p>
            <p className="font-display text-brand-black mt-2 text-3xl font-bold tracking-tight">
              Importation premium
            </p>
          </div>
          <div>
            <p className="text-brand-gray-dark/70 text-xs">Texte courant – Manrope</p>
            <p className="mt-2 text-base">
              Chaque véhicule est inspecté, documenté et présenté avec son historique avant
              d&apos;être proposé à nos clients.
            </p>
          </div>
          <div>
            <p className="text-brand-gray-dark/70 text-xs">Slogan uniquement – Great Vibes</p>
            <p className="font-script text-brand-gold-deep mt-2 text-4xl">{slogan}</p>
          </div>
        </div>
      </Section>

      <Section eyebrow="FA-012, FA-016" title="Logos et composants">
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-8 rounded-xl border border-black/10 p-6">
              <Logo variant="wordmark" tagline />
              <Logo variant="icon" size={56} />
            </div>
            <div className="bg-brand-black flex flex-wrap items-center gap-8 rounded-xl p-6">
              <Logo variant="wordmark" tone="light" tagline />
            </div>
            <p className="text-brand-gray-dark/70 text-xs">
              Logotype et icône provisoires : à redessiner à partir du fichier original de {name}.
            </p>
          </div>
          <div className="space-y-6">
            <div className="flex flex-wrap gap-3">
              <Button>Réserver ce véhicule</Button>
              <Button variant="secondary">Demander une importation</Button>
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
        eyebrow="FA-019"
        title="Documents commerciaux"
        intro="Modèle commun : confirmation de réservation, reçu de paiement et facture. Imprimable au format A4."
      >
        <CommercialDocument
          kind="reservation_confirmation"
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
