"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { createToken, listTokens, revokeToken, type ApiToken } from "@/lib/api-tokens";
import { listSets, type SocialSet } from "@/lib/sets";
import { manages } from "@/lib/teams";
import { apiUrl } from "@/lib/waitlist";
import { closeDialog, ConfirmDialog, Dialog, SecretOnce } from "@/components/dialog";
import { ConnectAiDialog, InboxCheck } from "@/components/connect-ai";
import { TabIntro } from "@/components/team-tabs";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { EmptyState, Icon, LoadFailed, SkeletonRows } from "@/components/ui";

const date = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const expiries = [
  { value: "", label: "Never" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "365 days" },
];
const overrides = {
  invalid_set: "That set no longer exists. Reload the page and pick another.",
  invalid_expiry: "Pick one of the expiry options in the list.",
  too_many_tokens: "This team already has 20 tokens, the most allowed. Revoke one first.",
};
// One token per row: a table on a wide screen, stacked lines on a phone.
const columns = "sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_6.5rem_6.5rem_4.5rem]";
// A column's name, said in the row itself where the table's head is hidden.
const Head = ({ children }: { children: string }) => <span className="text-ink-soft sm:hidden">{children}: </span>;

// The API tokens tab of Team.
export function ApiTokens() {
  const { user } = useSession();
  if (!manages(user.current_team.role)) return <p className="text-ink-soft">Only team owners and admins can manage API tokens.</p>;
  return <TokensPage />;
}

