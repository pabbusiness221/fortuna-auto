import { z } from "zod";

/**
 * Articles de la rubrique Guides (FA-214) : fichiers Markdown du dépôt (`content/guides/*.md`)
 * avec un en-tête (frontmatter). Solution la plus légère : aucun moteur MDX ni dépendance ; un
 * sous-ensemble de Markdown est converti en blocs typés, rendus en éléments React (jamais de
 * HTML brut injecté).
 *
 * Syntaxe prise en charge : titres `##` et `###`, paragraphes, listes `-` et `1.`, gras `**…**`,
 * liens `[texte](/adresse)`.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const guideFrontmatterSchema = z
  .object({
    title: z.string().trim().min(10).max(110),
    description: z.string().trim().min(50).max(170),
    date: z.string().regex(ISO_DATE, "date au format AAAA-MM-JJ"),
    updated: z.string().regex(ISO_DATE, "updated au format AAAA-MM-JJ").optional(),
    draft: z.boolean().default(false),
  })
  .refine((f) => !f.updated || f.updated >= f.date, {
    message: "La date de mise à jour précède la date de publication.",
  });
export type GuideFrontmatter = z.infer<typeof guideFrontmatterSchema>;

/** Sépare l'en-tête `---` du corps ; l'en-tête est une suite de lignes `clé: valeur`. */
export function parseFrontmatter(raw: string): { data: Record<string, unknown>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) throw new Error("En-tête (frontmatter) manquant.");
  const data: Record<string, unknown> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const sep = line.indexOf(":");
    if (sep < 1) throw new Error(`Ligne d'en-tête invalide : « ${line} »`);
    const key = line.slice(0, sep).trim();
    let value: unknown = line.slice(sep + 1).trim();
    if (value === "true" || value === "false") value = value === "true";
    else if (typeof value === "string" && /^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    data[key] = value;
  }
  return { data, body: match[2]! };
}

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "link"; href: string; text: string };

export type Block =
  | { type: "heading"; level: 2 | 3; text: string; id: string }
  | { type: "paragraph"; content: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] };

/** Liens autorisés : pages du site (`/…`) ou adresses https. */
function safeHref(href: string): string | null {
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  try {
    return new URL(href).protocol === "https:" ? href : null;
  } catch {
    return null;
  }
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push({ type: "text", text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ type: "strong", text: m[1] });
    else {
      const href = safeHref(m[3]!);
      out.push(href ? { type: "link", href, text: m[2]! } : { type: "text", text: m[2]! });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", text: text.slice(last) });
  return out;
}

/** Ancre d'un intertitre : minuscules, sans accents ni ponctuation. */
export function headingId(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function parseMarkdown(body: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", content: parseInline(paragraph.join(" ")) });
      paragraph = [];
    }
    if (list) {
      blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) });
      list = null;
    }
  };

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    const heading = /^(#{2,3})\s+(.+)$/.exec(line);
    const item = /^(?:(-)|\d+\.)\s+(.+)$/.exec(line);
    if (!line) {
      flush();
    } else if (heading) {
      flush();
      const text = heading[2]!.trim();
      blocks.push({
        type: "heading",
        level: heading[1]!.length as 2 | 3,
        text,
        id: headingId(text),
      });
    } else if (item) {
      const ordered = item[1] === undefined;
      if (paragraph.length > 0 || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(item[2]!.trim());
    } else if (list && /^\s{2,}/.test(rawLine)) {
      // Suite d'un élément de liste sur la ligne suivante (indentée).
      list.items[list.items.length - 1] += ` ${line}`;
    } else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

/** Nombre de mots du corps, pour vérifier la longueur des articles. */
export function wordCount(body: string): number {
  return body.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/**
 * Visibilité d'un article : un brouillon n'est jamais listé ni dans le plan du site, et sa page
 * répond 404 en production (consultable hors production pour relecture, en noindex).
 */
export function isListed(frontmatter: Pick<GuideFrontmatter, "draft">): boolean {
  return !frontmatter.draft;
}

export function isReadable(
  frontmatter: Pick<GuideFrontmatter, "draft">,
  indexable: boolean,
): boolean {
  return !frontmatter.draft || !indexable;
}
