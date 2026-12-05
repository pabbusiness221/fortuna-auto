"use client";

import { TEXTAREA } from "@/components/brokerage/criteria-fields";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveGeneralSettings } from "@/features/settings/actions";
import type { GeneralSettings } from "@/features/settings/queries";

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

/** Coordonnées de l'entreprise (FA-134) ; la base revérifie le rôle et le format. */
export function GeneralSettingsForm({ defaults }: { defaults: GeneralSettings }) {
  const { feedback, pending, run } = useActionFeedback();
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(() =>
          saveGeneralSettings({
            companyName: field(data, "companyName"),
            slogan: field(data, "slogan"),
            phone: field(data, "phone"),
            contactEmail: field(data, "contactEmail"),
            openingHours: field(data, "openingHours"),
            publicationDirector: field(data, "publicationDirector"),
            waveAccount: field(data, "waveAccount"),
            orangeMoneyAccount: field(data, "orangeMoneyAccount"),
          }),
        );
      }}
    >
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <FormField id="set-name" label="Nom commercial">
          <Input
            {...fieldAria("set-name")}
            name="companyName"
            required
            maxLength={80}
            defaultValue={defaults.companyName}
          />
        </FormField>
        <FormField id="set-slogan" label="Slogan">
          <Input
            {...fieldAria("set-slogan")}
            name="slogan"
            required
            maxLength={120}
            defaultValue={defaults.slogan}
          />
        </FormField>
        <FormField
          id="set-phone"
          label="Téléphone et WhatsApp"
          hint="Numéro sénégalais sans indicatif, ou numéro international avec +."
        >
          <Input
            {...fieldAria("set-phone", undefined, "hint")}
            name="phone"
            type="tel"
            required
            autoComplete="off"
            defaultValue={defaults.phoneE164}
          />
        </FormField>
        <FormField id="set-email" label="E-mail de contact (facultatif)">
          <Input
            {...fieldAria("set-email")}
            name="contactEmail"
            type="email"
            maxLength={200}
            defaultValue={defaults.contactEmail ?? ""}
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="set-hours" label="Horaires d'ouverture (facultatif)">
            <textarea
              {...fieldAria("set-hours")}
              name="openingHours"
              rows={2}
              maxLength={300}
              defaultValue={defaults.openingHours ?? ""}
              className={TEXTAREA}
            />
          </FormField>
        </div>
        <FormField
          id="set-director"
          label="Directeur de la publication (facultatif)"
          hint="Affiché dans les mentions légales."
        >
          <Input
            {...fieldAria("set-director", undefined, "hint")}
            name="publicationDirector"
            maxLength={120}
            defaultValue={defaults.publicationDirector ?? ""}
          />
        </FormField>
        <div />
        <FormField
          id="set-wave"
          label="Compte Wave (facultatif)"
          hint="Interne : jamais affiché sur le site public."
        >
          <Input
            {...fieldAria("set-wave", undefined, "hint")}
            name="waveAccount"
            maxLength={60}
            defaultValue={defaults.waveAccount ?? ""}
          />
        </FormField>
        <FormField
          id="set-om"
          label="Compte Orange Money (facultatif)"
          hint="Interne : jamais affiché sur le site public."
        >
          <Input
            {...fieldAria("set-om", undefined, "hint")}
            name="orangeMoneyAccount"
            maxLength={60}
            defaultValue={defaults.orangeMoneyAccount ?? ""}
          />
        </FormField>
        <Button type="submit" className="justify-self-start">
          Enregistrer
        </Button>
      </fieldset>
    </form>
  );
}
