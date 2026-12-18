import type { Metadata } from "next";
import Link from "next/link";
import { docModes, docPath, docTitle } from "@/components/docs";
import { DocActions } from "@/components/doc-actions";
import { JsonLd } from "@/components/json-ld";
import { isSelfHosted } from "@/lib/edition-server";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { agentPrompt } from "@/lib/doc-prompts";
import { breadcrumbSchema, docGuides, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/docs");

const about = {
  "self-hosted": { name: "Self-hosted", tag: "Works today", note: "Run SocialReins on your own server, free, with every feature." },
  cloud: { name: "Cloud", tag: "By invitation", note: "We run it for you. Join the waitlist for an invite." },
};

export default async function Docs() {
  // A self-hosted install has no Guides section to link to (lib/edition.ts).
  const own = await isSelfHosted();
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd data={breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Docs", path: "/docs" }])} />
      <div className="grid gap-8">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="grid max-w-2xl gap-2">
            <h1 className="font-display text-4xl font-extrabold tracking-tight">Docs</h1>
            <p className="text-ink-soft">Pick how you run SocialReins. Every guide has both versions, and you can switch between them on any page.</p>
          </div>
          <DocActions path="/docs" prompt={agentPrompt("/docs")} />
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {docModes.map((m) => (
            <section key={m} aria-labelledby={`docs-${m}`} className="grid content-start gap-4 rounded-3xl border border-ink/10 bg-paper p-6">
              <p className="justify-self-start rounded-full bg-signal/10 px-2.5 py-0.5 text-xs font-bold text-signal-deep">{about[m].tag}</p>
              <h2 id={`docs-${m}`} className="font-display text-2xl font-extrabold tracking-tight">
                {about[m].name}
              </h2>
              <p className="text-ink-soft">{about[m].note}</p>
              <ul className="grid gap-2">
                {docGuides(m).map((g) => (
                  <li key={g}>
                    <Link href={docPath(m, g)} className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
                      {docTitle(m, g)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <section aria-labelledby="docs-dev" className="grid max-w-2xl gap-2 rounded-3xl border border-ink/10 bg-paper p-6">
          <h2 id="docs-dev" className="font-display text-2xl font-extrabold tracking-tight">
            For developers
          </h2>
          <p className="text-ink-soft">Build on SocialReins with an API token, or let an AI assistant use it through the built-in MCP server.</p>
          <ul className="grid gap-2">
            <li>
              <Link href="/docs/api" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
                REST API
              </Link>
            </li>
            <li>
              <Link href="/docs/mcp" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
                MCP server
              </Link>
            </li>
            <li>
              <Link href="/docs/plugins" className="font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
                Plugins for AI agents
              </Link>
            </li>
          </ul>
        </section>
        {!own && (
          <section aria-labelledby="docs-guides" className="grid max-w-2xl gap-2 rounded-3xl border border-ink/10 bg-paper p-6">
            <h2 id="docs-guides" className="font-display text-2xl font-extrabold tracking-tight">
              Guides
            </h2>
            <p className="text-ink-soft">
              Practical how-tos that sit beside the reference: scheduling to several networks at once, an approval workflow for a
              small team, self-hosting, what each network accepts, and a realistic posting cadence.
            </p>
            <Link href="/guides" className="justify-self-start font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep">
              Read the guides
            </Link>
          </section>
        )}
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
