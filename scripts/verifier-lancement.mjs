#!/usr/bin/env node
/**
 * Vérification du lancement (FA-175) : contrôle le site en ligne depuis l'extérieur.
 *
 *   npm run verifier:lancement -- https://votre-domaine.sn
 *
 * Code de sortie 1 si un contrôle bloquant échoue. Requêtes GET anonymes uniquement.
 */
import { parseSiteUrl, runLaunchChecks, summarize } from "./lib/launch-checks.mjs";

const input = process.argv[2];
if (!input) {
  console.error("Usage : npm run verifier:lancement -- https://votre-domaine");
  process.exit(2);
}

let site;
try {
  site = parseSiteUrl(input);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}

const ICONS = { ok: "OK    ", warn: "ATTENTION", fail: "ÉCHEC " };
console.log(`Vérification de ${site.origin}\n`);
let results;
try {
  results = await runLaunchChecks(site, fetch);
} catch (error) {
  console.error(`Site injoignable : ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
for (const r of results) console.log(`${ICONS[r.status].padEnd(9)}  ${r.label} — ${r.detail}`);
const { failures, warnings } = summarize(results);
console.log(`\n${failures} échec(s), ${warnings} avertissement(s).`);
process.exit(failures > 0 ? 1 : 0);
