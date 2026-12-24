"use client";

import { Fragment, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import type { Failure } from "@/lib/auth";
import { appBody, appDocsHref, appStatusText, listSocialApps, newVerifyToken, removeSocialApp, saveSocialApp, saveSocialAppFlag, type SocialApp } from "@/lib/admin";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { Forbidden } from "@/components/admin";
import { ConfirmDialog } from "@/components/dialog";
import { setupChanged } from "@/components/admin-setup";
import { KeyLikeField, SecretField } from "@/components/secret-field";
import { AdminSettingsGroup } from "@/components/admin-settings-group";

// What the app is called at the network, where that helps. The rest of the steps are the same everywhere.
const kind: Record<string, string> = {
  "linkedin-pages": "a second app, for Pages only,",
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
  "Without an app for a network, nobody can connect an account on it. Create an app on that network and paste its credentials here. Each network needs its own app.";

// The networks with no app to make, said once on the page: they are not cards because there is nothing to save.
export const noAppText = "Bluesky, Mastodon and Telegram need no app: connect them from Accounts.";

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

// The approval a network can grant the app (Meta's Human Agent, LinkedIn's Community Management API): one tick, saved when it is pressed.
function FlagTick({ provider, flag, onChange }: { provider: string; flag: NonNullable<SocialApp["flag"]>; onChange: (a: SocialApp) => void }) {
  const id = useId();
  const action = useAction();
  const overrides: Partial<Record<Failure, ReactNode>> = {
    forbidden: "You don't have access to the admin panel.",
    not_found: "That network has no such tick.",
  };
  function toggle(on: boolean) {
    action.run("flag", () => saveSocialAppFlag(provider, on), (a) => {
      onChange(a);
      return on ? "Saved. It is on." : "Saved. It is off.";
    });
  }
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="flex items-start gap-2 font-bold">
        <input id={id} type="checkbox" className="mt-1" checked={flag.on} disabled={action.busy !== null} aria-describedby={`${id}-hint`} onChange={(e) => toggle(e.target.checked)} />
        <span>{flag.label}</span>
      </label>
      <p id={`${id}-hint`} className="hint pl-6">
        {flag.help}
        {flag.source === "env" && " It is on because of the server's own settings; ticking or unticking here replaces them."}
      </p>
      <div className="pl-6">
        <Status problem={action.problem} done={action.done} overrides={overrides} />
      </div>
    </div>
  );
}

function AppCard({ app, onChange }: { app: SocialApp; onChange: (a: SocialApp) => void }) {
  const id = useId();
  const [clientId, setClientId] = useState(app.client_id ?? "");
  // null: the box is shut and the stored secret stays; Replace opens it empty. A Save sends a secret only once something was typed.
  const [secret, setSecret] = useState<string | null>(null);
  // The extra field (a webhook verify token) is a secret too, and is only sent once something was typed in it.
  const [extra, setExtra] = useState<string | null>(null);
  // A token made here with Generate, shown once so it can be copied into the network's webhook settings. It is sent with the next Save
  // and gone from the page after it: only its end shows then, like any saved secret.
  const [generated, setGenerated] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const action = useAction();
  const saved = app.source === "saved";
  const field = app.extra[0];
  const several = app.redirect_uris.length > 1;
  const webhooks = app.webhook_uris ?? [];
  const scopes = app.scopes ?? [];
  const notes = app.notes ?? [];
  const missing = !!field?.required && !field.in_use && generated === null;

  const show = (a: SocialApp) => {
    onChange(a);
    setupChanged();
    setClientId(a.client_id ?? "");
    setSecret(null);
    setExtra(null);
    setGenerated(null);
  };
  // The tick saves on its own: what is typed in the form below, and not saved yet, stays.
  const ticked = (a: SocialApp) => {
    onChange(a);
    setupChanged();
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
    action.run("save", () => saveSocialApp(app.provider, appBody(clientId, secret ?? "", field ? (generated ?? extra) : null)), (a) => {
      show(a);
      // LinkedIn refuses the Page permissions before its approval, so brain connects no Page until the tick is on.
      return a.provider === "linkedin-pages" && !a.flag?.on ? "Saved. Tick the approval below once LinkedIn granted it." : `Saved. ${app.name} can be connected now.`;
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
      {webhooks.length > 0 && (
        <div className="grid gap-1.5">
          <h3 className="label">Webhook address</h3>
          <p className="hint">
            In the app&apos;s webhook settings, paste {webhooks.length > 1 ? "these" : "this"} as the callback URL. The verify token below goes beside it.
          </p>
          <ul className="grid gap-1.5">
            {webhooks.map((uri) => (
              <li key={uri} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded bg-ink/5 px-2 py-1 text-sm">{uri}</code>
                <Copy text={uri} label={`the webhook address ${uri}`} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {scopes.length > 0 && (
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="label">Permissions to request</h3>
            <Copy text={scopes.join(", ")} label="the permissions" />
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {scopes.map((scope) => (
              <li key={scope}>
                <code className="rounded bg-ink/5 px-2 py-0.5 text-sm">{scope}</code>
              </li>
            ))}
          </ul>
        </div>
      )}
      {notes.length > 0 && (
        <ul className="grid list-disc gap-1 pl-5 text-sm text-ink-soft">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <p className="text-sm">
        <Link href={appDocsHref(app.provider)} className="underline decoration-2 underline-offset-4">
          Step by step guide for {app.name}
        </Link>
      </p>
      {app.flag && <FlagTick provider={app.provider} flag={app.flag} onChange={ticked} />}
      <form onSubmit={onSubmit} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-id`} className="label">
            {app.id_label}
          </label>
          <KeyLikeField
            id={`${id}-id`}
            label={app.id_label}
            required
            saved={app.client_id ?? ""}
            value={clientId}
            onChange={setClientId}
            invalid={action.problem === "invalid_client_id"}
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-secret`} className="label">
            {app.secret_label}
          </label>
          <SecretField
            id={`${id}-secret`}
            label={app.secret_label}
            required={!saved}
            masked={saved ? (app.secret_masked ?? "••••••••") : null}
            value={secret}
            onChange={setSecret}
            describedBy={`${id}-secret-hint`}
            invalid={action.problem === "invalid_client_secret" || action.problem === "client_secret_required"}
          />
          <p id={`${id}-secret-hint`} className="hint">
            It is stored encrypted. Only its end is shown here, so it cannot be read back; Replace it to change it.
            {app.source === "env" && ` The server's own settings have one in use (${app.secret_masked ?? "••••••••"}); saving one here replaces it.`}
          </p>
        </div>
        {field && (
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={`${id}-extra`} className="label">
                {field.label}
              </label>
              {field.required && <span className="badge bg-signal-deep text-paper">Needed</span>}
            </div>
            {generated === null ? (
              <SecretField
                id={`${id}-extra`}
                label={field.label}
                masked={field.set ? (field.masked ?? "••••••••") : null}
                value={extra}
                onChange={setExtra}
                describedBy={`${id}-extra-hint`}
                invalid={action.problem === "invalid_extra"}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <code id={`${id}-extra`} data-testid="generated-token" className="min-w-0 flex-1 break-all rounded bg-ink/5 px-2 py-1 text-sm">
                  {generated}
                </code>
                <Copy text={generated} label="the verify token" />
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setGenerated(null)}>
                  Discard
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Generate a verify token"
                onClick={() => {
                  setGenerated(newVerifyToken());
                  setExtra(null);
                }}
              >
                Generate
              </button>
              <p id={`${id}-extra-hint`} className="hint min-w-0 flex-1">
                {field.help ?? "Only for webhooks: a word you make up, which you also type in the app's webhook settings."}
                {generated !== null && " This one is shown only now: copy it, paste it into the app's webhook settings, then press Save."}
              </p>
            </div>
            {missing && (
              <p role="status" aria-label="Verify token missing" className="rounded border border-ink/20 bg-ink/5 p-2 text-sm font-bold">
                No verify token is set, so Facebook and Instagram comments and messages will not arrive. Publishing still works.
              </p>
            )}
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

// Google Drive for media rides on the Google app above: the same OAuth client, one more permission (`drive.file`, only the files a person picks), and
// a Picker key and project number for Google's file picker. Optional: until both are saved, no team is offered Google Drive.
function GoogleDrive() {
  return (
    <AdminSettingsGroup
      group="google_drive"
      intro="Optional. Lets a team pick videos from a Google Drive account in the composer, without uploading them. Teams switch it on themselves, under Team, Google Drive."
      steps={[
        <>Use the same Google Cloud project as the Google app above. Under APIs &amp; Services, Library, enable the Google Drive API and the Google Picker API.</>,
        <>Under APIs &amp; Services, OAuth consent screen (Google Auth platform, Data access), add the scope <code className="break-all rounded bg-ink/5 px-1.5 py-0.5 text-sm">https://www.googleapis.com/auth/drive.file</code>. It only reaches the files a person picks, not the rest of the Drive.</>,
        <>Under APIs &amp; Services, Credentials, open your OAuth client and add the redirect address ending in /connect/drive/callback that the Google app above lists.</>,
        <>Under APIs &amp; Services, Credentials, choose Create credentials, API key. Restrict it to Websites (HTTP referrers) with this site&apos;s web address, and to the Google Picker API. Paste it below as the Picker API key.</>,
        <>Copy the project number (Dashboard, Project info, or IAM &amp; Admin, Settings) and paste it below. Press Save. It works straight away.</>,
      ]}
      badge={(g) => (g.configured ? { text: "Offered to teams", on: true } : { text: "Not set up", on: false })}
      overrides={{
        google_drive_incomplete: "Set the Picker API key and the project number together, or leave both empty.",
        invalid_value: "Check what you typed. The key is letters, digits, dashes and underscores; the project number is digits only.",
      }}
    />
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
      <p className="text-sm text-ink-soft">{noAppText}</p>
      {apps.map((a) => (
        <Fragment key={a.provider}>
          <AppCard app={a} onChange={(next) => setApps((list) => (Array.isArray(list) ? list.map((x) => (x.provider === next.provider ? next : x)) : list))} />
          {a.provider === "google" && <GoogleDrive />}
        </Fragment>
      ))}
    </div>
  );
}
