import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { OG_JPEG_QUALITY, toJpeg } from "@/components/seo/og-image";
import { DEFAULT_OG_IMAGE, OG_CONTENT_TYPE, OG_SIZE } from "@/features/seo/metadata";

// FA-234 : images de partage en JPEG, assez légères pour l'aperçu WhatsApp (environ 300 Ko).

/** PNG de la taille des images de partage, avec un dégradé comme le fond réel. */
async function samplePng(): Promise<ArrayBuffer> {
  const { width, height } = OG_SIZE;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><radialGradient id="g" cx="85%" cy="15%" r="60%">
      <stop offset="0" stop-color="#b8892e"/><stop offset="1" stop-color="#0b0b0b"/>
    </radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <rect x="320" y="120" width="560" height="372" rx="28" fill="#ffffff"/>
  </svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Uint8Array(png).buffer;
}

describe("images de partage légères", () => {
  it("annoncent le format JPEG", () => {
    expect(OG_CONTENT_TYPE).toBe("image/jpeg");
    expect(DEFAULT_OG_IMAGE.type).toBe("image/jpeg");
  });

  it("convertissent le PNG en JPEG de même taille, bien plus léger", async () => {
    const png = await samplePng();
    const jpeg = await toJpeg(png);
    expect([...jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    const meta = await sharp(jpeg).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
    expect(jpeg.byteLength).toBeLessThan(png.byteLength);
    expect(jpeg.byteLength).toBeLessThan(300 * 1024);
  });

  it("garde une qualité qui ne se voit pas", () => {
    expect(OG_JPEG_QUALITY).toBeGreaterThanOrEqual(80);
  });
});
