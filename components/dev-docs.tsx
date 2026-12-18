import { cacheLife } from "next/cache";
import Link from "next/link";
import { connection } from "next/server";
import { CopyPrompt } from "@/components/copy-prompt";
import { DocActions } from "@/components/doc-actions";
import { C, Code, link } from "@/components/docs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { brainUrl } from "@/lib/brain-url";
import { agentPrompt } from "@/lib/doc-prompts";
import { breadcrumbSchema } from "@/lib/seo";

// The two developer pages: the REST API and the MCP server. Both are written for SocialReins Cloud at
// brain.socialreins.com; a self-hosted install uses its own BRAIN_URL in the same places. The facts mirror brain's README
// and the endpoint reference is read from brain's own /openapi.json.

const API = "https://brain.socialreins.com";

const pages = [
  { href: "/docs/api", label: "REST API" },
  { href: "/docs/mcp", label: "MCP server" },
];

function Shell({ path, name, title, intro, children }: { path: string; name: string; title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Docs", path: "/docs" },
          { name, path },
        ])}
      />
      <div className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
        <aside className="grid content-start gap-5">
          <nav aria-label="For developers">
            <p className="mb-2 px-3 text-sm font-bold tracking-wide text-ink-soft uppercase">For developers</p>
            <ul className="grid gap-1">
              {pages.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} aria-current={p.href === path ? "page" : undefined} className={`block rounded-lg px-3 py-1.5 ${p.href === path ? "bg-ink/5 font-bold" : "text-ink-soft hover:text-ink"}`}>
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <article className="grid min-w-0 max-w-3xl content-start gap-6">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold tracking-wide text-ink-soft uppercase">
                <Link href="/docs" className="hover:text-signal-deep">
                  Docs
                </Link>{" "}
                / For developers
              </p>
              <DocActions path={path} prompt={agentPrompt(path)} />
            </div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight">{title}</h1>
            <p className="text-ink-soft">{intro}</p>
          </div>
          <div className="legal grid min-w-0 gap-4 leading-relaxed">{children}</div>
        </article>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}

type Operation = { summary?: string; tags?: string[]; security?: Record<string, unknown>[] };
type Spec = { paths: Record<string, Record<string, Operation>> };
const METHODS = ["get", "post", "put", "patch", "delete"];
// Operator-only and sign-up routes are not part of what an API token can do.
const HIDDEN_TAGS = new Set(["admin", "waitlist", "auth", "contact", "review"]);

