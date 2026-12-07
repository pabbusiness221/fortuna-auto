/**
 * Données de démonstration de `supabase/seed.sql` (FA-044), à ne jamais retrouver en production
 * (FA-226). Module sans dépendance, partagé par le contrôle de mise en ligne de l'administration
 * (src/features/launch) et par `scripts/verifier-lancement.mjs`.
 *
 * Les textes sont recopiés à l'identique du seed (tests/unit/corrections-audit.test.ts le vérifie).
 * Les références des véhicules sont générées à l'insertion (« VEH-AAAA-0000N », N = ordre du seed) :
 * une référence seule peut donc désigner un vrai véhicule d'une base neuve. Un véhicule n'est
 * signalé que si sa description, ses photos ou son adresse complète (titre + référence)
 * correspondent au seed.
 */

/**
 * Véhicules du seed, dans l'ordre d'insertion.
 * `slugTitle` : début de l'adresse publique (marque, modèle, version, année).
 */
export const DEMO_VEHICLES = [
  {
    sequence: 1,
    slugTitle: "mercedes-benz-classe-e-e-300-amg-line-2023",
    description: "Berline premium, entretien constructeur, historique complet.",
  },
  {
    sequence: 2,
    slugTitle: "toyota-land-cruiser-vx-3-3-d-2025",
    description: "Neuf, importé des Émirats, garantie à confirmer.",
  },
  {
    sequence: 3,
    slugTitle: "hyundai-tucson-hybride-executive-2024",
    description: "Hybride économique, première main.",
  },
  {
    sequence: 4,
    slugTitle: "toyota-hilux-double-cabine-2-8-d-4d-2022",
    description: "Robuste, idéal chantier et brousse.",
  },
  {
    sequence: 5,
    slugTitle: "kia-sportage-gt-line-2023",
    description: "Brouillon en cours de préparation.",
  },
  {
    sequence: 6,
    slugTitle: "land-rover-range-rover-sport-p400-hse-2021",
    description: "Véhicule dépublié en attente de photos.",
  },
];

/** Témoignages du seed. */
export const DEMO_TESTIMONIALS = [
  {
    authorName: "Client de démonstration",
    body: "Témoignage fictif affiché en développement uniquement.",
  },
  { authorName: "Témoignage masqué", body: "Non publié : ne doit pas apparaître sur le site." },
];

/** Photos du seed : chemin `demo/{référence}/couverture.jpg` et texte alternatif fixe. */
export const DEMO_IMAGE = { pathPrefix: "demo/", altText: "Photo de démonstration" };

/** Mots du seed qui n'ont rien à faire sur le site public. */
export const DEMO_WORDS = ["fictif", "démonstration"];

/**
 * Adresse publique d'un véhicule du seed, quelle que soit l'année de génération de la référence.
 * @param {{ sequence: number, slugTitle: string }} vehicle
 * @returns {RegExp}
 */
function demoSlugPattern(vehicle) {
  const number = String(vehicle.sequence).padStart(5, "0");
  return new RegExp(`${vehicle.slugTitle}-veh-\\d{4}-${number}(?![0-9])`, "i");
}

/**
 * Véhicule issu du seed ?
 * @param {{ slug: string, description: string | null, images: { storagePath: string, altText: string | null }[] }} vehicle
 * @returns {boolean}
 */
export function isDemoVehicle(vehicle) {
  return (
    DEMO_VEHICLES.some(
      (demo) =>
        demo.description === vehicle.description || demoSlugPattern(demo).test(vehicle.slug),
    ) ||
    vehicle.images.some(
      (image) =>
        image.storagePath.startsWith(DEMO_IMAGE.pathPrefix) || image.altText === DEMO_IMAGE.altText,
    )
  );
}

/**
 * Témoignage issu du seed ?
 * @param {{ authorName: string, body: string }} testimonial
 * @returns {boolean}
 */
export function isDemoTestimonial(testimonial) {
  return DEMO_TESTIMONIALS.some(
    (demo) => demo.authorName === testimonial.authorName || demo.body === testimonial.body,
  );
}

/**
 * Traces du seed dans une page publique (HTML, plan du site) : adresses des véhicules du seed,
 * textes des témoignages et mots « fictif » ou « démonstration ».
 * @param {string} text
 * @returns {string[]}
 */
export function findDemoTraces(text) {
  /** @type {string[]} */
  const traces = [];
  for (const demo of DEMO_VEHICLES) {
    const match = demoSlugPattern(demo).exec(text);
    if (match) traces.push(match[0]);
  }
  for (const demo of DEMO_TESTIMONIALS) {
    if (text.includes(demo.body)) traces.push(`« ${demo.body} »`);
  }
  const lower = text.toLowerCase();
  for (const word of DEMO_WORDS) {
    if (lower.includes(word)) traces.push(`« ${word} »`);
  }
  return traces;
}
