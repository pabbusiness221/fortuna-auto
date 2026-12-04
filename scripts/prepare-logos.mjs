/**
 * Prépare les dérivés web du logo officiel (FA-011, FA-017).
 *
 * Le fichier source `public/logos/fortuna-auto-logo-complet.jpg` est conservé
 * sans modification. Ce script produit des dérivés recadrés et optimisés :
 *   - fortuna-auto-logo-complet.webp  (bande noire parasite du bas retirée)
 *   - fortuna-auto-logo-email.png     (largeur 600 px, pour les e-mails et documents)
 *   - public/icons/icon-192.png, icon-512.png, src/app/apple-icon.png (depuis l'icône SVG)
 *
 * Usage : node scripts/prepare-logos.mjs
 * À relancer lorsque le fichier original (vectoriel ou PNG transparent) sera fourni.
 */
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const dir = fileURLToPath(new URL("../public/logos/", import.meta.url));
const source = `${dir}fortuna-auto-logo-complet.jpg`;

const { width, height } = await sharp(source).metadata();

// La capture transmise se termine par une bande noire (environ 2 % de la hauteur).
const cropped = sharp(source).extract({
  left: 0,
  top: 0,
  width,
  height: Math.round(height * 0.975),
});

await cropped.clone().webp({ quality: 88 }).toFile(`${dir}fortuna-auto-logo-complet.webp`);
await cropped
  .clone()
  .resize({ width: 600 })
  .png({ compressionLevel: 9 })
  .toFile(`${dir}fortuna-auto-logo-email.png`);

console.log("Dérivés du logo générés dans public/logos/");

// Icônes d'application (FA-017) à partir de l'icône de marque provisoire.
const icon = `${dir}fortuna-auto-icone.svg`;
const iconsDir = fileURLToPath(new URL("../public/icons/", import.meta.url));
const appDir = fileURLToPath(new URL("../src/app/", import.meta.url));
for (const size of [192, 512]) {
  await sharp(icon, { density: 600 })
    .resize(size, size)
    .png()
    .toFile(`${iconsDir}icon-${size}.png`);
}
await sharp(icon, { density: 600 }).resize(180, 180).png().toFile(`${appDir}apple-icon.png`);
console.log("Icônes générées dans public/icons/ et src/app/apple-icon.png");
