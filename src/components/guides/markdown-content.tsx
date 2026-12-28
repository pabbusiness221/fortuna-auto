import Link from "next/link";

import type { Block, Inline } from "@/features/guides/markdown";
import { frenchSpaces } from "@/utils/typography";

/** Rendu des blocs d'un article (FA-214) : éléments React uniquement, aucun HTML injecté. */
export function MarkdownContent({ blocks }: { blocks: Block[] }) {
  return (
    <div className="text-brand-gray-dark max-w-3xl space-y-5 text-lg leading-relaxed">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return block.level === 2 ? (
              <h2
                key={i}
                id={block.id}
                className="font-display text-brand-black scroll-mt-28 pt-6 text-2xl font-semibold"
              >
                {frenchSpaces(block.text)}
              </h2>
            ) : (
              <h3
                key={i}
                id={block.id}
                className="font-display text-brand-black scroll-mt-28 pt-2 text-xl font-semibold"
              >
                {frenchSpaces(block.text)}
              </h3>
            );
          case "paragraph":
            return (
              <p key={i}>
                <InlineContent content={block.content} />
              </p>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List
                key={i}
                className={`space-y-2 pl-6 ${block.ordered ? "list-decimal" : "list-disc"} marker:text-brand-gold-deep`}
              >
                {block.items.map((item, j) => (
                  <li key={j}>
                    <InlineContent content={item} />
                  </li>
                ))}
              </List>
            );
          }
        }
      })}
    </div>
  );
}

function InlineContent({ content }: { content: Inline[] }) {
  return content.map((part, i) => {
    if (part.type === "strong") {
      return (
        <strong key={i} className="text-brand-black font-semibold">
          {frenchSpaces(part.text)}
        </strong>
      );
    }
    if (part.type === "link") {
      const className = "text-brand-gold-deep font-semibold underline underline-offset-2";
      return part.href.startsWith("/") ? (
        <Link key={i} href={part.href} className={className}>
          {frenchSpaces(part.text)}
        </Link>
      ) : (
        <a key={i} href={part.href} className={className} rel="noopener noreferrer">
          {frenchSpaces(part.text)}
        </a>
      );
    }
    return frenchSpaces(part.text);
  });
}
