import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/components/seo/og-image";

const TITLE = "Vente, importation et courtage de voitures";

/** Image de partage (également pour X / Twitter) de la page, avec son titre (FA-216). */
export const alt = `${TITLE} – ${OG_ALT}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage(TITLE);
}
