import { Check } from "lucide-react";

/** Liste à puces cochées des pages de services (FA-213). */
export function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className="divide-y text-lg">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-4 py-4 first:pt-0">
          <Check className="text-brand-gold-deep mt-1 size-5 shrink-0" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
