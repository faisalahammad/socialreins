import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { brainUrl } from "@/lib/brain-url";
import { getPublicBio } from "@/lib/bio";
import { BioView } from "@/components/bio-view";
import { LogoMark } from "@/components/logo";
import { PublicReport } from "@/components/public-report";

// A link in bio page at /l/<handle>: a brand's buttons for a social profile. One server-rendered answer for any
// visitor, cached for a minute. Its buttons need no script: a click goes through brain's redirect, which counts it.
// Not for search engines (the page is a signpost, and its owner may turn it off), and never framed (proxy.ts).
// `l` is one letter, so no team address or handle can be the same segment.

type Params = { params: Promise<{ handle: string }> };

// brain limits its public route per IP and every server fetch comes from the web server's address, so a
// minute is what keeps it under the limit and what an edit takes to show. An outage throws past the cache, and an
// entry the cache still holds then is shown for at most 5 minutes.
async function readPage(handle: string) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  const page = await getPublicBio(handle, brainUrl(), 5000);
  if (page === "error") throw new Error("brain unavailable");
  return page;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const robots = { index: false, follow: false };
  try {
    const page = await readPage((await params).handle.toLowerCase());
    return page ? { title: `${page.title} | links`, description: page.bio || `Links from ${page.title}.`, robots } : { title: "No page at this address", robots };
  } catch {
    return { title: "Links", robots };
  }
}

export default async function BioPage({ params }: Params) {
  // Lower case, so /l/ACME and /l/acme are one cache entry and one question to brain.
  const handle = (await params).handle.toLowerCase();
  // proxy.ts has already answered a missing page with a 404; this covers a visit from inside the app.
  const page = await readPage(handle).catch(() => "error" as const);
  if (page === null) notFound();
  return (
    <main className="mx-auto grid min-h-dvh max-w-2xl content-between gap-10 px-4 py-10">
      {page === "error" ? (
        <p role="alert" className="text-ink-soft">
          This page couldn&apos;t be loaded. Try again in a moment.
        </p>
      ) : (
        <BioView page={page} api={brainUrl()} />
      )}
      <footer className="grid justify-items-center gap-3 text-sm text-ink-soft">
        {/* A full page load, so the home page gets its own image policy (proxy.ts). */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex items-center gap-2 font-bold text-ink">
          <LogoMark className="size-6" />
          Made with SocialReins
        </a>
        {page !== "error" && <PublicReport kind="bio" target={page.handle} />}
      </footer>
    </main>
  );
}
