"use client";

import { ErrorScreen } from "@/components/site/error-screen";

export default function SegmentError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      home={{ href: "/admin/dashboard", label: "Tableau de bord" }}
    />
  );
}
