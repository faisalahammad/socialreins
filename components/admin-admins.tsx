"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Failure } from "@/lib/auth";
import { addAdmin, adminSourceText, listAdmins, removeAdmin, type AdminList, type SiteAdmin } from "@/lib/admin";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { Forbidden } from "@/components/admin";
import { ConfirmDialog } from "@/components/dialog";
import { MaskedEmail, useReveal } from "@/components/masked-email";
import { maskEmail } from "@/lib/mask-email";
import { setupChanged } from "@/components/admin-setup";

const overrides: Partial<Record<Failure, string>> = {
  forbidden: "You don't have access to the admin panel.",
  invalid_email: "That doesn't look like an email address. Check it and try again.",
  set_by_server: "This admin is set in the server's settings (ADMIN_EMAILS or OWNER_EMAIL), so it can't be removed here.",
  last_admin: "That is the only admin you have named. Name someone else first.",
};

export function AdminAdmins() {
  const [list, setList] = useState<AdminList | Failure | null>(null);
  const [email, setEmail] = useState("");
  const [removing, setRemoving] = useState<SiteAdmin | null>(null);
  const action = useAction();
  // Whose address is shown in full: by the address itself, nobody's until an eye is pressed (see `useReveal`).
  const { isShown, toggle } = useReveal("admins");
  useEffect(() => {
    listAdmins().then(setList);
  }, []);

  if (list === "forbidden") return <Forbidden />;
  if (isFailure(list))
    return (
      <p role="alert" className="waitlist-error">
        The admins couldn&apos;t be loaded. {problemText(list)}
      </p>
    );
  if (!list)
    return (
      <p role="status" className="text-ink-soft">
        Loading the admins...
      </p>
    );

  // How an admin is named in a sentence or a label: masked, unless their address is shown.
  const who = (address: string) => (isShown(address) ? address : maskEmail(address));
  const show = (l: AdminList) => {
    setList(l);
    setupChanged();
  };
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    action.run("add", () => addAdmin(email), (l) => {
      show(l);
      const added = email.trim();
      setEmail("");
      return `${who(added)} is an admin now.`;
    });
  }
  async function remove(a: SiteAdmin) {
    const ok = await action.run("remove", () => removeAdmin(a.email), (l) => {
      show(l);
      return `${who(a.email)} is no longer an admin.`;
    });
    if (ok) setRemoving(null);
  }

  return (
    <div className="grid gap-5">
      {list.notice === "first_user" && (
        <p role="note" className="card p-4 font-bold" data-testid="first-user-notice">
          Nobody is named as an admin yet, so the first account on this server is the admin. That is you, if you signed in first. Add your own
          email below, and anyone who should help you run this server, so it stays that way.
        </p>
      )}
      <section aria-labelledby="admins-list" className="card grid gap-3 p-5">
        <h2 id="admins-list" className="font-display text-lg font-extrabold tracking-tight">
          Admins
        </h2>
        <p className="text-ink-soft">
          An admin can open this admin console: the users, the sign-up rules and the settings of this server. The server always keeps at least one.
        </p>
        <ul className="grid gap-2">
          {list.admins.map((a) => (
            <li key={a.email} className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-2 first:border-0 first:pt-0">
              <div className="min-w-0">
                <p className="font-bold">
                  <MaskedEmail email={a.email} shown={isShown(a.email)} onToggle={() => toggle(a.email)} />
                </p>
                <p className="text-sm text-ink-soft">{adminSourceText[a.source]}</p>
              </div>
              {a.removable && (
                <button type="button" className="btn btn-secondary btn-sm" aria-label={`Remove ${who(a.email)}`} onClick={() => setRemoving(a)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <form onSubmit={onSubmit} className="card grid gap-3 p-5">
        <h2 className="font-display text-lg font-extrabold tracking-tight">Add an admin</h2>
        <div className="grid gap-1.5">
          <label htmlFor="admin-email" className="label">
            Email address
          </label>
          <input
            id="admin-email"
            type="email"
            required
            autoComplete="off"
            className="field"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={action.problem === "invalid_email" || undefined}
          />
          <p className="hint">They don&apos;t need an account yet. When they sign up with this address, they are an admin.</p>
        </div>
        <Status problem={action.failedKey === "add" ? action.problem : null} done={action.done} overrides={overrides} />
        <div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={action.busy !== null}>
            {action.busy === "add" ? "Adding..." : "Add admin"}
          </button>
        </div>
      </form>
      {removing && (
        <ConfirmDialog
          title={`Remove ${who(removing.email)} as an admin?`}
          action={["Yes, remove", "Removing..."]}
          busy={action.busy === "remove"}
          problem={action.failedKey === "remove" ? action.problem : null}
          overrides={overrides}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        >
          They can no longer open the admin console. Their account and teams are not touched.
        </ConfirmDialog>
      )}
    </div>
  );
}
