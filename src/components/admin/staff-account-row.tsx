"use client";

import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { changeRole, setAccountActive } from "@/features/accounts/actions";
import type { StaffAccount } from "@/features/accounts/queries";
import { ROLE_LABELS, STAFF_ROLES } from "@/features/auth/permissions";
import { callAction } from "@/lib/call-action";

const dateFormat = new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeStyle: "short" });

export function StaffAccountRow({ account, isSelf }: { account: StaffAccount; isSelf: boolean }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(
    action: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>,
  ) {
    setMessage(null);
    startTransition(async () => {
      const res = await callAction(() => action());
      setMessage(
        res.ok ? { ok: true, text: res.message ?? "Fait." } : { ok: false, text: res.error },
      );
    });
  }

  const selectId = `role-${account.id}`;

  return (
    <li className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className="truncate">{account.fullName ?? "Sans nom"}</span>
          {isSelf ? <Badge variant="secondary">Vous</Badge> : null}
          {!account.isActive ? <Badge variant="destructive">Désactivé</Badge> : null}
        </p>
        <p className="text-muted-foreground truncate text-sm">{account.email ?? "—"}</p>
        <p className="text-muted-foreground text-xs">
          Dernière connexion :{" "}
          {account.lastSignInAt ? dateFormat.format(new Date(account.lastSignInAt)) : "jamais"}
        </p>
        {message ? (
          <p
            role={message.ok ? "status" : "alert"}
            className={message.ok ? "text-sm text-emerald-800" : "text-destructive text-sm"}
          >
            {message.text}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={selectId} className="sr-only">
          Rôle de {account.fullName ?? account.email}
        </label>
        <NativeSelect
          id={selectId}
          className="w-48"
          defaultValue={account.role}
          disabled={isSelf || pending || !account.isActive}
          onChange={(e) => {
            const role = e.target.value;
            run(() => changeRole({ userId: account.id, role }));
          }}
        >
          {STAFF_ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </NativeSelect>
        {!isSelf ? (
          <Button
            type="button"
            variant={account.isActive ? "outline" : "secondary"}
            size="sm"
            disabled={pending}
            onClick={() => {
              if (
                account.isActive &&
                !window.confirm("Désactiver ce compte ? La personne ne pourra plus se connecter.")
              )
                return;
              run(() => setAccountActive({ userId: account.id, active: !account.isActive }));
            }}
          >
            {account.isActive ? "Désactiver" : "Réactiver"}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
