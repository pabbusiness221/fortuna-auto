import type { Instrumentation } from "next";

import { buildErrorReport } from "@/features/monitoring/report";

/** Surveillance des erreurs serveur (FA-171) : une ligne JSON par erreur dans les journaux. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  console.error(JSON.stringify(buildErrorReport(error, request, context)));
};
