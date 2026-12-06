import "server-only";

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { cacheLife } from "next/cache";

import {
  guideFrontmatterSchema,
  isListed,
  parseFrontmatter,
  type GuideFrontmatter,
} from "./markdown";

/**
 * Lecture des articles (FA-214) depuis `content/guides`. Les fichiers font partie du dépôt :
 * ils ne changent qu'au déploiement, d'où une mise en cache maximale. Ils sont inclus dans le
 * paquet serveur par `outputFileTracingIncludes` (next.config.ts).
 */

const GUIDES_DIR = join(process.cwd(), "content", "guides");
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface Guide extends GuideFrontmatter {
  slug: string;
  body: string;
}

/** Tous les articles, brouillons compris, du plus récent au plus ancien. */
export async function loadGuides(): Promise<Guide[]> {
  "use cache";
  cacheLife("max");

  const files = (await readdir(GUIDES_DIR)).filter((f) => f.endsWith(".md"));
  const guides = await Promise.all(
    files.map(async (file) => {
      const slug = file.slice(0, -3);
      if (!SLUG.test(slug)) throw new Error(`Nom de guide invalide : ${file}`);
      const { data, body } = parseFrontmatter(await readFile(join(GUIDES_DIR, file), "utf8"));
      const parsed = guideFrontmatterSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error(`En-tête invalide dans ${file} : ${parsed.error.issues[0]?.message}`);
      }
      return { ...parsed.data, slug, body };
    }),
  );
  return guides.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/** Articles publiés (hors brouillons) : liste, plan du site, pages prérendues. */
export async function listPublishedGuides(): Promise<Guide[]> {
  return (await loadGuides()).filter(isListed);
}

export async function getGuide(slug: string): Promise<Guide | null> {
  return (await loadGuides()).find((g) => g.slug === slug) ?? null;
}
