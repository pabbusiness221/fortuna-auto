import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Globe2,
  Handshake,
  Phone,
  SearchCheck,
  Ship,
  Star,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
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
    title: "Neuf et occasion",
    text: "Une sélection de véhicules neufs et d'occasion, avec leur fiche détaillée et leur référence.",
  },
  {
    title: "Importation sur mesure",
    text: "Nous importons votre véhicule depuis l'Europe, l'Asie, l'Amérique ou les Émirats arabes unis.",
  },
  {
    title: "Courtage",
    text: "Donnez-nous vos critères et votre budget : nous recherchons le véhicule pour vous.",
  },
  {
    title: "Suivi étape par étape",
    text: "De la demande à la remise des clés, chaque étape de votre dossier est suivie et datée.",
  },
  {
    title: "Contact direct",
    text: "Une question ? Écrivez-nous sur WhatsApp ou appelez-nous : un interlocuteur vous répond.",
  },
  {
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
      <section className="bg-background text-foreground relative overflow-hidden">
        {/* Photo de fond : décorative ; voile clair à gauche pour garder le texte lisible (FA-235),
            dégagé à droite pour laisser voir le coucher de soleil et le véhicule (FA-240).
            Image principale (LCP, FA-224) : chargée sans attendre et en priorité haute ; React
            la précharge avec la même priorité, si bien qu'elle n'est demandée qu'une fois.
            Qualité 60 : suffisante sous le voile, nettement plus légère sur mobile. */}
        <Image
          src={heroBackground}
          alt=""
          fill
          loading="eager"
          fetchPriority="high"
          quality={60}
          sizes="100vw"
          placeholder="blur"
          className="animate-settle pointer-events-none object-cover object-[72%_45%]"
        />
        <div
          aria-hidden
          className="from-background via-background/75 max-lg:to-background/60 pointer-events-none absolute inset-0 bg-linear-to-r lg:from-30% lg:via-55% lg:to-transparent lg:to-80%"
        />
        <div
          aria-hidden
          className="from-background pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-linear-to-t to-transparent"
        />
        <div className="container-page relative py-12 md:py-16 lg:pt-0 lg:pb-16">
          {/* Grand écran : le texte occupe le premier écran ; seuls le titre et le nombre de
              véhicules de la recherche dépassent en bas (en-tête 5 rem + 6 rem de panneau + 4 rem
              d'écart entre les boutons de contact et le panneau, FA-240). */}
          <div className="max-w-2xl lg:flex lg:min-h-[calc(100svh-15rem)] lg:flex-col lg:justify-center">
            {/* Titre de la page (FA-211) : le mot-clé, discret ; l'accroche reste affichée en grand. */}
            <h1 className="text-brand-gold-deep animate-rise text-sm font-semibold tracking-[0.25em] uppercase">
              Voitures neuves et d&apos;occasion au Sénégal
            </h1>
            {/* Retours à la ligne équilibrés ; « sans compromis. » reste sur une seule ligne (FA-240). */}
            <p className="font-display animate-rise mt-4 max-w-xl text-4xl leading-tight font-bold text-balance [--step:1] sm:text-5xl xl:text-6xl">
              La voiture qui vous ressemble,{" "}
              <span className="text-gold-gradient whitespace-nowrap">sans compromis.</span>
            </p>
            <p className="font-script text-brand-gold-deep animate-rise mt-4 text-3xl [--step:2] sm:text-4xl">
              {settings.slogan}
            </p>
            <p className="text-muted-foreground animate-rise mt-6 max-w-lg text-lg [--step:3]">
              Vente, courtage et importation de véhicules neufs et d&apos;occasion, sélectionnés et
              importés d&apos;Europe, d&apos;Asie, d&apos;Amérique et des Émirats.
            </p>
            <ContactButtons
              phoneE164={settings.phoneE164}
              phoneSecondaryE164={settings.phoneSecondaryE164}
              whatsappMessage={`Bonjour ${settings.companyName}, je souhaite des informations.`}
              className="animate-rise mt-8 max-w-md [--step:4]"
            />
          </div>

          {/* Recherche rapide (point 5) : mène au catalogue filtré. */}
          <form
            action="/vehicules"
            method="get"
            role="search"
            aria-labelledby="recherche-rapide"
            className="bg-background/95 shadow-gold animate-rise mt-14 rounded-2xl border p-5 backdrop-blur-md [--step:5] sm:mt-16 sm:p-8 lg:p-6"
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
                  <label className="text-muted-foreground text-xs font-semibold" htmlFor="q-marque">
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
                  <label className="text-muted-foreground text-xs font-semibold" htmlFor="q-etat">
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
                  <label className="text-muted-foreground text-xs font-semibold" htmlFor="q-prix">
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
                className="decoration-brand-gold mt-4 inline-flex items-center gap-1 text-sm font-semibold underline decoration-2 underline-offset-4"
              >
                Voir tout le catalogue <ArrowRight aria-hidden className="size-4" />
              </Link>
            </QuickSearchPanel>
          </form>
        </div>

        {/* Repères : les trois métiers, en une ligne sous la bannière. */}
        <div className="relative border-t">
          <ul className="container-page grid gap-4 py-6 text-sm sm:grid-cols-3">
            {(
              [
                [BadgeCheck, "Neuf et occasion", "Fiches détaillées et référencées"],
                [Globe2, "Importation sur mesure", "Europe, Asie, Amérique, Émirats"],
                [SearchCheck, "Courtage", "Nous cherchons selon votre budget"],
              ] as const
            ).map(([Icon, title, text], i) => (
              <li
                key={title}
                data-reveal
                suppressHydrationWarning
                style={{ "--step": i } as CSSProperties}
                className="flex items-center gap-3"
              >
                <Icon aria-hidden className="text-brand-gold-deep size-6 shrink-0" />
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="text-muted-foreground block">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Sélection (point 6) : véhicules mis en avant depuis l'administration. */}
      {featured.ok && featured.data.length > 0 && (
        <Section tone="muted" eyebrow="Notre sélection" title="Véhicules recommandés">
          <VehicleGrid vehicles={featured.data} layout="carousel" />
          <SeeAll />
        </Section>
      )}

      {/* Dernières nouveautés (point 7). */}
      <Section eyebrow="Nouveautés" title="Derniers véhicules arrivés">
        {!latest.ok ? (
          <UnavailableNotice
            phoneE164={settings.phoneE164}
            phoneSecondaryE164={settings.phoneSecondaryE164}
          />
        ) : latest.data.length === 0 ? (
          <p className="text-brand-gray-dark/80">
            Notre catalogue est en cours de mise à jour. Contactez-nous pour connaître les véhicules
            disponibles.
          </p>
        ) : (
          <>
            <VehicleGrid vehicles={latest.data} layout="carousel" />
            <SeeAll />
          </>
        )}
      </Section>

      {/* Neuf et occasion (point 8) : deux grands panneaux menant au catalogue filtré. */}
      <Section tone="dark" eyebrow="Notre offre" title="Neuf ou occasion, à vous de choisir">
        <div className="grid gap-px overflow-hidden rounded-2xl bg-white/10 md:grid-cols-2">
          {(
            [
              ["neuf", "new", "Véhicules neufs", "Des modèles récents, jamais immatriculés."],
              [
                "occasion",
                "used",
                "Véhicules d'occasion",
                "Présentés avec leur kilométrage, leur année et leur provenance.",
              ],
            ] as const
          ).map(([param, condition, title, text], i) => (
            <Link
              key={param}
              href={`/vehicules?etat=${param}`}
              data-reveal
              suppressHydrationWarning
              style={{ "--step": i } as CSSProperties}
              className="group bg-brand-black relative isolate flex flex-col overflow-hidden p-8 sm:p-10"
            >
              {/* Fond doré qui monte au survol. */}
              <span
                aria-hidden
                className="bg-brand-gold absolute inset-0 -z-10 origin-bottom scale-y-0 transition-transform duration-500 ease-out group-hover:scale-y-100 motion-reduce:transition-none"
              />
              <span>
                <span className="font-display group-hover:text-brand-black block text-2xl font-bold transition-colors duration-500">
                  {title}
                </span>
                <span className="group-hover:text-brand-black/75 mt-2 block text-white/70 transition-colors duration-500">
                  {text}
                </span>
                <span className="text-brand-gold group-hover:text-brand-black mt-6 inline-flex items-center gap-2 font-semibold transition-colors duration-500">
                  {counts
                    ? `Voir ${counts[condition] > 1 ? `les ${counts[condition]} véhicules` : "le véhicule"}`
                    : "Voir les véhicules"}
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-1"
                    aria-hidden
                  />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </Section>

      {/* Importation et courtage (points 9 et 10). */}
      <Section tone="muted" eyebrow="Nos services" title="Importation et courtage">
        <div className="grid gap-6 md:grid-cols-2">
          <ServiceTeaser
            step={0}
            href="/importation"
            icon={Ship}
            title="Importation automobile"
            text="Europe, Asie, Amérique, Émirats arabes unis : nous recherchons, achetons, expédions et dédouanons votre véhicule, puis vous le remettons au Sénégal."
          />
          <ServiceTeaser
            step={1}
            href="/courtage"
            icon={Handshake}
            title="Courtage automobile"
            text="Marque, modèle, année, budget, carburant : confiez-nous vos critères, nous trouvons le véhicule qui y répond et vous le proposons."
          />
        </div>
      </Section>

      {/* Avantages (point 11) : liste sobre, sans grille d'icônes. */}
      <Section eyebrow="Pourquoi FORTUNA AUTO" title="Un accompagnement de A à Z">
        <ul className="grid border-t border-black/10 sm:grid-cols-2 lg:grid-cols-3">
          {ADVANTAGES.map(({ title, text }, i) => (
            <li
              key={title}
              data-reveal
              suppressHydrationWarning
              style={{ "--step": i % 3 } as CSSProperties}
              className="group border-b border-black/10 py-6 sm:py-8 sm:pr-8 lg:[&:nth-child(3n+2)]:px-8 lg:[&:nth-child(3n+3)]:pl-8"
            >
              <h3 className="font-display text-brand-black text-xl font-bold">
                <span className="from-brand-gold to-brand-gold bg-linear-to-r bg-[length:0%_2px] bg-left-bottom bg-no-repeat pb-1 transition-[background-size] duration-500 group-hover:bg-[length:100%_2px]">
                  {title}
                </span>
              </h3>
              <p className="text-brand-gray-dark/80 mt-2">{text}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* Témoignages (point 12) : affichés seulement s'il en existe de publiés. */}
      {testimonials.length > 0 && (
        <Section tone="muted" eyebrow="Témoignages" title="Ils nous ont fait confiance">
          <ul className="grid gap-6 md:grid-cols-3">
            {testimonials.map((t, i) => (
              <li
                key={t.id}
                data-reveal
                suppressHydrationWarning
                style={{ "--step": i } as CSSProperties}
                className="relative flex flex-col rounded-2xl bg-white p-6 pt-10 shadow-xs"
              >
                <span
                  aria-hidden
                  className="font-display text-brand-gold/40 absolute top-2 left-5 text-6xl leading-none"
                >
                  “
                </span>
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

      {/* Coordonnées (point 14) : les numéros, en grand, sont l'appel à l'action. FA-249 : les
          deux numéros ont la même taille, plus mesurée que l'ancien numéro unique. */}
      <Section tone="dark" eyebrow="Contact" title="Parlons de votre projet">
        <div
          data-reveal
          suppressHydrationWarning
          className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-end"
        >
          <div>
            <ul className="flex flex-wrap gap-x-10 gap-y-3">
              {[settings.phoneE164, settings.phoneSecondaryE164]
                .filter((phone): phone is string => Boolean(phone))
                .map((phone) => (
                  <li key={phone}>
                    <a
                      href={telLink(phone)}
                      className="font-display hover:text-brand-gold inline-flex items-center gap-3 text-3xl font-bold tracking-tight text-white tabular-nums transition-colors sm:text-4xl"
                    >
                      <Phone className="text-brand-gold size-6 shrink-0 sm:size-7" aria-hidden />
                      {formatSenegalDisplay(phone)}
                    </a>
                  </li>
                ))}
            </ul>
            <div className="mt-6 space-y-2 text-white/75">
              <p>Appelez-nous ou écrivez-nous sur WhatsApp : un interlocuteur vous répond.</p>
              {settings.address && <p className="whitespace-pre-line">{settings.address}</p>}
              {settings.openingHours && (
                <p className="whitespace-pre-line">{settings.openingHours}</p>
              )}
            </div>
            <Link
              href="/contact"
              className="text-brand-gold mt-6 inline-flex items-center gap-2 font-semibold"
            >
              Nous écrire <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ContactButtons
            phoneE164={settings.phoneE164}
            phoneSecondaryE164={settings.phoneSecondaryE164}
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

function ServiceTeaser({
  step,
  href,
  icon: Icon,
  title,
  text,
}: {
  step: number;
  href: string;
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      data-reveal
      suppressHydrationWarning
      style={{ "--step": step } as CSSProperties}
      className="group bg-background hover:shadow-gold hover:border-brand-gold/60 flex flex-col rounded-xl border p-8 transition-[border-color,box-shadow] duration-300 sm:p-10"
    >
      <span className="flex items-start justify-between gap-4">
        <Icon aria-hidden className="text-brand-gold-deep size-10" />
        {/* Flèche qui se dore et pivote au survol (reprise du design précédent). */}
        <span
          aria-hidden
          className="group-hover:bg-brand-gold group-hover:border-brand-gold grid size-11 shrink-0 place-items-center rounded-full border transition-colors duration-300"
        >
          <ArrowUpRight className="size-5 transition-transform duration-300 group-hover:rotate-45 motion-reduce:group-hover:rotate-0" />
        </span>
      </span>
      <h3 className="font-display text-foreground mt-5 text-2xl font-semibold sm:text-3xl">
        {title}
      </h3>
      <p className="text-muted-foreground mt-2">{text}</p>
      <p className="decoration-brand-gold mt-5 inline-block text-sm font-semibold underline decoration-2 underline-offset-4">
        Découvrir
      </p>
    </Link>
  );
}
