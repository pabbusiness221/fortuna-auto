import type { ReactNode } from "react";

import { FormMessage } from "@/components/forms/form-field";
import type { Feedback } from "@/components/forms/use-action-feedback";

/**
 * Panneau d'actions arrivé à son terme (FA-283). La dernière action retire le formulaire : son
 * message de confirmation doit rester à l'écran, sinon rien n'indique qu'elle a réussi.
 */
export function ClosedPanel({ feedback, children }: { feedback: Feedback; children: ReactNode }) {
  return (
    <div className="grid gap-3">
      {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      <p className="text-muted-foreground text-sm">{children}</p>
    </div>
  );
}
