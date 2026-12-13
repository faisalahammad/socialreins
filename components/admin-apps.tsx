"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import type { Failure } from "@/lib/auth";
import { appBody, appStatusText, listSocialApps, removeSocialApp, saveSocialApp, type SocialApp } from "@/lib/admin";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { Forbidden } from "@/components/admin";
import { ConfirmDialog } from "@/components/dialog";
import { setupChanged } from "@/components/admin-setup";

// What the app is called at the network, where that helps. The rest of the steps are the same everywhere.
const kind: Record<string, string> = {
  x: "a Web App with OAuth 2.0",
  google: "an OAuth client of type Web application",
};

const chip: Record<SocialApp["source"], string> = {
  none: "bg-ink/10 text-ink-soft",
  saved: "bg-signal-deep text-paper",
  env: "bg-ink/10 text-ink",
};

// The one banner of the page, and the words the product uses when a network is not set up.
export const appsBanner =
  "SocialReins runs without these, but to connect a social account you must create an app on that network and paste its credentials here. Each network needs its own app.";

function Copy({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard refused (no permission or an insecure page): the address is on the screen to select by hand.
    }
  }
  return (
    <button type="button" className="btn btn-secondary btn-sm" aria-label={`Copy ${label}`} onClick={copy}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function AppCard({ app, onChange }: { app: SocialApp; onChange: (a: SocialApp) => void }) {
  const id = useId();
  const [clientId, setClientId] = useState(app.client_id ?? "");
  const [secret, setSecret] = useState("");
  // The extra field (a webhook verify token) is only sent once something was typed in it.
  const [extra, setExtra] = useState("");
  const [asking, setAsking] = useState(false);
  const action = useAction();
  const saved = app.source === "saved";
  const field = app.extra[0];
  const several = app.redirect_uris.length > 1;

  const show = (a: SocialApp) => {
    onChange(a);
    setupChanged();
    setClientId(a.client_id ?? "");
    setSecret("");
    setExtra("");
  };
  const overrides: Partial<Record<Failure, ReactNode>> = {
    forbidden: "You don't have access to the admin panel.",
    invalid_client_id: `Check the ${app.id_label}. It is one word with no spaces, at most 200 characters.`,
    invalid_client_secret: `Check the ${app.secret_label}. It is one word with no spaces, at most 500 characters.`,
    invalid_extra: "Check the webhook verify token. It is one word with no spaces, at most 200 characters.",
    client_secret_required: `Paste the ${app.secret_label} too. Nothing is saved yet to keep.`,
    not_found: "That network can't be set up here.",
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    action.run("save", () => saveSocialApp(app.provider, appBody(clientId, secret, field ? extra : null)), (a) => {
      show(a);
      return `Saved. ${app.name} can be connected now.`;
    });
  }
  async function remove() {
    await action.run("remove", () => removeSocialApp(app.provider), (a) => {
      show(a);
      return a.source === "env" ? "Removed. The server's own settings are used again." : "Removed.";
    });
    setAsking(false);
  }

  return (
    <section aria-labelledby={`${id}-name`} className="card grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-name`} className="font-display text-lg font-extrabold tracking-tight">
          {app.name}
        </h2>
        <span className={`badge ${chip[app.source]}`}>{appStatusText[app.source]}</span>
      </div>
      <ol className="grid list-decimal gap-2 pl-5">
        <li>
          Create {kind[app.provider] ?? "an app"} at the{" "}
          <a href={app.docs_url} target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
            {app.name} developer site
          </a>
          .
        </li>
        <li>
          When it asks for a redirect URL, paste {several ? "both of these" : "this one"}:
          <ul className="mt-1.5 grid gap-1.5">
            {app.redirect_uris.map((uri) => (
              <li key={uri} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded bg-ink/5 px-2 py-1 text-sm">{uri}</code>
                <Copy text={uri} label={`the redirect URL ${uri}`} />
              </li>
            ))}
          </ul>
        </li>
        <li>
          Copy the {app.id_label} and the {app.secret_label} from the app and paste them below.
        </li>
        <li>Press Save. It works straight away.</li>
      </ol>
      <form onSubmit={onSubmit} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-id`} className="label">
            {app.id_label}
          </label>
          <input
            id={`${id}-id`}
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="field font-mono text-sm"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            aria-invalid={action.problem === "invalid_client_id" || undefined}
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-secret`} className="label">
            {app.secret_label}
          </label>
          <input
            id={`${id}-secret`}
            type="password"
            required={!saved}
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            className="field font-mono text-sm"
            placeholder={saved ? "Saved. Leave blank to keep it." : ""}
            aria-describedby={`${id}-secret-hint`}
            aria-invalid={action.problem === "invalid_client_secret" || action.problem === "client_secret_required" || undefined}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
          <p id={`${id}-secret-hint`} className="hint">
            It is stored encrypted and never shown again.
          </p>
        </div>
        {field && (
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-extra`} className="label">
              {field.label}
            </label>
            <input
              id={`${id}-extra`}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="field font-mono text-sm"
              placeholder={field.set ? "Saved. Leave blank to keep it." : ""}
              aria-describedby={`${id}-extra-hint`}
              aria-invalid={action.problem === "invalid_extra" || undefined}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
            <p id={`${id}-extra-hint`} className="hint">
              Only for webhooks: a word you make up, which you also type in the app&apos;s webhook settings.
            </p>
          </div>
        )}
        <Status problem={action.problem} done={action.done} overrides={overrides} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={action.busy !== null}>
            {action.busy === "save" ? "Saving..." : "Save"}
          </button>
          {saved && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={action.busy !== null} onClick={() => setAsking(true)}>
              Remove
            </button>
          )}
        </div>
      </form>
      {asking && (
        <ConfirmDialog
          title={`Remove the ${app.name} app?`}
          action={["Yes, remove", "Removing..."]}
          busy={action.busy === "remove"}
          problem={action.problem}
          overrides={overrides}
          onConfirm={remove}
          onClose={() => setAsking(false)}
        >
          The saved credentials are deleted. If the server has its own settings for {app.name}, those are used again. If not, {app.name} can&apos;t be connected until
          you set it up again.
        </ConfirmDialog>
      )}
    </section>
  );
}

export function AdminApps() {
  const [apps, setApps] = useState<SocialApp[] | Failure | null>(null);
  useEffect(() => {
    listSocialApps().then(setApps);
  }, []);

  if (apps === "forbidden") return <Forbidden />;
  if (isFailure(apps))
    return (
      <p role="alert" className="waitlist-error">
        The social apps couldn&apos;t be loaded. {problemText(apps)}
      </p>
    );
  if (!apps)
    return (
      <p role="status" className="text-ink-soft">
        Loading the social apps...
      </p>
    );
  return (
    <div className="grid gap-5">
      <p className="card p-4 font-bold">{appsBanner}</p>
      {apps.map((a) => (
        <AppCard key={a.provider} app={a} onChange={(next) => setApps((list) => (Array.isArray(list) ? list.map((x) => (x.provider === next.provider ? next : x)) : list))} />
      ))}
    </div>
  );
}
