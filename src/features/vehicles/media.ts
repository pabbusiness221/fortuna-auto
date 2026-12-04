import "server-only";

import sharp from "sharp";

/**
 * Traitement des fichiers envoyés (FA-057, FA-059, FA-149).
 *
 * Photos : le navigateur réduit déjà l'image (voir compressImage) ; le serveur ne fait jamais
 * confiance au fichier reçu : il le décode, le redimensionne (2 000 px max), le réencode en
 * WebP et SUPPRIME les métadonnées (EXIF, dont la position GPS du téléphone).
 * Documents : type vérifié sur le contenu réel (signature binaire), pas sur l'extension.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // limite des requêtes Vercel : 4,5 Mo
export const IMAGE_MAX_EDGE = 2000;
const MAX_INPUT_PIXELS = 50_000_000; // refuse les « bombes de décompression »

export type ProcessedImage = { data: Buffer; width: number; height: number };

export async function processVehicleImage(input: ArrayBuffer): Promise<ProcessedImage> {
  const { data, info } = await sharp(Buffer.from(input), { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate() // applique l'orientation EXIF avant de supprimer les métadonnées
    .resize({
      width: IMAGE_MAX_EDGE,
      height: IMAGE_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const SIGNATURES: { mime: DocumentMime; ext: string; bytes: number[] }[] = [
  { mime: "application/pdf", ext: "pdf", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: "image/png", ext: "png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/jpeg", ext: "jpg", bytes: [0xff, 0xd8, 0xff] },
];
export type DocumentMime = "application/pdf" | "image/png" | "image/jpeg";

/** Type réel d'un document d'après sa signature, ou `null` s'il n'est pas accepté. */
export function detectDocumentType(input: ArrayBuffer): { mime: DocumentMime; ext: string } | null {
  const head = new Uint8Array(input.slice(0, 8));
  const match = SIGNATURES.find((s) => s.bytes.every((b, i) => head[i] === b));
  return match ? { mime: match.mime, ext: match.ext } : null;
}
