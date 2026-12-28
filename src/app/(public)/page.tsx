import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  Check,
  Handshake,
  KeyRound,
  MessageCircle,
  Star,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { ContactButtons } from "@/components/layout/contact-buttons";
import { Section } from "@/components/layout/section";
import { QuickSearchPanel } from "@/components/catalogue/quick-search-panel";
import { UnavailableNotice } from "@/components/catalogue/unavailable-notice";
import { VehicleShowcase } from "@/components/catalogue/vehicle-showcase";
import { ImportMap } from "@/components/site/import-map";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { CONDITION_PARAMS } from "@/features/catalogue/filters";
import {
  getCatalogueFacets,
  listHomeVehicles,
  type PublicVehicleSummary,
} from "@/features/catalogue/queries";
import { BROKERAGE_CRITERIA } from "@/features/site/content";
import { PARTS_REQUEST_ITEMS } from "@/features/site/service-content";
import { getPublicSettings, listTestimonials } from "@/features/site/settings";
import heroBackground from "../../../public/images/accueil-fond.jpg";
import { conditionLabels } from "@/features/vehicles/status";
import { formatNumber } from "@/utils/number";

/** Page d'accueil : titre et description par défaut du site, adresse canonique (FA-145). */
export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Avantages (point 11) : uniquement des engagements décrits dans le cahier des charges. */
const COMMITMENTS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: CalendarCheck,
    title: "Chaque étape est datée",
    text: "De la demande à la remise des clés, vous suivez votre dossier dans votre espace client.",
  },
  {
    icon: MessageCircle,
    title: "Un interlocuteur vous répond",
    text: "Écrivez-nous sur WhatsApp ou appelez-nous : vous parlez directement à AXIS AUTO.",
  },
  {
    icon: KeyRound,
    title: "Remise au point de vente",
    text: "Votre véhicule vous est remis avec ses documents et ses clés.",
  },
];

