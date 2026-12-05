"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PERIOD_LABELS, PERIOD_PRESETS, type Period } from "@/features/dashboard/period";

/**
 * Filtre par période (FA-131), envoyé en GET : l'URL se partage et se met en favori.
 * Saisir une date bascule sur « Dates choisies ».
 */
export function PeriodFilter({ period }: { period: Period }) {
  const [preset, setPreset] = useState<string>(period.preset);

  return (
    <form method="get" className="flex flex-wrap items-end gap-2" aria-label="Période">
      <div className="grid gap-1">
        <label htmlFor="periode" className="text-xs font-medium">
          Période
        </label>
        <NativeSelect
          id="periode"
          name="periode"
          value={preset}
          onChange={(e) => setPreset(e.target.value)}
          className="w-48"
        >
          {PERIOD_PRESETS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_LABELS[p]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1">
        <label htmlFor="du" className="text-xs font-medium">
          Du
        </label>
        <Input
          id="du"
          name="du"
          type="date"
          defaultValue={period.from}
          onChange={() => setPreset("perso")}
          className="w-40"
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor="au" className="text-xs font-medium">
          Au
        </label>
        <Input
          id="au"
          name="au"
          type="date"
          defaultValue={period.to}
          onChange={() => setPreset("perso")}
          className="w-40"
        />
      </div>
      <Button type="submit" variant="secondary">
        Afficher
      </Button>
      <Button variant="ghost" asChild>
        <Link href="/admin/dashboard">Réinitialiser</Link>
      </Button>
    </form>
  );
}
