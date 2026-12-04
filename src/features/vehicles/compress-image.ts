/**
 * Réduction d'une photo dans le navigateur avant l'envoi (FA-149) : les photos de téléphone
 * (5 à 15 Mo) dépassent la limite de requête de l'hébergement et coûtent cher en données
 * mobiles. Le réencodage par le canevas supprime au passage les métadonnées EXIF.
 */
export async function compressImage(file: File, maxEdge = 2000, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canevas indisponible");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality),
  );
  if (blob) return blob;
  // Navigateurs sans encodeur WebP : JPEG.
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Encodage impossible"))),
      "image/jpeg",
      quality,
    ),
  );
}
