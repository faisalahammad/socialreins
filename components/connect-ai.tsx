"use client";

import { useState, type FormEvent } from "react";
import { createToken, type ApiToken } from "@/lib/api-tokens";
import {
  claudeCodeCommand,
  connectPrompt,
  jsonConfig,
  mcpEndpoint,
  tokenClaudeCodeCommand,
  tokenJsonConfig,
  tokenPrompt,
} from "@/lib/mcp-connect";
import type { SocialSet } from "@/lib/sets";
import { apiUrl } from "@/lib/waitlist";
import { closeDialog, Dialog } from "@/components/dialog";
import { Status, useAction } from "@/components/team-ui";

const overrides = {
  invalid_set: "That set no longer exists. Reload the page and pick another.",
  too_many_tokens: "This team already has 20 tokens, the most allowed. Revoke one first.",
};

// A block of text with its own Copy button.
function CopyBlock({ id, label, text, hint }: { id: string; label: string; text: string; hint?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      document.getElementById(id)?.focus();
    }
  }
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="label">
          {label}
        </label>
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <textarea id={id} readOnly rows={Math.min(7, text.split("\n").length + 1)} value={text} className="field min-w-0 font-mono text-xs" onFocus={(e) => e.target.select()} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

// Comments and messages are off for a token until someone ticks this. Whole-team tokens only: the Inbox belongs to the team.
export function InboxCheck({ checked, onChange, readOnly }: { checked: boolean; onChange: (on: boolean) => void; readOnly: boolean }) {
  return (
    <div className="grid gap-1">
      <label className="flex cursor-pointer items-center gap-2 font-medium">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {readOnly ? "Read comments and messages" : "Read and answer comments and messages"}
      </label>
      <p className="hint pl-6">What people write to you, private messages included. LinkedIn stays out.</p>
    </div>
  );
}

// Connect an AI assistant: the OAuth address first, with no key in it. A client that cannot sign
// in gets a token to send in the Authorization header; no token ever goes in the address.
export function ConnectAiDialog({ sets, onCreated, onClose }: { sets: SocialSet[]; onCreated: (t: ApiToken) => void; onClose: () => void }) {
  const url = mcpEndpoint(apiUrl);
  const [name, setName] = useState("AI assistant");
  const [setId, setSetId] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const [inbox, setInbox] = useState(false);
  const [token, setToken] = useState<{ secret: string; readOnly: boolean } | null>(null);
  const { busy, problem, run } = useAction();

  function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = { name: name.trim(), ...(setId && { social_set_id: setId }), ...(readOnly && { read_only: true }), ...(inbox && !setId && { inbox: true }) };
    run("create", () => createToken(body), (r) => {
      onCreated(r.token);
      setToken({ secret: r.secret, readOnly });
    });
  }

  return (
    <Dialog title="Connect an AI assistant" onClose={onClose} sticky wide>
      <div className="grid gap-4">
        <p>
          Claude, ChatGPT, Cursor and other MCP clients sign in through your browser. Add this address as a custom connector: no key goes in the address, and the sign-in page lets you pick the team and choose Full access or Read only.
        </p>
        <CopyBlock id="connect-address" label="MCP address" text={url} />
        <CopyBlock
          id="connect-prompt"
          label="Prompt for your AI assistant"
          text={connectPrompt(url)}
          hint="Paste this into Claude Code, Cursor, Codex or any agent. It adds the connector, then asks you to sign in."
        />
        <CopyBlock
          id="connect-claude-code"
          label="Claude Code"
          text={claudeCodeCommand(url)}
          hint="Then run /mcp in Claude Code and choose Authenticate."
        />
        <CopyBlock
          id="connect-json"
          label="Cursor, VS Code, Windsurf and others (settings file)"
          text={jsonConfig(url)}
          hint="The editor opens the sign-in in your browser when it connects."
        />
        <details className="grid gap-2">
          <summary className="cursor-pointer font-medium">Client cannot sign in? Use a token header</summary>
          <div className="mt-3 grid gap-3">
            {token ? (
              <>
                <p className="font-bold">Copy this token now. It won&apos;t be shown again.</p>
                <p className="hint">
                  Send it in the Authorization header, never in the address. Anyone with it can use SocialReins as this token ({token.readOnly ? "read only" : "full access"}); revoke it from the token list at any time.
                </p>
                <CopyBlock id="connect-token-prompt" label="Prompt for your AI assistant (token)" text={tokenPrompt(url, token.secret)} />
                <CopyBlock id="connect-token-claude-code" label="Claude Code (token)" text={tokenClaudeCodeCommand(url, token.secret)} />
                <CopyBlock
                  id="connect-token-json"
                  label="Cursor, VS Code, Windsurf and others (settings file, token)"
                  text={tokenJsonConfig(url, token.secret)}
                />
              </>
            ) : (
              <form onSubmit={onCreate} className="grid grid-cols-1 gap-4">
                <p className="hint">
                  Some clients cannot open a browser sign-in. This makes a token to send in the <code>Authorization</code> header; the MCP address stays the same and never holds the token.
                </p>
                <div className="grid gap-1.5">
                  <label htmlFor="connect-name" className="label">
                    Name
                  </label>
                  <input id="connect-name" className="field" required autoFocus maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="connect-scope" className="label">
                    What it can see
                  </label>
                  <select id="connect-scope" className="field" value={setId} onChange={(e) => setSetId(e.target.value)}>
                    <option value="">Whole team</option>
                    {sets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} />
                    Read only
                  </label>
                  <p className="hint pl-6">It can look at posts and accounts, but not create, change or delete anything. Leave it off to let the assistant schedule posts.</p>
                </div>
                {!setId && <InboxCheck checked={inbox} onChange={setInbox} readOnly={readOnly} />}
                <p className="hint">Needs a sign-in from the last 10 minutes.</p>
                <Status problem={problem} done={null} overrides={overrides} />
                <button type="submit" className="btn btn-primary btn-sm justify-self-start" disabled={busy !== null}>
                  {busy ? "Creating..." : "Create token"}
                </button>
              </form>
            )}
          </div>
        </details>
        <button type="button" className="btn btn-primary btn-sm justify-self-start" onClick={closeDialog}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
