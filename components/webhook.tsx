"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { manages } from "@/lib/teams";
import { getWebhook, pingText, removeWebhook, setWebhook, testWebhook, type Webhook } from "@/lib/webhook";
import { closeDialog, ConfirmDialog, Dialog, SecretOnce } from "@/components/dialog";
import { TabIntro } from "@/components/team-tabs";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { EmptyState, Icon, LoadFailed, SkeletonRows } from "@/components/ui";

const date = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const overrides = {
  invalid_url: "Use a public https:// URL of at most 2000 characters, without a user name or password.",
  not_found: "This team has no webhook now. Reload the page to see the latest.",
};
const events = [
  ["post.target.publishing", "A post started going out on one account. A retry sends it again, then its own result."],
  ["post.target.published", "A post went out on one account."],
  ["post.target.failed", "A post could not be published on one account."],
  ["post.target.deleted", "A published post was deleted from one account."],
];
const card = "card grid min-w-0 grid-cols-1 gap-4 p-5";
const cardTitle = "text-base font-semibold";

// The Webhooks tab of Team. A team has one webhook (brain's /v1/team/webhook).
export function Webhooks() {
  const { user } = useSession();
  if (!manages(user.current_team.role)) return <p className="text-ink-soft">Only team owners and admins can manage webhooks.</p>;
  return <WebhookPage />;
}

function WebhookPage() {
  // undefined: loading; null: none set.
  const [hook, setHook] = useState<Webhook | null | Failure | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  // The secret lives only here: never in the URL or storage, and gone on reload.
  const [secret, setSecret] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const main = useAction();
  const load = () => getWebhook().then((r) => setHook(r === "not_found" ? null : r));

  useEffect(() => {
    load();
  }, []);

  function onSave(url: string) {
    main.run("save", () => setWebhook(url), (r) => {
      // A new webhook comes with its secret: the dialog stays open to show it, once.
      if ("secret" in r) {
        setHook(r.webhook);
        setSecret(r.secret);
        return;
      }
      setHook(r);
      setEditing(false);
      return "Saved. Events now go to the new URL with the same secret.";
    });
  }

  function onRemove() {
    main.run("remove", removeWebhook, () => {
      setRemoving(false);
      setHook(null);
      return "Removed the webhook. No more events will be sent.";
    });
  }

  const current = hook && !isFailure(hook) ? hook : null;
  // What failed inside a dialog is said there, not on the page under it.
  const saveFailed = main.failedKey === "save";
  const removeFailed = main.failedKey === "remove";

  return (
    <>
      <TabIntro
        action={
          hook === null && (
            <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>
              <Icon name="plus" className="size-4" />
              Add webhook
            </button>
          )
        }
      >
        SocialReins sends a POST to your URL when a post is published, fails or is deleted.
      </TabIntro>
      {editing && (
        <WebhookDialog
          current={current}
          secret={secret}
          busy={main.busy === "save"}
          problem={saveFailed ? main.problem : null}
          onSave={onSave}
          onClose={() => {
            setEditing(false);
            setSecret(null);
          }}
        />
      )}
      <section aria-labelledby="webhook-heading" className={card}>
        <h2 id="webhook-heading" className={cardTitle}>
          Webhook
        </h2>
        <Status problem={saveFailed || removeFailed ? null : main.problem} done={main.done} overrides={overrides} />
        {removing && (
          <ConfirmDialog
            title="Remove webhook"
            action={["Yes, remove", "Removing..."]}
            busy={main.busy !== null}
            problem={removeFailed ? main.problem : null}
            overrides={overrides}
            onConfirm={onRemove}
            onClose={() => setRemoving(false)}
          >
            Remove the webhook? Events stop at once, and a new one gets a new secret.
          </ConfirmDialog>
        )}
        {hook === undefined ? (
          <SkeletonRows label="Loading webhook..." rows={1} tall className="" />
        ) : isFailure(hook) ? (
          <LoadFailed
            className=""
            what="webhook"
            retry={() => {
              setHook(undefined);
              load();
            }}
          >
            The webhook couldn&apos;t be loaded. {problemText(hook)}
          </LoadFailed>
        ) : hook === null ? (
          <EmptyState title="No webhook yet." className="">
            Add one to hear about each post the moment it is published, fails or is deleted.
          </EmptyState>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-[1_1_14rem]">
              <p className="font-medium">
                <span className="sr-only">Sending to </span>
                <code className="break-all">{hook.url}</code>
              </p>
              <p className="hint">Added {date(hook.created_at)}</p>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-secondary btn-sm" disabled={main.busy !== null} onClick={() => main.run("test", testWebhook, pingText)}>
                {main.busy === "test" ? "Sending..." : "Send test"}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={main.busy !== null} onClick={() => setEditing(true)}>
                Edit
              </button>
              <button type="button" className="btn btn-quiet btn-danger btn-sm" disabled={main.busy !== null} onClick={() => setRemoving(true)}>
                Remove
              </button>
            </div>
          </div>
        )}
      </section>
      <section aria-labelledby="events-heading" className={card}>
        <div className="grid gap-0.5">
          <h2 id="events-heading" className={cardTitle}>
            Events
          </h2>
          <p className="hint">
            Each one is signed with HMAC-SHA256 in the <code>SocialReins-Signature</code> header.{" "}
            <a href="https://github.com/socialreins/brain#endpoints" className="underline decoration-2 underline-offset-4">
              How to verify it
            </a>
          </p>
        </div>
        <ul className="-my-3 divide-y divide-[var(--line)]">
          {events.map(([name, what]) => (
            <li key={name} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-3 text-sm">
              <code className="flex-[0_1_14rem]">{name}</code>
              <span className="text-ink-soft">{what}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// Add or edit the webhook: its URL, then (for a new one) the signing secret, shown once, in the same dialog.
function WebhookDialog({
  current,
  secret,
  busy,
  problem,
  onSave,
  onClose,
}: {
  current: Webhook | null;
  secret: string | null;
  busy: boolean;
  problem: Failure | null;
  onSave: (url: string) => void;
  onClose: () => void;
}) {
  // What the dialog opened for: adding sets `current` while it is still open.
  const [adding] = useState(!current);
  const [url, setUrl] = useState(current?.url ?? "");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave(url);
  }

  if (secret)
    return (
      <Dialog title="Webhook added" onClose={onClose} sticky>
        <SecretOnce label="Signing secret" secret={secret} />
      </Dialog>
    );
  return (
    <Dialog title={adding ? "Add webhook" : "Edit webhook"} onClose={onClose}>
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4">
        <div className="grid gap-1.5">
          <label htmlFor="webhook-url" className="label">
            Webhook URL
          </label>
          <input
            id="webhook-url"
            className="field"
            type="url"
            required
            autoFocus
            maxLength={2000}
            autoComplete="off"
            placeholder="https://example.com/socialreins"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-invalid={problem === "invalid_url" || undefined}
          />
          <p className="hint">
            {adding ? "You get a signing secret once it is saved. " : "The signing secret stays the same. "}Saving needs a sign-in from the last 10 minutes.
          </p>
        </div>
        <Status problem={problem} done={null} overrides={overrides} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
