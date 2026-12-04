import { z } from "zod";

import { STAFF_ROLES } from "@/features/auth/permissions";
import { toE164 } from "@/utils/phone";

/**
 * Schémas des formulaires d'authentification et de gestion des comptes (Sprint 3).
 * Partagés entre le navigateur (React Hook Form) et le serveur (Server Actions) : le serveur
 * revalide toujours, la validation côté client n'est qu'un confort.
 */

/** Doit rester aligné sur `auth.minimum_password_length` et `password_requirements` (config Supabase). */
export const PASSWORD_MIN_LENGTH = 10;

const email = z
  .string()
  .trim()
  .min(1, "Saisissez votre adresse e-mail.")
  .max(254, "Adresse e-mail trop longue.")
  .pipe(z.email("Adresse e-mail invalide."))
  .transform((v) => v.toLowerCase());

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Au moins ${PASSWORD_MIN_LENGTH} caractères.`)
  .max(72, "72 caractères au maximum.")
  .regex(/[A-Za-z]/, "Au moins une lettre.")
  .regex(/[0-9]/, "Au moins un chiffre.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Saisissez votre mot de passe.").max(72),
  next: z.string().max(512).optional(),
});
export type LoginInput = z.input<typeof loginSchema>;
export type LoginOutput = z.output<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;
export type ForgotPasswordOutput = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmation: z.string(),
  })
  .refine((v) => v.password === v.confirmation, {
    message: "Les deux mots de passe ne correspondent pas.",
    path: ["confirmation"],
  });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
export type ResetPasswordOutput = z.output<typeof resetPasswordSchema>;

/** Vide accepté (null) ; sinon normalisé en E.164 (un numéro sénégalais local reçoit +221). */
const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || toE164(v) !== null, "Numéro invalide, ex. 78 181 30 43 ou +33…")
  .transform((v) => (v === "" ? null : toE164(v)));

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Nom trop court.").max(120, "Nom trop long."),
  phone: optionalPhone,
});
export type ProfileInput = z.input<typeof profileSchema>;
export type ProfileOutput = z.output<typeof profileSchema>;

const staffRole = z.enum(STAFF_ROLES, "Rôle invalide.");

export const inviteStaffSchema = z.object({
  email,
  fullName: z.string().trim().min(2, "Nom trop court.").max(120, "Nom trop long."),
  role: staffRole,
});
export type InviteStaffInput = z.input<typeof inviteStaffSchema>;
export type InviteStaffOutput = z.output<typeof inviteStaffSchema>;

export const changeRoleSchema = z.object({
  userId: z.uuid(),
  role: staffRole,
});

export const setActiveSchema = z.object({
  userId: z.uuid(),
  active: z.boolean(),
});
