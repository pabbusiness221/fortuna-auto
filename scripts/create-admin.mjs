/**
 * Amorçage du PREMIER super administrateur (FA-053). Les comptes suivants sont invités depuis
 * /admin/utilisateurs par un super administrateur.
 *
 * Tâche serveur identifiée utilisant la clé service_role (voir src/lib/supabase/admin.ts) :
 * à lancer une seule fois par environnement, depuis le poste du responsable technique.
 *
 * Usage (PowerShell, depuis le dossier fortuna-auto) :
 *   node --env-file=.env.local scripts/create-admin.mjs --email prenom@exemple.com --nom "Prénom Nom"
 *
 * Effet : envoie une invitation par e-mail (la personne choisit son mot de passe), puis attribue
 * le rôle super_admin. Si le compte existe déjà, seul le rôle est attribué.
 *
 * Option --sans-email : aucun e-mail n'est envoyé ; le lien d'invitation (usage unique, valable
 * une heure) est affiché dans le terminal, à ouvrir soi-même. Utile tant qu'aucun SMTP n'est
 * configuré : le plan gratuit de Supabase interdit alors les modèles d'e-mail personnalisés, et
 * le modèle par défaut ne pointe pas vers /auth/confirm.
 */
import { parseArgs } from "node:util";

import { createClient } from "@supabase/supabase-js";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    nom: { type: "string" },
    "sans-email": { type: "boolean", default: false },
  },
});

const email = values.email?.trim().toLowerCase();
const fullName = values.nom?.trim();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !fullName) {
  console.error(
    'Usage : node --env-file=.env.local scripts/create-admin.mjs --email <e-mail> --nom "<Nom>"',
  );
  process.exit(1);
}
if (!url || !serviceKey || !siteUrl) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et NEXT_PUBLIC_SITE_URL sont requis.",
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function findUserId(address) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === address);
    if (found) return found.id;
    if (data.users.length < 1000) return null;
  }
}

let userId = await findUserId(email);
if (userId) {
  console.log("Compte existant : attribution du rôle uniquement.");
} else if (values["sans-email"]) {
  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: { full_name: fullName } },
  });
  if (error) {
    console.error(`Création du lien impossible : ${error.message}`);
    process.exit(1);
  }
  userId = data.user.id;
  const link = new URL("/auth/confirm", siteUrl);
  link.searchParams.set("token_hash", data.properties.hashed_token);
  link.searchParams.set("type", "invite");
  link.searchParams.set("suivant", "/reinitialiser-mot-de-passe");
  console.log(`Lien d'invitation (usage unique, valable une heure) :
${link.href}`);
} else {
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${siteUrl}/auth/confirm?suivant=/reinitialiser-mot-de-passe`,
  });
  if (error) {
    console.error(`Invitation impossible : ${error.message}`);
    process.exit(1);
  }
  userId = data.user.id;
  console.log(`Invitation envoyée à ${email}.`);
}

const { error } = await admin
  .from("profiles")
  .update({ role: "super_admin", is_active: true, full_name: fullName })
  .eq("id", userId);
if (error) {
  console.error(`Attribution du rôle impossible : ${error.message}`);
  process.exit(1);
}
console.log("Rôle super_admin attribué. Le journal d'activité a enregistré l'opération.");
