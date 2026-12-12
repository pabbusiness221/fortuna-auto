import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// FA-272 (audit BUG-015) : l'espace client se connecte avec un code reçu par e-mail. Les modèles
// « Confirm signup » (première connexion) et « Magic Link » (suivantes) doivent afficher ce code ;
// sinon Supabase envoie son modèle anglais avec un lien, et l'inscription est impossible.
const root = process.cwd();
const config = readFileSync(join(root, "supabase/config.jsonc"), "utf8");

function templatePath(name: string): string | undefined {
  const block = config.match(new RegExp(`"${name}"\\s*:\\s*\\{([^}]*)\\}`));
  return block?.[1].match(/"content_path"\s*:\s*"([^"]+)"/)?.[1];
}

describe("modèles d'e-mails d'authentification (FA-272)", () => {
  it.each(["confirmation", "magic_link"])("« %s » utilise le modèle du code client", (name) => {
    expect(templatePath(name)).toBe("./supabase/templates/code-client.html");
  });

  it("le modèle du code client affiche le code à saisir, sans lien", () => {
    const html = readFileSync(join(root, "supabase/templates/code-client.html"), "utf8");
    expect(html).toContain("{{ .Token }}");
    expect(html).not.toContain("{{ .ConfirmationURL }}");
  });

  it("les modèles du personnel restent branchés", () => {
    expect(templatePath("invite")).toBe("./supabase/templates/invitation.html");
    expect(templatePath("recovery")).toBe("./supabase/templates/recuperation.html");
  });
});
