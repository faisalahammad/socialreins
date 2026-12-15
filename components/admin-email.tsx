"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import type { Failure } from "@/lib/auth";
import {
  emailBody,
  getServerSettings,
  groupOf,
  mailProviderText,
  type MailProvider,
  removeServerSetting,
  saveServerSettings,
  sendTestMail,
  type ServerSetting,
  type ServerSettingGroup,
} from "@/lib/admin";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { Forbidden } from "@/components/admin";
import { ConfirmDialog } from "@/components/dialog";
import { SecretField } from "@/components/secret-field";
import { setupChanged } from "@/components/admin-setup";
import { useSession } from "@/components/app-shell";

const overrides: Partial<Record<Failure, ReactNode>> = {
  forbidden: "You don't have access to the admin panel.",
  invalid_value: "Check what you typed. Each box takes one line with no spaces (the address can have a name before the <address>), and the mail server address starts with smtp:// or smtps://.",
  mail_from_required: "Add the address mail comes from. Your mail provider needs it.",
  not_found: "That setting doesn't exist.",
  mail_not_configured: "Mail is not set up yet, so there is nothing to test. Save a key and an address first.",
  mail_failed: "The mail provider did not take the test email. Check the key and that the address is on the domain you set up with your provider.",
  invalid_email: "That doesn't look like an email address.",
};

const byKey = (g: ServerSettingGroup, key: string): ServerSetting => g.settings.find((s) => s.key === key)!;