function TokensPage() {
  const [tokens, setTokens] = useState<ApiToken[] | Failure | null>(null);
  const [sets, setSets] = useState<SocialSet[]>([]);
  const [creating, setCreating] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [revoking, setRevoking] = useState<ApiToken | null>(null);
  const main = useAction();

  useEffect(() => {
    listTokens().then(setTokens);
    listSets().then((r) => Array.isArray(r) && setSets(r));
  }, []);

  function onRevoke(t: ApiToken) {
    main.run("revoke", () => revokeToken(t.id), () => {
      setRevoking(null);
      setTokens((l) => (Array.isArray(l) ? l.filter((x) => x.id !== t.id) : l));
      return `Revoked ${t.name}. It stops working at once.`;
    });
  }

  const scopeName = (id: string | null) => (id ? (sets.find((s) => s.id === id)?.name ?? "One set") : "Whole team");

  return (
    <>
      <TabIntro
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setConnecting(true)}>
              <Icon name="plus" className="size-4" />
              Connect an AI assistant
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setCreating(true)}>
              Create token
            </button>
          </div>
        }
      >
        A token lets a server or an AI assistant use SocialReins for this team. A set token sees only that set&apos;s accounts and posts.
      </TabIntro>
      {connecting && <ConnectAiDialog sets={sets} onCreated={(t) => setTokens((l) => [t, ...(Array.isArray(l) ? l : [])])} onClose={() => setConnecting(false)} />}
      {creating && <TokenDialog sets={sets} onCreated={(t) => setTokens((l) => [t, ...(Array.isArray(l) ? l : [])])} onClose={() => setCreating(false)} />}
      <section aria-labelledby="tokens-heading" className="card grid min-w-0 grid-cols-1 gap-4 p-5">
        <h2 id="tokens-heading" className="text-base font-semibold">
          Tokens
        </h2>
        <Status problem={null} done={main.done} overrides={overrides} />
        {revoking && (
          <ConfirmDialog
            title="Revoke token"
            action={["Yes, revoke", "Revoking..."]}
            busy={main.busy !== null}
            problem={main.problem}
            overrides={overrides}
            onConfirm={() => onRevoke(revoking)}
            onClose={() => setRevoking(null)}
          >
            Revoke {revoking.name}? Anything using it stops working at once.
          </ConfirmDialog>
        )}
        {tokens === null ? (
          <SkeletonRows label="Loading tokens..." rows={2} tall className="" />
        ) : isFailure(tokens) ? (
          <LoadFailed
            className=""
            what="tokens"
            retry={() => {
              setTokens(null);
              listTokens().then(setTokens);
            }}
          >
            Tokens couldn&apos;t be loaded. {problemText(tokens)}
          </LoadFailed>
        ) : tokens.length === 0 ? (
          <EmptyState title="No API tokens yet." className="">
            Create one to let a script or another tool post for this team.
          </EmptyState>
        ) : (
          <div className="enter -my-3">
            <div aria-hidden className={`hidden gap-x-4 border-b border-[var(--line)] py-2 text-xs font-semibold text-ink-soft sm:grid ${columns}`}>
              <span>Name</span>
              <span>Scope</span>
              <span>Last used</span>
              <span>Expires</span>
            </div>
            <ul className="divide-y divide-[var(--line)]">
              {tokens.map((t) => (
                <li key={t.id} className={`grid gap-x-4 gap-y-1 py-3 text-sm sm:items-center ${columns}`}>
                  <div className="min-w-0">
                    <p className="truncate text-base font-medium sm:text-sm">{t.name}</p>
                    <p className="hint truncate">
                      <code>{t.prefix_hint}...</code>, created {date(t.created_at)}
                    </p>
                  </div>
                  <p className="min-w-0">
                    <Head>Scope</Head>
                    {scopeName(t.social_set_id)}
                    {t.read_only && <span className="badge tone ml-2">Read only</span>}
                    {t.inbox && <span className="badge tone ml-2">Inbox</span>}
                  </p>
                  <p>
                    <Head>Last used</Head>
                    {t.last_used_at ? date(t.last_used_at) : "Never"}
                  </p>
                  <p>
                    <Head>Expires</Head>
                    {t.expires_at ? date(t.expires_at) : "Never"}
                  </p>
                  <button
                    type="button"
                    className="btn btn-quiet btn-danger btn-sm justify-self-start sm:justify-self-end"
                    disabled={main.busy !== null}
                    aria-label={`Revoke ${t.name}`}
                    onClick={() => setRevoking(t)}
                  >
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </>
  );
}

// Create token: the form, then the new secret, shown once, in the same dialog.
function TokenDialog({ sets, onCreated, onClose }: { sets: SocialSet[]; onCreated: (t: ApiToken) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [setId, setSetId] = useState("");
  const [expiry, setExpiry] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const [inbox, setInbox] = useState(false);
  const [created, setCreated] = useState<{ name: string; secret: string } | null>(null);
  const { busy, problem, run } = useAction();

  function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = { name, ...(setId && { social_set_id: setId }), ...(expiry && { expires_in_days: Number(expiry) }), ...(readOnly && { read_only: true }), ...(inbox && !setId && { inbox: true }) };
    run("create", () => createToken(body), (r) => {
      onCreated(r.token);
      setCreated({ name: r.token.name, secret: r.secret });
    });
  }

  if (created)
    return (
      <Dialog title="Token created" onClose={onClose} sticky>
        <SecretOnce label={`Secret for ${created.name}`} secret={created.secret}>
          <div className="grid gap-1.5">
            <p className="hint">Try it:</p>
            <pre className="overflow-x-auto rounded-md bg-ink/5 p-3 text-sm">
              <code>{`curl -H "Authorization: Bearer <token>" ${apiUrl}/v1/me`}</code>
            </pre>
          </div>
        </SecretOnce>
      </Dialog>
    );
  return (
    <Dialog title="Create token" onClose={onClose}>
      <form onSubmit={onCreate} className="grid grid-cols-1 gap-4">
        <div className="grid gap-1.5">
          <label htmlFor="token-name" className="label">
            Token name
          </label>
          <input
            id="token-name"
            className="field"
            required
            autoFocus
            maxLength={60}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={problem === "invalid_name" || undefined}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <label htmlFor="token-scope" className="label">
              Scope
            </label>
            <select id="token-scope" className="field" value={setId} onChange={(e) => setSetId(e.target.value)}>
              <option value="">Whole team</option>
              {sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="token-expiry" className="label">
              Expires
            </label>
            <select id="token-expiry" className="field" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-1">
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} />
            Read only
          </label>
          <p className="hint pl-6">Can view posts and accounts, but not create, change or delete anything.</p>
        </div>
        {!setId && <InboxCheck checked={inbox} onChange={setInbox} readOnly={readOnly} />}
        <p className="hint">Creating a token needs a sign-in from the last 10 minutes.</p>
        <Status problem={problem} done={null} overrides={overrides} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null}>
            {busy ? "Creating..." : "Create token"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
