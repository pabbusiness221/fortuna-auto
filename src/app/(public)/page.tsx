import {
  ArrowRight,
  BadgeCheck,
  Globe2,
  KeyRound,
  ListChecks,
  MessageCircle,
  SearchCheck,
  Star,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { ContactButtons } from "@/components/layout/contact-buttons";
import { Section } from "@/components/layout/section";
import { QuickSearchPanel } from "@/components/catalogue/quick-search-panel";
import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { VehicleGrid } from "@/components/catalogue/vehicle-grid";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { CONDITION_PARAMS } from "@/features/catalogue/filters";
import { getCatalogueFacets, listHomeVehicles } from "@/features/catalogue/queries";
import { getPublicSettings, listTestimonials } from "@/features/site/settings";
import heroBackground from "../../../public/images/accueil-fond.jpg";
import { conditionLabels } from "@/features/vehicles/status";
import { formatSenegalDisplay, telLink } from "@/utils/phone";

/** Page d'accueil : titre et description par défaut du site, adresse canonique (FA-145). */
export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Avantages : uniquement des engagements décrits dans le cahier des charges. */
const ADVANTAGES = [
  {
    icon: BadgeCheck,
    title: "Neuf et occasion",
    text: "Une sélection de véhicules neufs et d'occasion, avec leur fiche détaillée et leur référence.",
  },
  {
    icon: Globe2,
    title: "Importation sur mesure",
    text: "Nous importons votre véhicule depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis.",
  },
  {
    icon: SearchCheck,
    title: "Courtage",
    text: "Donnez-nous vos critères et votre budget : nous recherchons le véhicule pour vous.",
  },
  {
    icon: ListChecks,
    title: "Suivi étape par étape",
    text: "De la demande à la remise des clés, chaque étape de votre dossier est suivie et datée.",
  },
  {
    icon: MessageCircle,
    title: "Contact direct",
    text: "Une question ? Écrivez-nous sur WhatsApp ou appelez-nous : un interlocuteur vous répond.",
  },
  {
    icon: KeyRound,
    title: "Retrait au point de vente",
    text: "Votre véhicule vous est remis au point de vente, avec ses documents et ses clés.",
  },
];

/** Page d'accueil (FA-022, section 4.1). */
export default async function HomePage() {
  const [settings, featured, latest, facets, testimonials] = await Promise.all([
    getPublicSettings(),
    listHomeVehicles("featured", 6),
    listHomeVehicles("latest", 6),
    getCatalogueFacets(),
    listTestimonials(3),
  ]);
  const counts = facets.ok ? facets.data.counts : null;

  return (
    <>
      {/* Bannière (section 4.1, points 3 à 5) : photo de fond, message à gauche, recherche rapide à droite. */}
      <section className="dark bg-brand-black relative overflow-hidden text-white">
        {/* Photo de fond : décorative ; voiles sombres pour garder le texte lisible. */}
        <Image
          src={heroBackground}
          alt=""
          fill
          preload
          sizes="100vw"
          placeholder="blur"
          className="pointer-events-none object-cover object-[70%_center]"
        />
        <div
          aria-hidden
          className="from-brand-black/90 via-brand-black/55 max-lg:to-brand-black/50 pointer-events-none absolute inset-0 bg-linear-to-r to-transparent"
        />
        <div
          aria-hidden
          className="from-brand-black pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t to-transparent"
        />
        <div className="container-page relative py-12 md:py-16 lg:pt-0 lg:pb-16">
          {/* Grand écran : le texte occupe le premier écran ; seuls le titre et le nombre de
              véhicules de la recherche dépassent en bas (en-tête 5 rem + 6 rem de panneau). */}
          <div className="max-w-2xl lg:flex lg:min-h-[calc(100svh-11rem)] lg:flex-col lg:justify-center">
            <p className="text-brand-gold text-xs font-bold tracking-[0.3em] uppercase">
              Vente · Courtage · Importation
            </p>
            <h1 className="font-display-wide mt-4 text-4xl leading-[1.05] font-black tracking-tight sm:text-5xl xl:text-6xl">
              Le véhicule qui vous ressemble,{" "}
              <span className="text-brand-champagne">sans compromis.</span>
            </h1>
            <p className="font-script text-brand-champagne mt-4 text-3xl sm:text-4xl">
              {settings.slogan}
            </p>
            <p className="mt-6 max-w-lg text-white/75">
              Véhicules neufs et d&apos;occasion, sélectionnés et importés d&apos;Europe,
              d&apos;Asie, d&apos;Amérique et des Émirats, disponibles au Sénégal.
            </p>
            <ContactButtons
              phoneE164={settings.phoneE164}
              whatsappMessage={`Bonjour ${settings.companyName}, je souhaite des informations.`}
              className="mt-8 max-w-md"
            />
          </div>

          {/* Recherche rapide (point 5) : mène au catalogue filtré. */}
          <form
            action="/vehicules"
            method="get"
            role="search"
            aria-labelledby="recherche-rapide"
            className="ring-brand-gold/30 bg-brand-black/60 mt-10 rounded-2xl p-5 shadow-2xl ring-1 backdrop-blur-md sm:p-8 lg:mt-0 lg:p-6"
          >
            <QuickSearchPanel
              titleId="recherche-rapide"
              title="Trouvez votre véhicule"
              subtitle={
                counts && counts.total > 0
                  ? `${counts.total} véhicule${counts.total > 1 ? "s" : ""} disponible${counts.total > 1 ? "s" : ""} en ce moment.`
                  : "Choisissez vos critères, nous vous montrons les véhicules correspondants."
              }
            >
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:mt-4 lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-end">
                <div className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
                  <label className="text-xs font-semibold text-white/80" htmlFor="q-marque">
                    Marque
                  </label>
                  <NativeSelect id="q-marque" name="marque" defaultValue="">
                    <option value="">Toutes les marques</option>
                    {facets.ok &&
                      facets.data.brands.map((b) => (
                        <option key={b.slug} value={b.slug}>
                          {b.name}
                        </option>
                      ))}
                  </NativeSelect>
                </div>
                <div className="grid gap-1.5">
                  <label className="text-xs font-semibold text-white/80" htmlFor="q-etat">
                    État
                  </label>
                  <NativeSelect id="q-etat" name="etat" defaultValue="">
                    <option value="">Neuf et occasion</option>
                    {Object.entries(CONDITION_PARAMS).map(([param, value]) => (
                      <option key={param} value={param}>
                        {conditionLabels[value]}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid gap-1.5">
                  <label className="text-xs font-semibold text-white/80" htmlFor="q-prix">
                    Budget maximum
                  </label>
                  <NativeSelect id="q-prix" name="prixMax" defaultValue="">
                    <option value="">Tous les budgets</option>
                    {[5_000_000, 10_000_000, 15_000_000, 25_000_000, 40_000_000].map((max) => (
                      <option key={max} value={max}>
                        Jusqu&apos;à {new Intl.NumberFormat("fr-SN").format(max)} F CFA
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="mt-2 h-12 w-full text-base sm:col-span-2 lg:col-span-1 lg:mt-0 lg:h-11 lg:px-10"
                >
                  Rechercher
                </Button>
              </div>
              <Link
                href="/vehicules"
                className="text-brand-champagne mt-4 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
              >
                Voir tout le catalogue <ArrowRight aria-hidden className="size-4" />
              </Link>
            </QuickSearchPanel>
          </form>
        </div>

        {/* Repères : les trois métiers, en une ligne sous la bannière. */}
        <div className="relative border-t border-white/10">
          <ul className="container-page grid gap-4 py-6 text-sm sm:grid-cols-3">
            {(
              [
                [BadgeCheck, "Neuf et occasion", "Fiches détaillées et référencées"],
                [Globe2, "Importation sur mesure", "Europe, Asie, Amérique, Émirats"],
                [SearchCheck, "Courtage", "Nous cherchons selon votre budget"],
              ] as const
            ).map(([Icon, title, text]) => (
              <li key={title} className="flex items-center gap-3">
                <Icon aria-hidden className="text-brand-gold size-6 shrink-0" />
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-white/60">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Sélection (point 6) : véhicules mis en avant depuis l'administration. */}
      {featured.ok && featured.data.length > 0 && (
        <Section tone="muted" eyebrow="Notre sélection" title="Véhicules recommandés">
          <VehicleGrid vehicles={featured.data} />
          <SeeAll />
        </Section>
      )}

      {/* Dernières nouveautés (point 7). */}
      <Section eyebrow="Nouveautés" title="Derniers véhicules arrivés">
        {!latest.ok ? (
          <UnavailableNotice phoneE164={settings.phoneE164} />
        ) : latest.data.length === 0 ? (
          <p className="text-brand-gray-dark/80">
            Notre catalogue est en cours de mise à jour. Contactez-nous pour connaître les véhicules
            disponibles.
          </p>
        ) : (
          <>
            <VehicleGrid vehicles={latest.data} />
            <SeeAll />
          </>
        )}
      </Section>

      {/* Neuf et occasion (point 8). */}
      <Section tone="dark" eyebrow="Notre offre" title="Neuf ou occasion, à vous de choisir">
        <div className="grid gap-6 md:grid-cols-2">
          {(
            [
              ["neuf", "new", "Véhicules neufs", "Des modèles récents, jamais immatriculés."],
              [
                "occasion",
                "used",
                "Véhicules d'occasion",
                "Des véhicules présentés avec leur kilométrage, leur année et leur provenance.",
              ],
            ] as const
          ).map(([param, condition, title, text]) => (
            <Link
              key={param}
              href={`/vehicules?etat=${param}`}
              className="group hover:border-brand-gold/60 rounded-2xl border border-white/15 p-8 transition-colors"
            >
              <h3 className="font-display-wide text-2xl font-extrabold">{title}</h3>
              <p className="mt-3 text-white/75">{text}</p>
              <p className="text-brand-gold mt-6 inline-flex items-center gap-2 font-semibold">
                {counts
                  ? `Voir les ${counts[condition]} véhicule${counts[condition] > 1 ? "s" : ""}`
                  : "Voir les véhicules"}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-1"
                  aria-hidden
                />
              </p>
            </Link>
          ))}
        </div>
      </Section>

      {/* Importation et courtage (points 9 et 10). */}
      <Section tone="muted" eyebrow="Nos services" title="Importation et courtage">
        <div className="grid gap-6 md:grid-cols-2">
          <ServiceTeaser
            href="/importation"
            title="Importation automobile"
            text="Europe, Asie, Amérique, Émirats arabes unis : nous recherchons, achetons, expédions et dédouanons votre véhicule, puis vous le remettons au Sénégal."
          />
          <ServiceTeaser
            href="/courtage"
            title="Courtage automobile"
            text="Marque, modèle, année, budget, carburant : confiez-nous vos critères, nous trouvons le véhicule qui y répond et vous le proposons."
          />
        </div>
      </Section>

      {/* Avantages (point 11). */}
      <Section eyebrow="Pourquoi FORTUNA AUTO" title="Un accompagnement de A à Z">
        <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {ADVANTAGES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="text-brand-gold-deep size-8" aria-hidden />
              <h3 className="font-display text-brand-black mt-4 text-lg font-bold">{title}</h3>
              <p className="text-brand-gray-dark/80 mt-2">{text}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* Témoignages (point 12) : affichés seulement s'il en existe de publiés. */}
      {testimonials.length > 0 && (
        <Section tone="muted" eyebrow="Témoignages" title="Ils nous ont fait confiance">
          <ul className="grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <li key={t.id} className="flex flex-col rounded-2xl bg-white p-6 shadow-xs">
                {t.rating && (
                  <p
                    className="text-brand-gold flex gap-0.5"
                    aria-label={`Note : ${t.rating} sur 5`}
                  >
                    {Array.from({ length: t.rating }, (_, i) => (
                      <Star key={i} className="size-4 fill-current" aria-hidden />
                    ))}
                  </p>
                )}
                <blockquote className="text-brand-gray-dark mt-3 flex-1">« {t.body} »</blockquote>
                <p className="text-brand-black mt-4 text-sm font-semibold">
                  {t.author_name}
                  {t.author_city && (
                    <span className="text-brand-gray-dark/70 font-normal"> · {t.author_city}</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Coordonnées (point 14). */}
      <Section tone="dark" eyebrow="Contact" title="Parlons de votre projet">
        <div className="grid gap-8 md:grid-cols-2 md:items-center">
          <div className="text-white/80">
            <p>
              Appelez-nous au{" "}
              <a href={telLink(settings.phoneE164)} className="text-brand-gold font-semibold">
                {formatSenegalDisplay(settings.phoneE164)}
              </a>{" "}
              ou écrivez-nous sur WhatsApp.
            </p>
            {settings.address && <p className="mt-3 whitespace-pre-line">{settings.address}</p>}
            {settings.openingHours && (
              <p className="mt-3 whitespace-pre-line">{settings.openingHours}</p>
            )}
            <Link
              href="/contact"
              className="text-brand-gold mt-6 inline-flex items-center gap-2 font-semibold"
            >
              Nous écrire <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ContactButtons
            phoneE164={settings.phoneE164}
            whatsappMessage={`Bonjour ${settings.companyName}, je souhaite des informations.`}
          />
        </div>
      </Section>
    </>
  );
}

function SeeAll() {
  return (
    <div className="mt-10 text-center">
      <Button asChild size="lg" variant="outline">
        <Link href="/vehicules">
          Voir tout le catalogue <ArrowRight aria-hidden />
        </Link>
      </Button>
    </div>
  );
}

function ServiceTeaser({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link
      href={href}
      className="group hover:border-brand-gold/60 rounded-2xl border border-black/10 bg-white p-8 transition-colors"
    >
      <h3 className="font-display-wide text-brand-black text-2xl font-extrabold">{title}</h3>
      <p className="text-brand-gray-dark/80 mt-3">{text}</p>
      <p className="text-brand-gold-deep mt-6 inline-flex items-center gap-2 font-semibold">
        En savoir plus
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
      </p>
    </Link>
  );
}
