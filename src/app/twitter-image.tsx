import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/components/seo/og-image";

/** Image de partage (également pour X / Twitter) par défaut du site (FA-216) : logo et slogan. */
export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage();
}
