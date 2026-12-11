/** URL publique d'une photo du compartiment `part-images` (servie par le CDN de Supabase). */
export const PART_IMAGES_BUCKET = "part-images";
export const PART_PLACEHOLDER_IMAGE = "/images/piece-placeholder.svg";

export function partImageUrl(storagePath: string | null | undefined): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!storagePath || !base) return PART_PLACEHOLDER_IMAGE;
  const encoded = storagePath.split("/").map(encodeURIComponent).join("/");
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${PART_IMAGES_BUCKET}/${encoded}`;
}
