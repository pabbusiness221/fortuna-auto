// Empreinte courte (8 caractères) de RATE_LIMIT_SECRET, sans jamais afficher le secret (FA-263).
// À comparer avec `select private.form_signing_key_fingerprint();` dans l'éditeur SQL de Supabase :
// les deux doivent être identiques, sinon la base refuse les formulaires envoyés par le site.
//
//   node --env-file=.env.local scripts/empreinte-cle-formulaires.mjs
import { createHmac } from "node:crypto";

const secret = process.env.RATE_LIMIT_SECRET;
if (!secret || secret.length < 32) {
  console.error("RATE_LIMIT_SECRET absent ou trop court (32 caractères au minimum).");
  process.exit(1);
}
const fingerprint = createHmac("sha256", secret)
  .update("form-key-fingerprint")
  .digest("hex")
  .slice(0, 8);
console.log(`Empreinte de RATE_LIMIT_SECRET : ${fingerprint}`);
