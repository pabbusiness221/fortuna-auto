"use client";

import { usePathname } from "next/navigation";
import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { AdminNewCounts } from "@/features/notifications/admin-kinds";

/**
 * Compteurs de nouvelles demandes partagés par la cloche et les badges du menu (FA-242).
 * Relus toutes les minutes, au retour sur l'onglet et après chaque changement de page
 * (une demande vient peut-être d'être traitée).
 */
const REFRESH_MS = 60_000;
const AdminNewCountsContext = createContext<AdminNewCounts | null>(null);
const EnableContext = createContext<(() => void) | null>(null);

/**
 * FA-274 (audit BUG-018) : le gabarit ne connaît pas la session (pré-rendu). Les compteurs ne
 * sont donc lus qu'une fois activés par le menu, rendu seulement pour le personnel : un client
 * sur la page « Accès refusé » ne déclenche plus d'appel refusé (401).
 */
export function AdminNewCountsProvider({ children }: { children: ReactNode }) {
  const [counts, setCounts] = useState<AdminNewCounts | null>(null);
  const [enabled, setEnabled] = useState(false);
  const enable = useCallback(() => setEnabled(true), []);
  const active = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/nouveautes", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AdminNewCounts;
      if (active.current) setCounts(data);
    } catch {
      // Réseau indisponible : on garde les derniers compteurs connus.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    active.current = true;
    function onVisible() {
      if (document.visibilityState === "visible") void load();
    }
    const timer = window.setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, load]);

  return (
    <EnableContext value={enable}>
      <AdminNewCountsContext value={counts}>
        {/* L'adresse n'est connue qu'à l'exécution : isolée pour ne pas bloquer le pré-rendu. */}
        {enabled ? (
          <Suspense fallback={null}>
            <ReloadOnNavigation onNavigate={load} />
          </Suspense>
        ) : null}
        {children}
      </AdminNewCountsContext>
    </EnableContext>
  );
}

/** Rendu par le menu du personnel : active la lecture des compteurs (FA-274). */
export function AdminNewCountsActivator() {
  const enable = useContext(EnableContext);
  useEffect(() => {
    enable?.();
  }, [enable]);
  return null;
}

/** Recharge les compteurs au premier affichage puis à chaque changement de page. */
function ReloadOnNavigation({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  useEffect(() => {
    onNavigate();
  }, [pathname, onNavigate]);
  return null;
}

export function useAdminNewCounts(): AdminNewCounts | null {
  return useContext(AdminNewCountsContext);
}
