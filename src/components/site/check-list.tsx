import { Check } from "lucide-react";

/** Liste à puces cochées des pages de services (FA-213). */
export function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className="grid max-w-4xl gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item} className="text-brand-gray-dark flex items-start gap-3">
          <Check className="text-brand-gold-deep mt-0.5 size-5 shrink-0" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