/** Page d'accueil (FA-022, section 4.1 ; composition revue en FA-280). */
export default async function HomePage() {
  const [settings, featured, latest, facets, testimonials] = await Promise.all([
    getPublicSettings(),
    listHomeVehicles("featured", 6),
    listHomeVehicles("latest", 6),
    getCatalogueFacets(),
    listTestimonials(3),
  ]);
  const counts = facets.ok ? facets.data.counts : null;
  const recommended = featured.ok ? featured.data : [];
  // Un véhicule déjà recommandé n'est pas montré une seconde fois dans les derniers arrivés.
  const shown = new Set(recommended.map((v) => v.id));
  const arrivals = latest.ok ? latest.data.filter((v) => !shown.has(v.id)) : [];

  return (
    <>
      {/* Bannière (section 4.1, points 3 à 5). FA-280 : la photo est montrée telle quelle. Sur
          grand écran, le titre se lit dans le ciel. Sur téléphone, la voiture occupe la largeur et
          le titre se pose sur la route, qui se fond dans le noir : photo, titre et boutons tiennent
          dans le premier écran (voir `hero-photo` dans globals.css). */}
      <section className="bg-background text-foreground">
        <div className="hero-photo max-lg:bg-brand-black relative isolate flex flex-col max-lg:text-white lg:min-h-[clamp(30rem,calc(100svh-12.5rem),50rem)] lg:justify-between">
          {/* Image principale (LCP, FA-224) : chargée sans attendre et en priorité haute ; React
              la précharge avec la même priorité, si bien qu'elle n'est demandée qu'une fois. */}
          <div className="absolute inset-x-0 top-0 -z-10 h-(--photo) overflow-hidden lg:inset-0 lg:h-auto">
            <Image
              src={heroBackground}
              alt=""
              fill
              loading="eager"
              fetchPriority="high"
              quality={60}
              sizes="(max-width: 639px) 125vw, 100vw"
              placeholder="blur"
              className="object-cover object-[91%_50%] lg:object-[50%_62%]"
            />
            <div
              aria-hidden
              className="to-brand-black absolute inset-x-0 bottom-0 h-[38%] bg-linear-to-b from-transparent lg:hidden"
            />
          </div>
          <div className="container-page pt-[calc(var(--photo)*0.76)] lg:pt-12 xl:pt-16">
            <h1 className="font-display max-w-[13ch] text-[clamp(1.875rem,9.9vw,2.75rem)] leading-[0.98] font-semibold sm:text-6xl lg:text-[clamp(3.25rem,5.1vw,5.5rem)]">
              Voitures neuves et d&apos;occasion{" "}
              <span className="whitespace-nowrap">au Sénégal</span>
            </h1>
            <p className="mt-3 text-lg font-medium max-lg:text-white/85 sm:text-2xl lg:mt-5">
              {settings.slogan}
            </p>
          </div>
          <div className="container-page pt-4 pb-5 lg:pt-5 lg:pb-8">
            <ContactButtons
              phoneE164={settings.phoneE164}
              phoneSecondaryE164={settings.phoneSecondaryE164}
              whatsappMessage={`Bonjour ${settings.companyName}, je souhaite des informations.`}
              className="lg:max-w-md"
            />
          </div>
        </div>

        {/* Recherche rapide (point 5) : mène au catalogue filtré. */}
        <form
          action="/vehicules"
          method="get"
          role="search"
          aria-labelledby="recherche-rapide"
          className="lg:border-b"
        >
          <div className="container-page pt-4 lg:grid lg:grid-cols-[auto_1fr] lg:items-center lg:gap-x-10 lg:py-6">
            <QuickSearchPanel
              titleId="recherche-rapide"
              title="Trouvez votre véhicule"
              subtitle={
                counts && counts.total > 0
                  ? `${counts.total} véhicule${counts.total > 1 ? "s" : ""} disponible${counts.total > 1 ? "s" : ""}`
                  : "Marque, état et budget"
              }
            >
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:mt-0 lg:grid-cols-[1fr_1fr_1.2fr_auto] lg:items-end">
                <div className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
                  <label className="text-muted-foreground text-sm" htmlFor="q-marque">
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
                  <label className="text-muted-foreground text-sm" htmlFor="q-etat">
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
                  <label className="text-muted-foreground text-sm" htmlFor="q-prix">
                    Budget maximum
                  </label>
                  <NativeSelect id="q-prix" name="prixMax" defaultValue="">
                    <option value="">Tous les budgets</option>
                    {[5_000_000, 10_000_000, 15_000_000, 25_000_000, 40_000_000].map((max) => (
                      <option key={max} value={max}>
                        Jusqu&apos;à {formatNumber(max)} F CFA
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="mt-2 w-full sm:col-span-2 lg:col-span-1 lg:mt-0 lg:h-11"
                >
                  Rechercher
                </Button>
              </div>
            </QuickSearchPanel>
          </div>
        </form>
      </section>

      {/* Sélection (point 6) : véhicules mis en avant depuis l'administration. */}
      {recommended.length > 0 && (
        <VehicleSection
          title={recommended.length > 1 ? "Véhicules recommandés" : "Véhicule recommandé"}
          vehicles={recommended}
        />
      )}

      {/* Dernières nouveautés (point 7), sans répéter la sélection. */}
      {!latest.ok ? (
        <Section className="render-later" title="Derniers véhicules arrivés">
          <UnavailableNotice
            phoneE164={settings.phoneE164}
            phoneSecondaryE164={settings.phoneSecondaryE164}
          />
        </Section>
      ) : arrivals.length > 0 ? (
        <VehicleSection title="Derniers véhicules arrivés" vehicles={arrivals} />
      ) : recommended.length === 0 ? (
        <Section className="render-later" title="Derniers véhicules arrivés">
          <p className="text-muted-foreground max-w-prose text-lg">
            Notre catalogue est en cours de mise à jour. Contactez-nous pour connaître les véhicules
            disponibles.
          </p>
        </Section>
      ) : null}

      {/* Neuf et occasion (point 8) : trois entrées du catalogue, avec leur nombre réel. */}
      <section aria-label="Parcourir le catalogue" className="render-later pb-16 md:pb-24">
        <ul className="container-page divide-y">
          <CatalogueEntry
            href="/vehicules?etat=occasion"
            label="Véhicules d'occasion"
            detail="Avec leur kilométrage, leur année et leur provenance."
            count={counts?.used}
          />
          <CatalogueEntry
            href="/vehicules?etat=neuf"
            label="Véhicules neufs"
            detail="Des modèles récents, jamais immatriculés."
            count={counts?.new}
          />
          <CatalogueEntry
            href="/vehicules"
            label="Tout le catalogue"
            detail="Par marque, modèle, budget ou carburant."
            count={counts?.total}
          />
        </ul>
      </section>

      {/* Importation (point 9) : la carte vue de Dakar, seul grand aplat noir de la page. */}
      <section className="dark bg-brand-black render-later overflow-hidden text-white">
        <div className="container-page grid items-center gap-x-12 gap-y-10 py-16 lg:grid-cols-[5fr_7fr] lg:py-10">
          <div>
            <h2 className="font-display text-[1.75rem] leading-[1.06] font-semibold text-balance sm:text-4xl lg:text-5xl">
              Nous allons chercher votre voiture à l&apos;étranger
            </h2>
            <p className="mt-5 max-w-prose text-lg text-white/75">
              Europe, Asie, Amérique, Émirats arabes unis : nous recherchons, achetons, expédions et
              dédouanons votre véhicule, puis nous vous le remettons au Sénégal.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Button asChild size="lg">
                <Link href="/importation#demande">Demander une importation</Link>
              </Button>
              <Link
                href="/importation"
                className="decoration-brand-gold font-semibold underline decoration-2 underline-offset-4"
              >
                Voir les 13 étapes du suivi
              </Link>
            </div>
          </div>
          <ImportMap className="lg:-mr-10 lg:w-[calc(100%+2.5rem)]" />
        </div>
      </section>

      {/* Courtage (point 10) et pièces détachées (FA-254). */}
      <section aria-label="Courtage et pièces détachées" className="render-later section-y">
        <div className="container-page grid gap-x-16 gap-y-16 lg:grid-cols-2">
          <ServiceBlock
            href="/courtage"
            icon={Handshake}
            title="Courtage : nous cherchons pour vous"
            text="Le véhicule n'est pas au catalogue ? Donnez-nous vos critères et votre budget, nous vous proposons celui qui y répond."
            items={BROKERAGE_CRITERIA}
            cta="Confier ma recherche"
          />
          <ServiceBlock
            href="/pieces-detachees"
            icon={Wrench}
            title="Pièces détachées, au bon modèle"
            text="Indiquez la pièce et votre véhicule : nous vérifions la compatibilité, puis nous vous proposons un prix et un délai."
            items={PARTS_REQUEST_ITEMS}
            cta="Trouver une pièce"
          />
        </div>
      </section>

      {/* Avantages (point 11). */}
      <Section className="render-later" tone="muted" title="Jusqu'à la remise des clés">
        <ul className="grid gap-x-12 gap-y-8 md:grid-cols-3">
          {COMMITMENTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="max-md:grid max-md:grid-cols-[auto_1fr] max-md:gap-x-5">
              <Icon aria-hidden className="text-brand-gold-deep size-8 max-md:row-span-2" />
              <h3 className="text-xl font-semibold md:mt-4">{title}</h3>
              <p className="text-muted-foreground mt-1.5 md:mt-2">{text}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* Témoignages (point 12) : affichés seulement s'il en existe de publiés. */}
      {testimonials.length > 0 && (
        <Section className="render-later" title="Ils nous ont fait confiance">
          <ul className="grid gap-x-12 gap-y-12 md:grid-cols-3">
            {testimonials.map((t) => (
              <li key={t.id} className="flex flex-col">
                {t.rating && (
                  <p
                    className="text-brand-gold flex gap-0.5"
                    role="img"
                    aria-label={`Note : ${t.rating} sur 5`}
                  >
                    {Array.from({ length: t.rating }, (_, i) => (
                      <Star key={i} className="size-5 fill-current" aria-hidden />
                    ))}
                  </p>
                )}
                <blockquote className="mt-3 flex-1 text-lg">« {t.body} »</blockquote>
                <p className="mt-4 font-semibold">
                  {t.author_name}
                  {t.author_city && (
                    <span className="text-muted-foreground font-normal">, {t.author_city}</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Coordonnées (point 14). FA-249 : les numéros ne sont affichés qu'une fois, sur les
          boutons d'appel, sans répétition en grand à côté. */}
      <Section className="render-later" tone="dark" title="Parlons de votre projet">
        <div className="grid gap-10 lg:grid-cols-[7fr_5fr] lg:items-end">
          <div className="max-w-prose space-y-2 text-lg text-white/75">
            <p>Appelez-nous ou écrivez-nous sur WhatsApp : un interlocuteur vous répond.</p>
            {settings.address && <p className="whitespace-pre-line">{settings.address}</p>}
            {settings.openingHours && (
              <p className="whitespace-pre-line">{settings.openingHours}</p>
            )}
            <p className="pt-3">
              <Link
                href="/contact"
                className="decoration-brand-gold font-semibold text-white underline decoration-2 underline-offset-4"
              >
                Nous écrire par le formulaire
              </Link>
            </p>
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

function VehicleSection({ title, vehicles }: { title: string; vehicles: PublicVehicleSummary[] }) {
  return (
    <section className="render-later section-y overflow-hidden">
      <h2 className="container-page font-display mb-8 text-[1.75rem] leading-[1.08] font-semibold sm:text-4xl lg:text-[2.75rem]">
        {title}
      </h2>
      <VehicleShowcase vehicles={vehicles} layout="carousel" />
    </section>
  );
}

function CatalogueEntry({
  href,
  label,
  detail,
  count,
}: {
  href: string;
  label: string;
  detail: string;
  count: number | undefined;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group grid grid-cols-[1fr_auto] items-center gap-x-6 py-5 md:grid-cols-[7fr_5fr_auto] md:py-7"
      >
        <span className="font-display text-xl leading-tight font-semibold sm:text-3xl lg:text-4xl">
          {label}
        </span>
        <span className="text-muted-foreground max-md:col-start-1">
          <span className="max-md:hidden">{detail}</span>
          {count !== undefined && (
            <span className="text-foreground block font-semibold">
              {count === 0 ? "Aucun en ce moment" : `${count} en ce moment`}
            </span>
          )}
        </span>
        <ArrowRight
          aria-hidden
          className="text-brand-gold-deep size-7 transition-transform duration-300 group-hover:translate-x-2 motion-reduce:group-hover:translate-x-0 max-md:col-start-2 max-md:row-span-2 max-md:row-start-1"
        />
      </Link>
    </li>
  );
}

function ServiceBlock({
  href,
  icon: Icon,
  title,
  text,
  items,
  cta,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  text: string;
  items?: readonly string[];
  cta: string;
}) {
  return (
    <div>
      <Icon aria-hidden className="text-brand-gold-deep size-10" />
      <h2 className="font-display mt-5 text-[1.75rem] leading-[1.08] font-semibold text-balance sm:text-4xl">
        {title}
      </h2>
      <p className="text-muted-foreground mt-4 max-w-prose text-lg">{text}</p>
      {items && (
        <ul className="mt-6 divide-y max-md:hidden">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-3 py-2.5">
              <Check aria-hidden className="text-brand-gold-deep mt-0.5 size-5 shrink-0" />
              {item}
            </li>
          ))}
        </ul>
      )}
      <Button asChild size="lg" className="mt-6 md:mt-8">
        <Link href={href}>
          {cta} <ArrowUpRight aria-hidden />
        </Link>
      </Button>
    </div>
  );
}
