import type { PublicVehicle } from "@/features/catalogue/queries";
import type { PublicPart } from "@/features/parts/public-queries";
import { filledSocialLinks } from "@/features/site/business-profile";
import type { PublicSettings } from "@/features/site/settings";
import { fuelLabels, transmissionLabels } from "@/features/vehicles/status";
import { minorToDecimalString } from "@/utils/money";

/**
 * Données structurées schema.org (FA-150), en JSON-LD. Uniquement des informations réelles
 * issues de la base : une donnée absente est omise, jamais inventée.
 */

type JsonLd = Record<string, unknown>;

const compact = (o: JsonLd): JsonLd =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ""),
  );

/** Sérialisation sûre dans une balise <script> (aucune fermeture de balise possible). */
export function serializeJsonLd(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

const absolute = (path: string, siteUrl: string) => new URL(path, siteUrl).toString();

/** Le concessionnaire (AutoDealer), sur toutes les pages publiques. */
export function dealerJsonLd(settings: PublicSettings, siteUrl: string): JsonLd {
  return compact({
    "@context": "https://schema.org",
    "@type": "AutoDealer",
    "@id": absolute("/#entreprise", siteUrl),
    name: settings.companyName,
    legalName: settings.legalName,
    slogan: settings.slogan,
    url: absolute("/", siteUrl),
    logo: absolute("/logos/axis-auto-logo-complet.jpg", siteUrl),
    image: absolute("/logos/axis-auto-logo-complet.jpg", siteUrl),
    telephone: settings.phoneE164,
    email: settings.contactEmail,
    address: compact({
      "@type": "PostalAddress",
      streetAddress: settings.address,
      addressLocality: settings.city,
      addressCountry: "SN",
    }),
    geo: settings.geo
      ? {
          "@type": "GeoCoordinates",
          latitude: settings.geo.latitude,
          longitude: settings.geo.longitude,
        }
      : undefined,
    openingHoursSpecification: settings.openingHoursSpec?.map((slot) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${slot.day}`,
      opens: slot.opens,
      closes: slot.closes,
    })),
    sameAs: nonEmpty(filledSocialLinks(settings.social).map((link) => link.url)),
    areaServed: { "@type": "Country", name: "Sénégal" },
  });
}

/** Un tableau vide est omis, comme une valeur absente. */
const nonEmpty = <T>(items: T[]): T[] | undefined => (items.length > 0 ? items : undefined);

const AVAILABILITY: Record<PublicVehicle["commercial_status"], string> = {
  available: "https://schema.org/InStock",
  in_import: "https://schema.org/PreOrder",
  reserved: "https://schema.org/LimitedAvailability",
  sold: "https://schema.org/SoldOut",
  unavailable: "https://schema.org/OutOfStock",
};

/** Un véhicule du catalogue (Car) avec son offre de prix. */
export function vehicleJsonLd(
  vehicle: PublicVehicle,
  options: { title: string; path: string; images: string[]; siteUrl: string },
): JsonLd {
  const url = absolute(options.path, options.siteUrl);
  return compact({
    "@context": "https://schema.org",
    "@type": "Car",
    name: options.title,
    sku: vehicle.reference,
    url,
    image: options.images.length > 0 ? options.images : undefined,
    description: vehicle.description,
    brand: { "@type": "Brand", name: vehicle.brand_name },
    model: vehicle.model_name,
    vehicleModelDate: String(vehicle.year),
    itemCondition:
      vehicle.condition === "new"
        ? "https://schema.org/NewCondition"
        : "https://schema.org/UsedCondition",
    fuelType: fuelLabels[vehicle.fuel],
    vehicleTransmission: transmissionLabels[vehicle.transmission],
    mileageFromOdometer:
      vehicle.mileage_km !== null
        ? { "@type": "QuantitativeValue", value: vehicle.mileage_km, unitCode: "KMT" }
        : undefined,
    color: vehicle.color,
    numberOfDoors: vehicle.doors ?? undefined,
    seatingCapacity: vehicle.seats ?? undefined,
    vehicleEngine:
      vehicle.engine_displacement_cc !== null || vehicle.power_hp !== null
        ? compact({
            "@type": "EngineSpecification",
            engineDisplacement:
              vehicle.engine_displacement_cc !== null
                ? {
                    "@type": "QuantitativeValue",
                    value: vehicle.engine_displacement_cc,
                    unitCode: "CMQ",
                  }
                : undefined,
            enginePower:
              vehicle.power_hp !== null
                ? { "@type": "QuantitativeValue", value: vehicle.power_hp, unitCode: "BHP" }
                : undefined,
          })
        : undefined,
    offers: {
      "@type": "Offer",
      url,
      price: minorToDecimalString(BigInt(vehicle.price_minor), vehicle.currency_decimals),
      priceCurrency: vehicle.currency_code,
      availability: AVAILABILITY[vehicle.commercial_status],
      seller: { "@id": absolute("/#entreprise", options.siteUrl) },
    },
  });
}

const PART_AVAILABILITY: Record<PublicPart["availability"], string> = {
  in_stock: "https://schema.org/InStock",
  on_order: "https://schema.org/BackOrder",
  out_of_stock: "https://schema.org/OutOfStock",
};

/** Pièce détachée (Product, FA-255) ; l'offre n'est décrite que si le prix est affiché. */
export function partJsonLd(
  part: PublicPart,
  options: { path: string; images: string[]; siteUrl: string },
): JsonLd {
  const url = absolute(options.path, options.siteUrl);
  return compact({
    "@context": "https://schema.org",
    "@type": "Product",
    name: part.name,
    sku: part.reference,
    mpn: part.part_number,
    url,
    image: options.images.length > 0 ? options.images : undefined,
    description: part.description,
    category: part.category_name,
    brand: part.manufacturer ? { "@type": "Brand", name: part.manufacturer } : undefined,
    itemCondition:
      part.condition === "new"
        ? "https://schema.org/NewCondition"
        : "https://schema.org/UsedCondition",
    offers:
      part.price_minor !== null
        ? {
            "@type": "Offer",
            url,
            price: minorToDecimalString(BigInt(part.price_minor), part.currency_decimals),
            priceCurrency: part.currency_code,
            availability: PART_AVAILABILITY[part.availability],
            seller: { "@id": absolute("/#entreprise", options.siteUrl) },
          }
        : undefined,
  });
}

/** Liste des véhicules affichés sur une page (ItemList), dans l'ordre d'affichage. */
export function vehicleListJsonLd(
  items: { name: string; path: string }[],
  options: { name: string; siteUrl: string; offset?: number },
): JsonLd | null {
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: options.name,
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: (options.offset ?? 0) + i + 1,
      name: item.name,
      url: absolute(item.path, options.siteUrl),
    })),
  };
}

/** Questions fréquentes (FAQPage), avec le texte exact affiché sur la page. */
export function faqJsonLd(items: { question: string; answer: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

/** Article de la rubrique Guides (Article), publié par l'entreprise. */
export function articleJsonLd(
  article: { title: string; description: string; date: string; updated?: string; path: string },
  siteUrl: string,
): JsonLd {
  const organization = { "@id": absolute("/#entreprise", siteUrl) };
  return compact({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    datePublished: article.date,
    dateModified: article.updated ?? article.date,
    mainEntityOfPage: absolute(article.path, siteUrl),
    inLanguage: "fr-SN",
    author: organization,
    publisher: organization,
  });
}

/** Fil d'Ariane (BreadcrumbList). */
export function breadcrumbJsonLd(items: { name: string; path: string }[], siteUrl: string): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absolute(item.path, siteUrl),
    })),
  };
}
