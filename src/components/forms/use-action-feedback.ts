"use client";

import { useState, useTransition } from "react";

import type { ActionResult } from "@/features/auth/session";
import { callAction } from "@/lib/call-action";

export type Feedback = { tone: "error" | "success"; text: string } | null;

/** Exécute une Server Action dans une transition et en garde le message de retour. */
export function useActionFeedback() {
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [pending, startTransition] = useTransition();

  function run<T>(action: () => Promise<ActionResult<T> | undefined>, onSuccess?: () => void) {
    setFeedback(null);
    startTransition(async () => {
      const res = await callAction(() => action());
      if (!res) return; // redirection effectuée par l'action
      if (res.ok) {
        onSuccess?.();
        if (res.message) setFeedback({ tone: "success", text: res.message });
      } else {
        setFeedback({ tone: "error", text: res.error });
      }
    });
  }

  return { feedback, pending, run, setFeedback };
}
