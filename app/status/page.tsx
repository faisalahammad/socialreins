import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { HostedLink } from "@/components/hosted-link";
import { brainUrl } from "@/lib/brain-url";
import { isSelfHosted } from "@/lib/edition-server";

// A live page, not a search result: it says how the service is right now, so it stays out of the index and the sitemap.
export const metadata: Metadata = {
  title: "SocialReins status",
  description: "Whether the SocialReins website and API answer right now.",
  robots: { index: false },
  alternates: { canonical: "/status" },
};

type Check = { ok: boolean; version: string | null };

// Asks brain's own health route from the server, so the answer does not depend on this visitor's network or on CORS.
async function checkApi(): Promise<Check> {
  try {
    const base = brainUrl();
    const get = (path: string) => fetch(`${base}${path}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    const health = await get("/health");
    if (!health.ok) return { ok: false, version: null };
    const version = await get("/version")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (typeof j?.commit === "string" ? j.commit.slice(0, 7) : null))
      .catch(() => null);
    return { ok: true, version };
  } catch {
    return { ok: false, version: null };
  }
}

async function Checks() {
  await connection();
  const api = await checkApi();
  const web = (process.env.RAILWAY_GIT_COMMIT_SHA ?? "").slice(0, 7) || null;
  const at = new Date().toISOString().slice(0, 16).replace("T", " ");
  const rows = [
    { id: "web", name: "Website and app", ok: true, version: web },
    { id: "api", name: "API", ok: api.ok, version: api.version },
  ];
  const allOk = rows.every((r) => r.ok);
  return (
    <>
      <p role="status" data-testid="status-summary" className={`card px-4 py-3 text-lg font-bold ${allOk ? "" : "text-danger"}`}>
        {allOk ? "Everything we check is answering." : "The API is not answering right now."}
      </p>
      <ul className="card divide-y divide-ink/10">
        {rows.map((r) => (
          <li key={r.id} data-testid={`status-${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="font-medium">{r.name}</span>
            <span className="flex items-center gap-3 text-sm">
              {r.version && <span className="text-ink-soft">version {r.version}</span>}
              <span className={`font-bold ${r.ok ? "" : "text-danger"}`}>{r.ok ? "Answering" : "Not answering"}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-soft">Checked {at} UTC, when this page loaded. Reload to check again.</p>
    </>
  );
}

export default async function Status() {
  const own = await isSelfHosted();
  return (
    <main className={sitePage}>
      <SiteHeader />
      <div className="grid w-full max-w-2xl gap-6">
        <div className="grid gap-2">
          <h1 className="font-display text-4xl font-extrabold tracking-tight">Status</h1>
          <p className="text-ink-soft">Whether SocialReins answers right now. This checks that the site and the API respond; it does not test posting to each network.</p>
        </div>
        <Suspense fallback={<p role="status" className="text-ink-soft">Checking...</p>}>
          <Checks />
        </Suspense>
        <p className="text-ink-soft">
          Which networks have approved SocialReins?{" "}
          <HostedLink own={own} href="/app-status" className="font-semibold text-ink underline">
            See the app status
          </HostedLink>
          .
        </p>
        <p className="text-ink-soft">
          Something wrong that this page does not show?{" "}
          {own ? (
            <>
              Use the <Link href="/contact" className="font-semibold text-ink underline">contact form</Link>.
            </>
          ) : (
            <>
              Write to{" "}
              <a href="mailto:info@socialreins.com" className="font-semibold text-ink underline">
                info@socialreins.com
              </a>{" "}
              or use the <Link href="/contact" className="font-semibold text-ink underline">contact form</Link>. Harun R Rayhan is responsible for outages, and we reply within one business day.
            </>
          )}
        </p>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