// brain's own OpenAPI document, grouped by tag. Cached an hour per brain address; a failure throws, so it is never cached
// and the next visit tries again. The address is read at request time (connection), because a build has no BRAIN_URL and
// would otherwise bake in the failure.
async function load(base: string) {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 86400 });
  const res = await fetch(`${base}/openapi.json`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`openapi ${res.status}`);
  const spec = (await res.json()) as Spec;
  const groups = new Map<string, { method: string; path: string; summary: string; token: boolean }[]>();
  for (const [path, ops] of Object.entries(spec.paths ?? {})) {
    for (const method of METHODS) {
      const op = ops[method];
      if (!op) continue;
      const tag = op.tags?.[0] ?? "other";
      if (HIDDEN_TAGS.has(tag)) continue;
      // The first sentence of the summary, without its markdown.
      const summary = (op.summary ?? "").replace(/`/g, "").replace(/\s+/g, " ").split(/(?<=[.:;])\s/)[0] ?? "";
      const token = (op.security ?? []).some((sec) => "api_token" in sec);
      groups.set(tag, [...(groups.get(tag) ?? []), { method: method.toUpperCase(), path: `/v1${path}`, summary, token }]);
    }
  }
  return [...groups.entries()].sort(([x], [y]) => x.localeCompare(y));
}

async function reference() {
  await connection();
  try {
    return await load(brainUrl());
  } catch {
    return null;
  }
}

export async function ApiDocs() {
  const groups = await reference();
  return (
    <Shell
      path="/docs/api"
      name="REST API"
      title="The SocialReins REST API"
      intro="Everything the app does goes through one JSON API. Use it from a script, a no-code tool or your own product with an API token."
    >
      <h2>Base URL and format</h2>
      <p>
        On SocialReins Cloud the API is at <C>{API}/v1</C>. On your own install it is your <C>BRAIN_URL</C> followed by <C>/v1</C>. Requests and answers are JSON. The machine-readable description of every route is{" "}
        <a href={`${API}/openapi.json`} className={link}>
          openapi.json
        </a>
        , which you can load into Postman, Insomnia or a code generator.
      </p>
      <h2>Authentication</h2>
      <p>
        Send an API token as a bearer token. In the app, open Developers, then the API tokens tab, and create one. You must be an owner or admin and have signed in within the last 10 minutes, and a team can hold 20 live tokens. The token is shown once, so copy it then. A token for the whole team starts with{" "}
        <C>sr_team_live_</C>, and one for a single set with <C>sr_set_live_</C>.
      </p>
      <Code>{`curl -H "Authorization: Bearer $SOCIALREINS_TOKEN" \\\n  ${API}/v1/social-sets`}</Code>
      <ul>
        <li>
          <strong>Set tokens</strong> only see the accounts, posts and lists of their set. The media library, snippets and uploads belong to the team, so a set token gets <C>403 team_token_required</C> there.
        </li>
        <li>
          <strong>Read only tokens</strong> can read and can check a post with <C>validate_only</C>. Every other write is <C>403 read_only_token</C> before anything runs.
        </li>
        <li>A token stops working when the member who made it leaves the team or becomes a plain member. You can revoke it any time on the same tab.</li>
      </ul>
      <h2>Ids and numbers</h2>
      <p>
        Posts, lists, automations, broadcasts, newsletters, inboxes, inbox items and contacts have a UUID <C>id</C> and a short <C>number</C>, the one the app shows in its addresses. A route that takes one of them in its path accepts either. Request bodies and filters take the UUID.
      </p>
      <h2>Create a post</h2>
      <p>First read your sets and note a set id and its accounts. Then create the post:</p>
      <Code>{`curl -X POST ${API}/v1/posts \\
  -H "Authorization: Bearer $SOCIALREINS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: launch-2026-12-09-bluesky" \\
  -d '{
    "social_set_id": "SET_ID",
    "platform": "bluesky",
    "account_ids": ["ACCOUNT_ID"],
    "body": "Hello from the API",
    "scheduled_at": "2026-12-09T09:00:00Z"
  }'`}</Code>
      <p>
        Without <C>scheduled_at</C> the post is a draft. Use <C>&quot;queue&quot;: true</C> to take the next free slot of the queue, and know that a past <C>scheduled_at</C> means now. To send one post to several networks in one call, use <C>POST /v1/post-groups</C> with <C>platforms</C> and optional per network <C>overrides</C>.
      </p>
      <h2>Check before you post</h2>
      <p>
        Add <C>?validate_only=true</C> to <C>POST /v1/posts</C> or <C>POST /v1/post-groups</C>. Nothing is created. The answer lists, for each network, every rule the post breaks, such as <C>too_long</C> or <C>too_many_images</C>, with the limit and the actual size:
      </p>
      <Code>{`{"ok": false,
 "platforms": [
  {"platform": "bluesky", "ok": false, "problems": [
    {"code": "too_long", "field": "body", "limit": 300, "actual": 412}]},
  {"platform": "facebook", "ok": true, "problems": []}],
 "problems": []}`}</Code>
      <h2>Retry safely</h2>
      <p>
        Writes take an optional <C>Idempotency-Key</C> header, 1 to 255 printable characters. Repeating the same key with the same method, path and body returns the first answer again with <C>Idempotent-Replayed: true</C>. The same key with a different request is <C>422 idempotency_key_reused</C>, and a retry while the first call is still running is <C>409 idempotency_in_progress</C>. Answers are kept for 30 days, except server errors and <C>429</C>, which run again.
      </p>
      <h2>Errors and limits</h2>
      <p>
        An error is a status code and a JSON body with a stable code: <C>{`{"error": "read_only_token"}`}</C>. Branch on the code, not on the words. Some errors add fields, for example <C>field</C>, <C>limit</C> and <C>actual</C> on a post check. <C>401</C> is a missing or revoked token, <C>403</C> is a token that may not do this, <C>404</C> is a thing that does not exist or belongs to another team, <C>422</C> is a request that is wrong, and <C>429</C> means slow down: wait and try again, and honor <C>Retry-After</C> when it is sent. Uploads to the media library are limited to 60 a minute for each team.
      </p>
      <ul>
        <li>A team can hold at most 2,000 posts.</li>
        <li>Posts to X use credits on Cloud. Without credits a post to X fails with a message that says so.</li>
      </ul>
      <h2>Endpoint reference</h2>
      {groups ? (
        <>
          <p>
            Every route a token can call, from the live <C>openapi.json</C>. A route marked <em>sign-in only</em> works from the app but not with a token. The README of brain has the long form of every route, including fields and edge cases.
          </p>
          <div className="grid gap-2">
            {groups.map(([tag, ops]) => (
              <details key={tag} className="rounded-xl border border-ink/10 bg-paper px-4 py-2">
                <summary className="cursor-pointer font-bold">
                  {tag} <span className="font-normal text-ink-soft">({ops.length})</span>
                </summary>
                <ul className="mt-2 grid gap-2">
                  {ops.map((o) => (
                    <li key={`${o.method} ${o.path}`} className="grid gap-0.5">
                      <span className="font-mono text-sm [overflow-wrap:anywhere]">
                        <strong>{o.method}</strong> {o.path}
                        {!o.token && <em className="ml-2 font-sans text-ink-soft">sign-in only</em>}
                      </span>
                      <span className="text-ink-soft">{o.summary}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </>
      ) : (
        <p>
          The list could not be loaded right now. Open{" "}
          <a href={`${API}/openapi.json`} className={link}>
            openapi.json
          </a>{" "}
          for every route, or read{" "}
          <a href="https://github.com/socialreins/brain#endpoints" target="_blank" rel="noopener noreferrer" className={link}>
            the endpoint table in the brain README
          </a>
          .
        </p>
      )}
      <p>
        To use the same powers from an AI assistant, see the <Link href="/docs/mcp" className={link}>MCP server</Link>.
      </p>
    </Shell>
  );
}

const TOOLS: [string, string[]][] = [
  ["Accounts and sets", ["list-social-accounts", "list-social-sets"]],
  ["Posts", ["list-posts", "get-post", "create-post", "create-post-group", "update-post", "delete-post", "takedown-post-group"]],
  ["Approvals", ["approve-post", "reject-post"]],
  ["Repeating posts", ["set-post-repeat", "clear-post-repeat"]],
  ["Queue", ["get-queue", "set-queue"]],
  ["Lists", ["list-lists", "get-list", "create-list", "add-post-to-list", "remove-post-from-list"]],
  ["Media library and snippets", ["list-media", "add-media", "list-snippets", "save-snippet", "delete-snippet"]],
  ["Feeds and labels", ["list-feeds", "add-feed", "remove-feed", "list-labels"]],
  ["Analytics", ["get-analytics"]],
];

export function McpDocs() {
  return (
    <Shell
      path="/docs/mcp"
      name="MCP server"
      title="Use SocialReins from an AI assistant"
      intro="SocialReins has a built-in MCP server. Claude, ChatGPT, Cursor and other assistants can read your accounts and posts and schedule, change and check posts for you."
    >
      <CopyPrompt
        title="Let your AI agent connect itself"
        prompt={agentPrompt("/docs/mcp")}
        hint="Paste this into Claude Code, Cursor or any agent. It reads this page and sets itself up."
      />
      <h2>The easiest way: one address</h2>
      <p>
        In the app, open Developers, then API tokens, and press <strong>Connect an AI assistant</strong>. One click makes a connection address with the key inside it, plus the line to paste into Claude Code, the settings entry for Cursor, VS Code and Windsurf, and a prompt for your agent. The address looks like this:
      </p>
      <Code>{`${API}/mcp/YOUR_TOKEN`}</Code>
      <p>
        Choose <strong>Read only</strong> and a set to limit what it can do. The address is a secret: anyone who has it can use SocialReins as that token, so keep it out of shared files, and revoke it on the same page when you are done. brain keeps the key out of its logs.
      </p>
      <h2>The server address</h2>
      <p>
        On SocialReins Cloud: <C>{API}/mcp</C>. On your own install: your <C>BRAIN_URL</C> followed by <C>/mcp</C>. It speaks streamable HTTP and needs no extra process.
      </p>
      <h2>Claude Code plugin</h2>
      <p>
        The official plugin bundles the MCP connection and a short skill. It asks for the SocialReins MCP address when you enable it: leave the default for SocialReins Cloud, or enter your own server&apos;s address (your <C>BRAIN_URL</C> followed by <C>/mcp</C>) for a self-hosted install. A connection address with the key inside it also works. Add this repo as a marketplace and install the plugin:
      </p>
      <Code>{`claude plugin marketplace add socialreins/socialreins\nclaude plugin install socialreins@socialreins`}</Code>
      <h2>Connect with a sign-in (recommended)</h2>
      <p>
        Assistants that support MCP sign-in need only the address. Add it as a connector or custom MCP server, and the assistant opens SocialReins in your browser. Pick the team, choose Full access or Read only, and allow. You must be an owner or admin. The assistant receives an API token named after it, which you can see and revoke on the API tokens tab of Team.
      </p>
      <ul>
        <li>
          <strong>Claude</strong> (claude.ai or the desktop app): Settings, Connectors, add a custom connector, and paste <C>{API}/mcp</C>.
        </li>
        <li>
          <strong>ChatGPT</strong>: Settings, Connectors, create one with the same address.
        </li>
        <li>
          <strong>Cursor and VS Code</strong>: add an MCP server of type <C>http</C> with the address; the editor starts the sign-in.
        </li>
      </ul>
      <h2>Connect with a token</h2>
      <p>
        For a tool with no sign-in, or a script, create an API token (see the <Link href="/docs/api" className={link}>REST API</Link>) and send it as a bearer token. In Claude Code:
      </p>
      <Code>{`claude mcp add --transport http socialreins ${API}/mcp \\\n  --header "Authorization: Bearer YOUR_TOKEN"`}</Code>
      <p>In a client that reads a JSON settings file:</p>
      <Code>{`{\n  "mcpServers": {\n    "socialreins": {\n      "type": "http",\n      "url": "${API}/mcp",\n      "headers": { "Authorization": "Bearer YOUR_TOKEN" }\n    }\n  }\n}`}</Code>
      <h2>What you can ask</h2>
      <ul>
        <li>&quot;List my connected accounts and sets.&quot;</li>
        <li>&quot;Schedule this to my English set for tomorrow at 9, and check it against each network first.&quot;</li>
        <li>&quot;Put this in the next free slot of the queue on LinkedIn and Bluesky.&quot;</li>
        <li>&quot;Show last month&apos;s analytics for the Spanish set.&quot;</li>
        <li>&quot;Approve the posts waiting for review in the client set.&quot;</li>
      </ul>
      <h2>Tools</h2>
      <p>Each tool calls the same code as its REST route, so the rules, limits and errors are identical.</p>
      <div className="grid gap-3">
        {TOOLS.map(([group, names]) => (
          <div key={group} className="grid gap-1">
            <h3 className="text-base font-bold">{group}</h3>
            <p className="flex flex-wrap gap-1.5">
              {names.map((n) => (
                <C key={n}>{n}</C>
              ))}
            </p>
          </div>
        ))}
      </div>
      <h2>Safety</h2>
      <ul>
        <li>
          Choose <strong>Read only</strong> when the assistant should only look. It can call the list and get tools, and <C>create-post</C> or <C>create-post-group</C> with <C>validate_only</C>, which checks a post and creates nothing. Every other write is refused.
        </li>
        <li>A token for one set cannot reach other sets, and cannot use the media library, snippets or uploads, which belong to the team.</li>
        <li>An assistant that makes a mistake can be stopped by revoking its token. A published post can be taken down with <C>takedown-post-group</C> where the network allows it.</li>
        <li>
          Requests are limited to 64 KiB. The plan&apos;s limits apply as in the app, for example how many accounts a team can connect.
        </li>
      </ul>
      <h2>If it does not connect</h2>
      <ul>
        <li>
          A <C>401</C> from <C>/mcp</C> tells the client where to sign in. If your client does not offer a sign-in, use a token.
        </li>
        <li>Only owners and admins can allow an assistant. A plain member sees the page but cannot allow.</li>
        <li>
          Creating a token asks for a sign-in from the last 10 minutes. If the assistant says it is refused, sign in again and retry.
        </li>
      </ul>
    </Shell>
  );
}
