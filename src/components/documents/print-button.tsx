"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Impression ou enregistrement en PDF du document affiché (boîte de dialogue du navigateur). */
export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()}>
      <Printer aria-hidden /> Imprimer ou enregistrer en PDF
    </Button>
  );
}
