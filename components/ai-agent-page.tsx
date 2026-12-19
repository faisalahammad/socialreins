import Link from "next/link";
import { notFound } from "next/navigation";
import { AiAgentIcon } from "@/components/ai-agent-icons";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { AI_AGENTS_PATH, SOCIALREINS_MCP, aiAgent, aiAgents, type AiAgent } from "@/lib/ai-agents";
import { breadcrumbSchema } from "@/lib/seo";

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";
const codeClass = "overflow-x-auto rounded-lg border border-ink/10 bg-ink px-4 py-3 font-mono text-sm leading-relaxed text-paper";

function relatedAgents(current: AiAgent) {
  const sameKind = aiAgents.filter((a) => a.slug !== current.slug && a.kind === current.kind);
  const rest = aiAgents.filter((a) => a.slug !== current.slug && a.kind !== current.kind);
  return [...sameKind, ...rest].slice(0, 4);
}

export function AiAgentPage({ slug }: { slug: string }) {
  const agent = aiAgent(slug);
  if (!agent) notFound();
  const related = relatedAgents(agent);
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "AI agents", path: AI_AGENTS_PATH },
          { name: agent.name, path: `${AI_AGENTS_PATH}/${agent.slug}` },
        ])}
      />
      <div className="grid w-full gap-10">
        <div className="grid max-w-3xl gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <AiAgentIcon slug={agent.slug} className="size-12" />
            <span className="rounded-full border border-ink/15 px-3 py-1 text-xs font-bold tracking-wide text-ink-soft uppercase">{agent.kind}</span>
            <span className="rounded-full bg-ink/5 px-3 py-1 text-xs font-semibold text-ink-soft">{agent.method}</span>
          </div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight">{agent.headline}</h1>
          <p className="text-lg leading-relaxed text-ink-soft">{agent.intro}</p>
          <p className="rounded-xl border border-ink/10 bg-paper px-4 py-3 text-sm leading-relaxed">{agent.status}</p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="grid min-w-0 gap-8">
            <section className="grid gap-4">
              <h2 className="font-display text-2xl font-extrabold tracking-tight">Connect {agent.name} to SocialReins</h2>
              <ol className="grid gap-4">
                {agent.steps.map((step, index) => (
                  <li key={step.title} className="grid gap-2 border-l-2 border-signal pl-4">
                    <h3 className="font-bold">
                      {index + 1}. {step.title}
                    </h3>
                    <p className="leading-relaxed text-ink-soft">{step.body}</p>
                    {step.code && <pre className={codeClass}>{step.code}</pre>}
                  </li>
                ))}
              </ol>
            </section>

            <section className="grid gap-3">
              <h2 className="font-display text-2xl font-extrabold tracking-tight">Try it with {agent.name}</h2>
              <p className="text-ink-soft">Paste a request like this once the connection is ready. Keep publishing behind your approval.</p>
              <pre className={codeClass}>{agent.prompt}</pre>
            </section>

            <section className="grid gap-3">
              <h2 className="font-display text-2xl font-extrabold tracking-tight">What {agent.name} can do with SocialReins</h2>
              <ul className="legal grid gap-2 leading-relaxed">
                <li>List your SocialReins sets and connected accounts, then read their settings.</li>
                <li>Draft a post, validate it before anything is created, and schedule it at a chosen time.</li>
                <li>Create threads, attach media, update or delete a post, and use approvals and repeating posts.</li>
                <li>Check the queue, lists, media library, snippets, feeds, labels and analytics.</li>
                <li>
                  Publish to the nine networks SocialReins supports: Facebook, Instagram, Threads, LinkedIn, Bluesky, X, TikTok, YouTube and Pinterest. See what each network allows on{" "}
                  <Link href="/post-types" className={link}>
                    Post types
                  </Link>
                  .
                </li>
              </ul>
            </section>

            <section className="grid gap-3">
              <h2 className="font-display text-2xl font-extrabold tracking-tight">About {agent.name}</h2>
              <p className="leading-relaxed text-ink-soft">{agent.about}</p>
              <p className="text-sm leading-relaxed text-ink-soft">
                {agent.name} is a trademark of its owner. SocialReins is not affiliated with or endorsed by that company. Setup steps can change, so check the agent&apos;s own settings when a label differs.
              </p>
            </section>
          </div>

          <aside className="grid h-fit gap-4 rounded-xl border-2 border-ink bg-paper p-4 shadow-[4px_4px_0_var(--color-signal)]">
            <div className="grid gap-1">
              <h2 className="font-bold">The server address</h2>
              <p className="text-sm text-ink-soft">One remote MCP server reaches every SocialReins tool.</p>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-ink/5 px-3 py-2 font-mono text-xs">{SOCIALREINS_MCP}</pre>
            <p className="text-sm text-ink-soft">Self-hosted: use your own <strong>BRAIN_URL</strong> followed by <strong>/mcp</strong>. The assistant signs in through your browser and picks the team and access level. A token, only for clients that cannot sign in, goes in the <strong>Authorization: Bearer</strong> header.</p>
            <div className="grid gap-1 text-sm">
              <Link href="/docs/mcp" className={link}>
                MCP server docs
              </Link>
              <Link href="/docs/plugins" className={link}>
                Plugins and extensions
              </Link>
              <Link href={AI_AGENTS_PATH} className={link}>
                All AI agents
              </Link>
            </div>
          </aside>
        </div>

        <section className="grid gap-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-display text-2xl font-extrabold tracking-tight">Other AI agents</h2>
            <Link href={AI_AGENTS_PATH} className={link}>
              See all agents
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((a) => (
              <Link key={a.slug} href={`${AI_AGENTS_PATH}/${a.slug}`} className="flex items-center gap-3 rounded-xl border border-ink/10 bg-paper p-3 hover:bg-ink/5">
                <AiAgentIcon slug={a.slug} className="size-8" />
                <span>
                  <span className="block font-bold">{a.name}</span>
                  <span className="block text-xs text-ink-soft">{a.kind}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}

export function AiAgentsIndex() {
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "AI agents", path: AI_AGENTS_PATH },
        ])}
      />
      <div className="grid w-full gap-10">
        <div className="grid max-w-3xl gap-3">
          <h1 className="font-display text-4xl font-extrabold tracking-tight">AI agents for social media</h1>
          <p className="text-lg leading-relaxed text-ink-soft">
            Connect the AI agent you already use to SocialReins over MCP. It can read your sets, draft and validate posts, schedule them, manage the queue and report analytics, while you keep the final approval.
          </p>
          <p className="text-sm leading-relaxed text-ink-soft">
            One MCP server at <code className="rounded bg-ink/5 px-1.5 py-0.5 font-mono text-xs">{SOCIALREINS_MCP}</code> works for every agent below. Claude and Claude Code have a live directory listing; ChatGPT, Codex and Grok Build have plugins in review or in this repository; the rest connect as MCP clients today.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {aiAgents.map((a) => (
            <Link key={a.slug} href={`${AI_AGENTS_PATH}/${a.slug}`} className="grid content-start gap-2 rounded-xl border border-ink/10 bg-paper p-4 hover:bg-ink/5">
              <div className="flex items-center gap-2.5">
                <AiAgentIcon slug={a.slug} className="size-9" />
                <span className="font-display font-extrabold">{a.name}</span>
              </div>
              <span className="text-xs font-bold tracking-wide text-ink-soft uppercase">{a.kind}</span>
              <span className="text-sm leading-snug text-ink-soft">{a.short}</span>
            </Link>
          ))}
        </div>

        <div className="legal grid max-w-3xl gap-4 leading-relaxed">
          <h2>How agents connect</h2>
          <ul>
            <li>
              <strong>MCP connector:</strong> add <code className="rounded bg-ink/5 px-1.5 py-0.5 font-mono text-xs">{SOCIALREINS_MCP}</code> in the agent&apos;s connector or MCP settings and sign in with OAuth. This is the path every agent above can use. See the{" "}
              <Link href={`${AI_AGENTS_PATH}/mcp-server`} className={link}>
                MCP Server
              </Link>{" "}
              guide.
            </li>
            <li>
              <strong>Plugin or extension:</strong> Claude Code and Claude Cowork have the official plugin in the Claude directory, Gemini CLI has the SocialReins extension, and Codex and Grok Build use the plugin files in the repository. See{" "}
              <Link href={`${AI_AGENTS_PATH}/ai-agents-cli`} className={link}>
                AI Agents CLI
              </Link>{" "}
              and the{" "}
              <Link href="/docs/plugins" className={link}>
                Plugins docs
              </Link>
              .
            </li>
            <li>
              <strong>Human approval:</strong> every write happens only after the assistant calls a SocialReins tool. Ask the agent to validate first and keep publishing behind your confirmation.
            </li>
          </ul>
          <h2>Keep your accounts in one place</h2>
          <p>
            Connect your social accounts to SocialReins once. Every agent you authorize reaches the same sets, posts, queue and analytics, and you can revoke each agent&apos;s API token under Developers, API tokens. SocialReins never gives an agent your social network passwords.
          </p>
        </div>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
