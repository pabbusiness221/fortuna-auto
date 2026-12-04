/**
 * URL publique d'une photo du compartiment `vehicle-images` (servie par le CDN de Supabase).
 * Les photos du jeu de démonstration (`demo/…`) n'existent pas dans le stockage : image
 * générique à la place.
 */
export const VEHICLE_IMAGES_BUCKET = "vehicle-images";
export const VEHICLE_DOCUMENTS_BUCKET = "vehicle-documents";
export const PLACEHOLDER_IMAGE = "/images/vehicule-placeholder.svg";

export function vehicleImageUrl(storagePath: string | null | undefined): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!storagePath || storagePath.startsWith("demo/") || !base) return PLACEHOLDER_IMAGE;
  const encoded = storagePath.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${VEHICLE_IMAGES_BUCKET}/${encoded}`;
}
