import type { Metadata } from "next";
import Link from "next/link";
import { AppStatusCards, AppStatusTable, StateLegend } from "@/components/app-status-list";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { appStatus, appStatusIndexed, stateCounts, summaryLine } from "@/lib/app-status";
import { breadcrumbSchema, pageMetadata } from "@/lib/seo";

// Offered to search engines only once lib/app-status.ts says so (appStatusIndexed): until then the page is public
// and linked, but stays out of the index and the sitemap, like /status.
export const metadata: Metadata = { ...pageMetadata("/app-status"), ...(appStatusIndexed ? {} : { robots: { index: false } }) };

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

export default function AppStatus() {
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "App status", path: "/app-status" },
        ])}
      />
      <div className="grid w-full max-w-3xl gap-8">
        <div className="grid gap-3">
          <h1 className="font-display text-4xl font-extrabold tracking-tight">App status</h1>
          <p className="text-ink-soft">
            A social network reviews an app before it lets that app read comments and messages for people outside the team that built it. This page says, for each
            network, how far that review has gone for the apps SocialReins Cloud uses, what works today and what we are waiting for.
          </p>
          <p className="text-ink-soft">
            Running your own SocialReins? A self-hosted install creates its own apps on each network and gets its own approvals, so this page is about SocialReins Cloud only. See{" "}
            <Link href="/docs/self-hosted/networks" className={link}>
              which networks do what in your own SocialReins
            </Link>{" "}
            and{" "}
            <Link href="/docs/self-hosted/apps" className={link}>
              how to create the network apps
            </Link>
            .
          </p>
        </div>

        <p data-testid="app-status-summary" className="card px-4 py-3 text-lg font-bold">
          {appStatus.length} networks: {summaryLine(stateCounts())}
        </p>

        <div className="grid gap-3">
          <h2 className="font-display text-2xl font-extrabold tracking-tight">What the labels mean</h2>
          <StateLegend />
        </div>

        <AppStatusTable />
        <AppStatusCards />

        <p className="text-ink-soft">
          This page is updated by hand when a network answers, and each card shows the day its status was last checked. For whether the site and the API answer right now, see{" "}
          <Link href="/status" className={link}>
            Status
          </Link>
          . Something here looks wrong? Write to{" "}
          <a href="mailto:info@socialreins.com" className={link}>
            info@socialreins.com
          </a>
          .
        </p>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