export function AdminEmail() {
  const { user } = useSession();
  const id = useId();
  const [group, setGroup] = useState<ServerSettingGroup | Failure | null>(null);
  const [from, setFrom] = useState("");
  // null: the box is shut and the stored secret stays. Replace opens it empty; a Save sends a secret only once something was typed.
  const [resendKey, setResendKey] = useState<string | null>(null);
  const [smtpUrl, setSmtpUrl] = useState<string | null>(null);
  const [to, setTo] = useState(user.email);
  const [removing, setRemoving] = useState<ServerSetting | null>(null);
  const save = useAction();
  const test = useAction();

  const show = (all: Parameters<typeof groupOf>[0]) => {
    const g = groupOf(all, "email");
    if (!g) return;
    setGroup(g);
    setFrom(byKey(g, "mail.from").value ?? "");
    setResendKey(null);
    setSmtpUrl(null);
    setupChanged();
  };
  useEffect(() => {
    getServerSettings().then((s) => {
      if (isFailure(s)) return setGroup(s);
      const g = groupOf(s, "email");
      if (!g) return setGroup("not_found");
      setGroup(g);
      setFrom(byKey(g, "mail.from").value ?? "");
    });
  }, []);

  if (group === "forbidden") return <Forbidden />;
  if (isFailure(group))
    return (
      <p role="alert" className="waitlist-error">
        The email settings couldn&apos;t be loaded. {problemText(group)}
      </p>
    );
  if (!group)
    return (
      <p role="status" className="text-ink-soft">
        Loading the email settings...
      </p>
    );

  const key = byKey(group, "mail.resend_api_key");
  const smtp = byKey(group, "mail.smtp_url");
  const fromSetting = byKey(group, "mail.from");
  const ready = group.configured === true;

  function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.run("save", () => saveServerSettings(emailBody(from, resendKey ?? "", smtpUrl ?? "")), (s) => {
      show(s);
      return "Saved. Mail uses these settings now.";
    });
  }
  async function remove(s: ServerSetting) {
    const ok = await save.run("remove", () => removeServerSetting(s.key), (all) => {
      show(all);
      return "Removed. The server's own settings are used again.";
    });
    if (ok) setRemoving(null);
  }
  function onTest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    test.run("test", () => sendTestMail(to), () => `Test email sent to ${to.trim()}. Check that inbox (and the spam folder).`);
  }
  const saved = (s: ServerSetting) => s.source === "saved";

  return (
    <div className="grid gap-5">
      <p className="card p-4 font-bold">
        SocialReins emails sign-in links and notices. Until a mail provider is set up, sign-in links are only written to the server&apos;s log, which is fine
        for one person and no use for a team.
      </p>
      <section aria-labelledby={`${id}-status`} className="card grid gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${id}-status`} className="font-display text-lg font-extrabold tracking-tight">
            Mail provider
          </h2>
          <span className={`badge ${ready ? "bg-signal-deep text-paper" : "bg-ink/10 text-ink-soft"}`} data-testid="mail-status">
            {mailProviderText[(group.provider as MailProvider | undefined) ?? "log"]}
          </span>
        </div>
        <ol className="grid list-decimal gap-2 pl-5">
          <li>
            Make a free account at{" "}
            <a href="https://resend.com" target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
              resend.com
            </a>{" "}
            and add your domain there.
          </li>
          <li>Create an API key in Resend and copy it.</li>
          <li>Paste it below, with the address you want mail to come from, on that domain. Press Save. It works straight away.</li>
          <li>Send yourself a test email to check.</li>
        </ol>
        <form onSubmit={onSave} className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-key`} className="label">
              {key.label}
            </label>
            <SecretField
              id={`${id}-key`}
              label={key.label}
              masked={key.has_value ? (key.masked ?? "••••••••") : null}
              value={resendKey}
              onChange={setResendKey}
              describedBy={`${id}-key-hint`}
            />
            <p id={`${id}-key-hint`} className="hint">
              It is stored encrypted. Only its end is shown here, so it cannot be read back; Replace it to change it.
              {key.has_value && !saved(key) && " The one in use is set in the server's settings; saving one here replaces it."}
            </p>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-from`} className="label">
              {fromSetting.label}
            </label>
            <input
              id={`${id}-from`}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="field"
              placeholder="SocialReins <hello@example.com>"
              aria-describedby={`${id}-from-hint`}
              aria-invalid={save.problem === "mail_from_required" || undefined}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <p id={`${id}-from-hint`} className="hint">
              {fromSetting.help}
            </p>
          </div>
          <details className="grid gap-2">
            <summary className="cursor-pointer font-bold">Use your own mail server instead</summary>
            <div className="mt-2 grid gap-1.5">
              <label htmlFor={`${id}-smtp`} className="label">
                {smtp.label}
              </label>
              <SecretField
                id={`${id}-smtp`}
                label={smtp.label}
                masked={smtp.has_value ? (smtp.masked ?? "••••••••") : null}
                value={smtpUrl}
                onChange={setSmtpUrl}
                placeholder="smtps://user:password@smtp.example.com"
                describedBy={`${id}-smtp-hint`}
              />
              <p id={`${id}-smtp-hint`} className="hint">
                {smtp.help} The password in it is hidden here.
                {smtp.has_value && !saved(smtp) && " The one in use is set in the server's settings; saving one here replaces it."}
              </p>
            </div>
          </details>
          <Status problem={save.problem} done={save.done} overrides={overrides} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={save.busy !== null}>
              {save.busy === "save" ? "Saving..." : "Save"}
            </button>
            {[key, smtp].filter(saved).map((s) => (
              <button key={s.key} type="button" className="btn btn-secondary btn-sm" disabled={save.busy !== null} onClick={() => setRemoving(s)}>
                Remove the saved {s.key === key.key ? "Resend key" : "mail server address"}
              </button>
            ))}
          </div>
        </form>
      </section>
      <form onSubmit={onTest} aria-labelledby={`${id}-test`} className="card grid gap-3 p-5">
        <h2 id={`${id}-test`} className="font-display text-lg font-extrabold tracking-tight">
          Send a test email
        </h2>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-to`} className="label">
            Send it to
          </label>
          <input id={`${id}-to`} type="email" required autoComplete="off" className="field" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Status problem={test.problem} done={test.done} overrides={overrides} />
        <div>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={test.busy !== null || !ready}>
            {test.busy === "test" ? "Sending..." : "Send test email"}
          </button>
          {!ready && <p className="hint mt-2">Save a Resend key (or a mail server address) and the From address first.</p>}
        </div>
      </form>
      {removing && (
        <ConfirmDialog
          title={`Remove the saved ${removing.key === key.key ? "Resend key" : "mail server address"}?`}
          action={["Yes, remove", "Removing..."]}
          busy={save.busy === "remove"}
          problem={save.failedKey === "remove" ? save.problem : null}
          overrides={overrides}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        >
          It is deleted. If the server has its own setting for it, that is used again. If not, mail goes back to the server&apos;s log until you set it up again.
        </ConfirmDialog>
      )}
    </div>
  );
}
