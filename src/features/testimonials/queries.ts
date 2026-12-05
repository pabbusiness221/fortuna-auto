import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface StaffTestimonial {
  id: string;
  author_name: string;
  author_city: string | null;
  body: string;
  rating: number | null;
  position: number;
  is_published: boolean;
  archived_at: string | null;
  created_at: string;
}

/** Témoignages vus par le personnel (RLS) ; les archivés seulement sur demande. */
export async function listStaffTestimonials(archived: boolean): Promise<StaffTestimonial[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("testimonials")
    .select(
      "id, author_name, author_city, body, rating, position, is_published, archived_at, created_at",
    );
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  const { data } = await query
    .order("position")
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<StaffTestimonial[]>();
  return data ?? [];
}
