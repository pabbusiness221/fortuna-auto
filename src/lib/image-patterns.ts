/**
 * Adresses d'images distantes acceptées par l'optimiseur de Next.js (`images.remotePatterns`).
 *
 * Seuls les compartiments PUBLICS de photos du projet Supabase sont autorisés : `vehicle-images`
 * (FA-149) et `part-images` (FA-251). Une photo absente de cette liste est refusée par
 * `/_next/image` (« "url" parameter is not allowed ») et s'affiche cassée (audit BUG-001, FA-261).
 * Les compartiments privés (justificatifs, documents) ne doivent jamais y figurer.
 */
export const PUBLIC_IMAGE_BUCKETS = ["vehicle-images", "part-images"] as const;

export function supabaseImagePatterns(supabaseUrl: string | undefined): URL[] {
  if (!supabaseUrl) return [];
  const base = supabaseUrl.replace(/\/$/, "");
  return PUBLIC_IMAGE_BUCKETS.map(
    (bucket) => new URL(`${base}/storage/v1/object/public/${bucket}/**`),
  );
}
