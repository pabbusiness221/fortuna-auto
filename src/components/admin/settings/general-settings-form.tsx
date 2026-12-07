"use client";

import { TEXTAREA } from "@/components/brokerage/criteria-fields";
import { FormField, FormMessage, fieldAria } from "@/components/forms/form-field";
import { useActionFeedback } from "@/components/forms/use-action-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveGeneralSettings } from "@/features/settings/actions";
import type { GeneralSettings } from "@/features/settings/queries";
import {
  SOCIAL_NETWORKS,
  WEEK_DAY_LABELS,
  WEEK_DAYS,
  type OpeningSlot,
} from "@/features/site/business-profile";

const field = (data: FormData, key: string) => String(data.get(key) ?? "");

/** Horaires saisis jour par jour : un jour sans aucune heure est fermé. */
function openingSlots(data: FormData): OpeningSlot[] {
  return WEEK_DAYS.flatMap((day) => {
    const opens = field(data, `opens-${day}`);
    const closes = field(data, `closes-${day}`);
    return opens || closes ? [{ day, opens, closes }] : [];
  });
}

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
            phoneSecondary: field(data, "phoneSecondary"),
            contactEmail: field(data, "contactEmail"),
            openingHours: field(data, "openingHours"),
            publicationDirector: field(data, "publicationDirector"),
            waveAccount: field(data, "waveAccount"),
            orangeMoneyAccount: field(data, "orangeMoneyAccount"),
            city: field(data, "city"),
            latitude: field(data, "latitude"),
            longitude: field(data, "longitude"),
            openingHoursSpec: openingSlots(data),
            facebookUrl: field(data, "facebookUrl"),
            instagramUrl: field(data, "instagramUrl"),
            tiktokUrl: field(data, "tiktokUrl"),
            youtubeUrl: field(data, "youtubeUrl"),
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
        <FormField
          id="set-phone-2"
          label="Second numéro (facultatif)"
          hint="Affiché à côté du numéro principal. WhatsApp reste sur le numéro principal."
        >
          <Input
            {...fieldAria("set-phone-2", undefined, "hint")}
            name="phoneSecondary"
            type="tel"
            autoComplete="off"
            defaultValue={defaults.phoneSecondaryE164 ?? ""}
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
        <fieldset className="grid gap-5 border-t border-neutral-200 pt-5 sm:col-span-2 sm:grid-cols-2">
          <legend className="sr-only">Référencement local</legend>
          <div className="sm:col-span-2">
            <h3 className="font-display text-base font-semibold">Référencement local</h3>
            <p className="text-sm text-neutral-600">
              Lus par les moteurs de recherche. Utilisez exactement les mêmes informations que sur
              la fiche Google Business Profile. Un champ vide n&apos;est jamais affiché.
            </p>
          </div>
          <FormField
            id="set-city"
            label="Ville du point de vente (facultatif)"
            hint="Ajoutée au titre des fiches véhicules."
          >
            <Input
              {...fieldAria("set-city", undefined, "hint")}
              name="city"
              maxLength={80}
              defaultValue={defaults.city ?? ""}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="set-lat" label="Latitude (facultatif)">
              <Input
                {...fieldAria("set-lat")}
                name="latitude"
                inputMode="decimal"
                placeholder="ex. 14.6928"
                defaultValue={defaults.latitude ?? ""}
              />
            </FormField>
            <FormField id="set-lng" label="Longitude (facultatif)">
              <Input
                {...fieldAria("set-lng")}
                name="longitude"
                inputMode="decimal"
                placeholder="ex. -17.4467"
                defaultValue={defaults.longitude ?? ""}
              />
            </FormField>
          </div>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium">Horaires structurés (facultatif)</p>
            <p className="mb-3 text-xs text-neutral-600">
              Laissez les deux heures vides pour un jour de fermeture.
            </p>
            <div className="grid gap-2">
              {WEEK_DAYS.map((day) => {
                const slot = defaults.openingHoursSpec?.find((s) => s.day === day);
                return (
                  <div key={day} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-3">
                    <span className="text-sm">{WEEK_DAY_LABELS[day]}</span>
                    <Input
                      type="time"
                      name={`opens-${day}`}
                      aria-label={`${WEEK_DAY_LABELS[day]} : ouverture`}
                      defaultValue={slot?.opens ?? ""}
                    />
                    <Input
                      type="time"
                      name={`closes-${day}`}
                      aria-label={`${WEEK_DAY_LABELS[day]} : fermeture`}
                      defaultValue={slot?.closes ?? ""}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          {SOCIAL_NETWORKS.map((network) => (
            <FormField
              key={network.key}
              id={`set-${network.key}`}
              label={`${network.label} (facultatif)`}
            >
              <Input
                {...fieldAria(`set-${network.key}`)}
                name={`${network.key}Url`}
                type="url"
                inputMode="url"
                placeholder="https://"
                maxLength={300}
                defaultValue={defaults.social[network.key] ?? ""}
              />
            </FormField>
          ))}
        </fieldset>
        <Button type="submit" className="justify-self-start">
          Enregistrer
        </Button>
      </fieldset>
    </form>
  );
}
