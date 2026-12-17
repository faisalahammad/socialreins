import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// The public pages are open to crawlers; the app, team, public post, admin and sign-in addresses are not.
// Their pages also carry a noindex meta tag, for a crawler that lands on one from a link anyway.
//
// A robots.txt prefix is a plain string prefix and the longest matching rule wins, so "/t" would also block /tools,
// /terms, /threads and /tiktok, and "/p" would block /pricing, /post-types, /privacy and /pinterest. The two that
// share a first letter with public pages end in a slash; tests/unit/robots.test.ts holds every public page to that.
// "/app" is the same trap: it also closed /app-status, a public page, and Search Console reported it as "Blocked by
// robots.txt". The signed-in app is "/app/" plus the bare "/app" (`$` ends the match, which Google and Bing read).
//
// The AI crawlers are named one by one and allowed on the public pages, because a crawler that only matches the
// `*` group is still one a site owner can be said not to have invited. Two kinds are named: the search crawlers
// whose index answers a person's question (OAI-SearchBot, PerplexityBot), and the ones that fetch a page because
// someone asked about it (ChatGPT-User, Claude-User, Claude-SearchBot). Training-only crawlers (GPTBot,
// Google-Extended, CCBot) are allowed too: the pages are public and already indexable. The private paths are
// disallowed for every group at the foot of this file, so an explicit Allow above them never opens the app.
const aiCrawlers = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  "Google-Extended",
];

export const privatePaths = ["/app/", "/app$", "/t/", "/p/", "/r/", "/admin", "/login", "/invitations"];

// The same rules for any address: a self-hosted install answers /robots.txt with these and its own sitemap (lib/self-host-files.ts).
export const robotsFor = (sitemap: string): MetadataRoute.Robots => ({
  rules: [
    { userAgent: "*", allow: "/", disallow: privatePaths },
    ...aiCrawlers.map((userAgent) => ({ userAgent, allow: "/", disallow: privatePaths })),
  ],
  sitemap,
});

export default function robots(): MetadataRoute.Robots {
  return robotsFor(`${SITE_URL}/sitemap.xml`);
}
