import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { brainUrl } from "@/lib/brain-url";
import { getWall, wallMeta } from "@/lib/testimonials";
import { PublicReport } from "@/components/public-report";
import { PublicWallView } from "@/components/public-wall";
import { LogoMark } from "@/components/logo";

// The public wall of a team: the quotes it granted and chose to show, at /wall/<team>. `wall` is a
// reserved team address in brain (RESERVED_SLUGS), so no team can take it for its own page, and a
// team page lives under /t/ anyway. Indexable, with its own metadata, and no Review or
// AggregateRating structured data.

type Params = { params: Promise<{ team: string }> };

// The wall for link previews, read on the server. brain limits its public route per IP and every
// server fetch comes from the web server's address, so one minute is what keeps it under the
// limit, as /p/<code> does, and a quote taken back leaves the preview within five. A timeout, rate limit or outage throws past the cache.
async function previewWall(team: string) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  const wall = await getWall(team, brainUrl(), 5000);
  if (wall === "error") throw new Error("brain unavailable");
  return wall;
}

const fallback: Metadata = { title: "No wall at this address", robots: { index: false } };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  try {
    const wall = await previewWall((await params).team);
    return wall ? wallMeta(wall) : fallback;
  } catch {
    // brain is away: the page still answers, and its reader offers Retry.
    return fallback;
  }
}

export default async function WallPage({ params }: Params) {
  const { team } = await params;
  // An address that is no team's, or a wall an admin took down, renders the site's not-found page.
  // proxy.ts has already answered the full page load with a 404; this covers a visit from inside
  // the app, where the response status is not in question.
  const found = await previewWall(team).catch(() => "error" as const);
  if (found === null) notFound();
  return (
    <main className="mx-auto grid min-h-dvh max-w-2xl content-start gap-8 px-4 py-10">
      <Suspense fallback={<p className="text-ink-soft">Loading the wall...</p>}>
        <Team params={params} />
      </Suspense>
      <footer className="grid gap-3 border-t border-ink/10 pt-6 text-sm text-ink-soft">
        {/* A full page load, so the next page gets its own stricter image policy (proxy.ts). */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex items-center gap-2 font-bold text-ink">
          <LogoMark className="size-6" />
          Made with SocialReins
        </a>
        <PublicReport kind="wall" target={team} />
      </footer>
    </main>
  );
}

async function Team({ params }: Params) {
  return <PublicWallView team={(await params).team} />;
}
