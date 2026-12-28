import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  CommercialDocument,
  documentTitles,
  type CommercialDocumentKind,
} from "@/components/documents/commercial-document";
import { SALE_CURRENCIES } from "@/utils/money";

// Les documents indiquaient « Dakar » alors que le point de vente est à Sébikotane (FA-281).
describe("lieu d'émission des documents (FA-281)", () => {
  it.each(Object.keys(documentTitles) as CommercialDocumentKind[])("%s : Sébikotane", (kind) => {
    const text = renderToStaticMarkup(
      <CommercialDocument
        kind={kind}
        company={{
          name: "AXIS AUTO",
          slogan: "Roulez vers un avenir meilleur",
          legalName: null,
          ninea: null,
          rccm: null,
          address: "Adresse fictive",
          phoneE164: "+221770000000",
        }}
        number="TEST-2026-000001"
        issuedAt={new Date("2026-12-28T10:00:00Z")}
        customer={{ name: "Client fictif" }}
        currency={SALE_CURRENCIES.XOF}
        lines={[{ label: "Ligne fictive", quantity: 1, unitMinor: 1000 }]}
      />,
    ).replace(/<[^>]*>/g, "");
    expect(text).toContain("Sébikotane, le 28 décembre 2026");
    expect(text).not.toContain("Dakar");
  });
});
