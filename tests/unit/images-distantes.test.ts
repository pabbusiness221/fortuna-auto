import { describe, expect, it } from "vitest";

import { PUBLIC_IMAGE_BUCKETS, supabaseImagePatterns } from "@/lib/image-patterns";
import { partImageUrl } from "@/features/parts/images";
import { vehicleImageUrl } from "@/features/vehicles/images";

// FA-261 (audit BUG-001) : l'optimiseur d'images refusait les photos des pièces.
const SUPABASE = "https://exemple.supabase.co";

function accepted(patterns: URL[], url: string): boolean {
  const target = new URL(url);
  return patterns.some((p) => {
    if (p.protocol !== target.protocol || p.hostname !== target.hostname) return false;
    const prefix = p.pathname.replace(/\*\*$/, "");
    return target.pathname.startsWith(prefix);
  });
}

describe("images distantes autorisées (FA-261)", () => {
  it("autorise les photos publiques des véhicules et des pièces", () => {
    const patterns = supabaseImagePatterns(SUPABASE);
    expect(patterns.map((p) => p.pathname)).toEqual([
      "/storage/v1/object/public/vehicle-images/**",
      "/storage/v1/object/public/part-images/**",
    ]);
  });

  it("accepte les adresses produites pour les photos des véhicules et des pièces", () => {
    const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE;
    try {
      const patterns = supabaseImagePatterns(SUPABASE);
      expect(accepted(patterns, partImageUrl("piece/photo 1.webp"))).toBe(true);
      expect(accepted(patterns, vehicleImageUrl("vehicule/photo.webp"))).toBe(true);
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
    }
  });

  it("n'ouvre jamais les compartiments privés", () => {
    const patterns = supabaseImagePatterns(`${SUPABASE}/`);
    for (const bucket of [
      "payment-proofs",
      "expense-proofs",
      "vehicle-documents",
      "import-documents",
    ]) {
      expect(accepted(patterns, `${SUPABASE}/storage/v1/object/public/${bucket}/x.jpg`)).toBe(
        false,
      );
      expect(PUBLIC_IMAGE_BUCKETS).not.toContain(bucket);
    }
  });

  it("n'autorise rien sans URL Supabase", () => {
    expect(supabaseImagePatterns(undefined)).toEqual([]);
  });
});
