import type { Metadata, MetadataRoute } from "next";
import { appStatusIndexed, appStatusPage } from "@/lib/app-status";
import { AI_AGENTS_PATH, aiAgents } from "@/lib/ai-agents";
import { lastChange } from "@/lib/changelog";
import { rivals } from "@/lib/compare";
import { features } from "@/lib/features";
import { org } from "@/lib/github";
import { guides as articles } from "@/lib/guides";
import { networks } from "@/lib/networks";
import { plans } from "@/lib/pricing";
import { networkCounters, tools } from "@/lib/tools";

// The one table of public pages: their titles, descriptions, keywords, canonical path and sitemap
// settings. Pages read it with pageMetadata(), app/sitemap.ts and app/llms.txt/route.ts read the same
// entries, and tests/unit/seo.test.ts holds it to the rules (unique titles, honest description length,
// no em dashes). Add a public page here, not in the page file, so nothing can drift.

export const SITE_URL = "https://socialreins.com";
export const SITE_NAME = "SocialReins";
export const SITE_DESCRIPTION =
  "Open-source social media manager for Facebook, Instagram, Threads, LinkedIn, Bluesky, X, TikTok, YouTube and Pinterest. Self-host it free; Cloud by invitation.";

// The share image files are app/opengraph-image.png and app/twitter-image.png; their .alt.txt files hold
// the same words. A page-level openGraph replaces the file-based image, so name it again here.
const SHARE_ALT = "SocialReins: every social account, one set of reins. Open-source social media manager.";
const OG_IMAGE = { url: "/opengraph-image.png", type: "image/png", width: 1200, height: 630, alt: SHARE_ALT };
const TWITTER_IMAGE = { url: "/twitter-image.png", type: "image/png", width: 1200, height: 630, alt: SHARE_ALT };

export type ChangeFrequency = "weekly" | "monthly" | "yearly";

export type SeoPage = {
  path: string;
  title: string;
  description: string;
  keywords: string[];
  priority: number;
  changeFrequency: ChangeFrequency;
  // Only where the content itself carries a date that moved. A build date is not a page change.
  lastModified?: string;
};

// The page's own last update, the date its policy text shows.
const LEGAL_UPDATED = "2026-11-26";

// lib/compare.ts keeps each rival's cells checked against its own site on a printed date; the page shows
// that date, so it is the honest last change for the page.
function isoDate(printed: string): string {
  return new Date(`${printed} UTC`).toISOString().slice(0, 10);
}

export type Mode = "self-hosted" | "cloud";
export type Guide = "start" | "use" | "comments" | "inbox" | "networks" | "ai" | "apps" | "operate";

// Guides that only make sense on your own server: Cloud has no page for them (its entries in the tables below are never used).
const selfHostedOnly: Guide[] = ["operate"];
/** The guides a version has, in the order its sidebar lists them. */
export const docGuides = (mode: Mode): Guide[] =>
  (["start", "use", "comments", "inbox", "networks", "ai", "apps", "operate"] as Guide[]).filter((g) => mode === "self-hosted" || !selfHostedOnly.includes(g));

export const docPath = (mode: Mode, guide: Guide) => `/docs/${mode}${guide === "start" ? "" : `/${guide}`}`;

// The guide's heading on its page and its title in search results.
export const docTitles: Record<Guide, Record<Mode, string>> = {
  start: { "self-hosted": "Install SocialReins on your own server", cloud: "Get started with SocialReins Cloud" },
  use: { "self-hosted": "Connect accounts and publish, self-hosted", cloud: "Connect accounts and publish on SocialReins Cloud" },
  comments: { "self-hosted": "Comments: answer comments and mentions, self-hosted", cloud: "Comments on SocialReins Cloud: comments and mentions" },
  inbox: { "self-hosted": "Inbox: DMs and conversations, self-hosted", cloud: "Inbox on SocialReins Cloud: DMs and conversations" },
  networks: { "self-hosted": "Which networks do what in your own SocialReins", cloud: "Which networks do what on SocialReins Cloud" },
  ai: { "self-hosted": "Connect an AI assistant to your own SocialReins", cloud: "Connect an AI assistant to SocialReins Cloud" },
  apps: { "self-hosted": "Create the network apps for your own SocialReins", cloud: "Network apps on SocialReins Cloud" },
  operate: { "self-hosted": "Back up, update and run your own SocialReins", cloud: "Operate" },
};

const docDescriptions: Record<Guide, Record<Mode, string>> = {
  start: {
    "self-hosted": "Install SocialReins on your own server with Docker Compose: .env, the first sign-in, a domain, the network apps you must create to connect accounts.",
    cloud: "SocialReins Cloud is open by invitation. Join the waitlist for an invite, or self-host SocialReins for free today with the same features.",
  },
  use: {
    "self-hosted": "How to use your own SocialReins install: connect accounts, schedule posts, set up the queue, feeds, approvals, the inbox, automations and more.",
    cloud: "How SocialReins Cloud works once you have an account: connect accounts, schedule posts, set up the queue, feeds, approvals, the inbox and more.",
  },
  comments: {
    "self-hosted": "How Comments works in your own SocialReins install: what reaches it from each network, filters and saved views, testimonials, tasks, moderation and AI drafts.",
    cloud: "How Comments works on SocialReins Cloud: what reaches it from each network, filters and saved views, testimonials, tasks, moderation and AI reply drafts.",
  },
  inbox: {
    "self-hosted": "How the Inbox works in your own SocialReins install: DMs as conversations, custom inboxes, Meta reply windows, the X inbox budget and when to reconnect.",
    cloud: "How the Inbox works on SocialReins Cloud: DMs as conversations, custom inboxes, Meta reply windows, the X inbox budget and when to reconnect an account.",
  },
  networks: {
    "self-hosted": "What each network lets your own SocialReins do: publishing, DMs in the Inbox, comments and mentions, and automations, plus why some are missing.",
    cloud: "What each network lets SocialReins Cloud do: publishing, DMs in the Inbox, comments and mentions, and automations, and why some of them are missing.",
  },
  ai: {
    "self-hosted": "Connect Claude or another AI assistant to your own SocialReins install through its MCP server, using an API token you create in the app.",
    cloud: "Connect Claude or another AI assistant to SocialReins Cloud through its MCP server, using an API token you create in the app.",
  },
  apps: {
    "self-hosted": "Create the developer app for each network, step by step: accounts needed, redirect addresses, test mode and review. Then add the keys to your own SocialReins.",
    cloud: "On SocialReins Cloud we register the developer apps and handle their reviews, so you create no app or key. See which networks have approved them.",
  },
  operate: {
    "self-hosted": "Back up and restore your own SocialReins, update it safely, read its logs and health, harden it, and what it sends out (nothing to us).",
    cloud: "Operate",
  },
};

const docKeywords: Record<Guide, Record<Mode, string[]>> = {
  start: {
    "self-hosted": ["self-hosted social media manager", "install social media scheduler", "socialreins docker install"],
    cloud: ["social media manager cloud", "hosted social media scheduler", "socialreins cloud"],
  },
  use: {
    "self-hosted": ["social media scheduler guide", "connect social accounts", "social media posting setup"],
    cloud: ["social media scheduler guide", "connect social accounts", "social media posting setup"],
  },
  comments: {
    "self-hosted": ["social media comments inbox", "reply to comments and mentions", "save comment filters"],
    cloud: ["social media comments inbox", "reply to comments and mentions", "save comment filters"],
  },
  inbox: {
    "self-hosted": ["social media dm inbox", "social media conversations", "x inbox cost"],
    cloud: ["social media dm inbox", "social media conversations", "x inbox cost"],
  },
  networks: {
    "self-hosted": ["social networks supported", "which networks send dms", "social media automation networks"],
    cloud: ["social networks supported", "which networks send dms", "social media automation networks"],
  },
  ai: {
    "self-hosted": ["social media mcp server", "ai social media assistant", "socialreins api token"],
    cloud: ["social media mcp server", "ai social media assistant", "socialreins api token"],
  },
  apps: {
    "self-hosted": ["social media developer app", "social network api keys", "socialreins network apps"],
    cloud: ["socialreins network apps", "social media app approval", "hosted social media scheduler"],
  },
  operate: {
    "self-hosted": ["self-hosted backup and restore", "socialreins upgrade", "self-hosted social media scheduler security"],
    cloud: [],
  },
};

const docs: SeoPage[] = (["self-hosted", "cloud"] as Mode[]).flatMap((mode) =>
  docGuides(mode).map((guide) => ({
    path: docPath(mode, guide),
    title: docTitles[guide][mode],
    description: docDescriptions[guide][mode],
    keywords: docKeywords[guide][mode],
    priority: guide === "start" ? 0.7 : 0.6,
    changeFrequency: "monthly" as const,
  })),
);

// What each compared tool is searched for, so its page title says why the page matches. Missing slugs keep the plain title with the site name.
const compareFocus: Record<string, string> = {
  postiz: "open-source schedulers",
  mixpost: "self-hosted schedulers",
  planable: "team post approvals",
  buffer: "self-hosted alternative",
  publer: "open-source alternative",
};

export const seoPages: SeoPage[] = [
  {
    path: "/",
    title: `${SITE_NAME}: open-source social media manager`,
    description: SITE_DESCRIPTION,
    keywords: ["social media manager", "open source social media scheduler", "self-hosted social media tool", "social media scheduling"],
    priority: 1,
    changeFrequency: "weekly",
  },
  {
    path: "/contact",
    title: "Contact: SocialReins",
    description: "Send the SocialReins team a message with a question or feedback about the open-source social media manager. We reply by email.",
    keywords: ["contact socialreins", "social media manager support"],
    priority: 0.4,
    changeFrequency: "yearly",
  },
  {
    path: "/privacy",
    title: "Privacy Policy: SocialReins",
    description: "What SocialReins stores about you, why, the cookies it sets, how long it keeps data and how to have your account and its data deleted.",
    keywords: ["socialreins privacy policy", "social media manager privacy"],
    priority: 0.3,
    changeFrequency: "yearly",
    lastModified: LEGAL_UPDATED,
  },
  {
    path: "/terms",
    title: "Terms of Service: SocialReins",
    description: "The terms for using socialreins.com: the open-source licence, accounts, acceptable use, payments, ending your account and the law that applies.",
    keywords: ["socialreins terms", "social media manager terms of service"],
    priority: 0.3,
    changeFrequency: "yearly",
    lastModified: LEGAL_UPDATED,
  },
  {
    path: "/data-deletion",
    title: "Data Deletion: SocialReins",
    description: "How to delete what SocialReins stores: disconnect an account, delete your account in the app, or ask us by email, and what backups keep for 30 days.",
    keywords: ["delete socialreins account", "social media manager data deletion"],
    priority: 0.3,
    changeFrequency: "yearly",
    lastModified: LEGAL_UPDATED,
  },
  {
    path: "/changelog",
    title: "Changelog: what changed in SocialReins",
    description: "What changed in SocialReins, newest first: replies, the inbox, AI suggestions, short links, the API and MCP docs, and each self-hosted release.",
    keywords: ["socialreins changelog", "socialreins release notes", "social media scheduler updates"],
    priority: 0.5,
    changeFrequency: "weekly",
    lastModified: lastChange,
  },
  ...(appStatusIndexed ? [appStatusPage] : []),
  {
    path: "/post-types",
    title: "What you can post where: SocialReins",
    description: "Text, images, videos, carousels, Reels, documents, threads and first comments: what SocialReins can post on each social network today.",
    keywords: ["social media post types", "post formats by network", "social media character limits"],
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/socials",
    title: "Supported social media: SocialReins",
    description: "Every social network SocialReins posts to: Bluesky, Threads, LinkedIn, Facebook, Instagram, YouTube, X, TikTok and Pinterest, each with its own page.",
    keywords: ["supported social networks", "social media integrations", "social media accounts"],
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/tools",
    title: "Free social media tools: SocialReins",
    description: "Free tools that count and split text the way each network does: a character counter for nine networks and a thread splitter for X, Bluesky and Threads.",
    keywords: ["free social media tools", "social media character counter", "thread splitter", "post length checker"],
    priority: 0.7,
    changeFrequency: "monthly",
  },
  ...tools.map(
    (t): SeoPage => ({
      path: `/tools/${t.slug}`,
      title: `${t.name}: SocialReins`,
      description: t.description,
      keywords: t.keywords,
      priority: 0.6,
      changeFrequency: "monthly",
    }),
  ),
  ...networkCounters.map(
    (n): SeoPage => ({
      path: `/tools/${n.slug}`,
      title: `${n.name} character counter: SocialReins`,
      description: n.description,
      keywords: n.keywords,
      priority: 0.6,
      changeFrequency: "monthly",
    }),
  ),
  {
    path: "/features",
    title: "Features: SocialReins",
    description: "Everything SocialReins does today: publishing to nine networks, scheduling, teams, post analytics, an API and an MCP server, with an inbox live on Bluesky.",
    keywords: ["social media management features", "social media scheduler features", "open source social media tool"],
    priority: 0.8,
    changeFrequency: "monthly",
  },
  ...features.map(
    (f): SeoPage => ({
      path: `/features/${f.slug}`,
      title: `${f.name}: SocialReins`,
      description: f.description,
      keywords: [`social media ${f.name.toLowerCase()}`, "open source social media tool", "social media manager for teams"],
      priority: 0.7,
      changeFrequency: "monthly",
    }),
  ),
  {
    path: "/pricing",
    title: "Pricing: SocialReins",
    description: "SocialReins Cloud: Scheduler $19 a month, Automation $49, Agency $99, or two months free yearly. A 7-day trial on a first plan. Self-hosting is free.",
    keywords: ["social media manager pricing", "self-hosted social media pricing", "social media scheduler cost"],
    priority: 0.9,
    changeFrequency: "monthly",
  },
  {
    path: "/docs",
    title: "Docs: SocialReins",
    description: "SocialReins docs: install it on your own server, connect accounts and publish, and connect an AI assistant. For self-hosted and cloud.",
    keywords: ["socialreins docs", "self-hosted social media manager install", "social media manager setup"],
    priority: 0.7,
    changeFrequency: "monthly",
  },
  ...docs,
  {
    path: "/docs/api",
    title: "REST API: SocialReins",
    description: "The SocialReins REST API: API tokens, creating and checking posts, safe retries with idempotency keys, errors, and every endpoint.",
    keywords: ["socialreins api", "social media scheduling api", "social media posting rest api"],
    priority: 0.6,
    changeFrequency: "monthly",
  },
  {
    path: "/docs/mcp",
    title: "MCP server: SocialReins",
    description: "The SocialReins MCP server: connect Claude, ChatGPT or Cursor with a sign-in or a token and let an assistant schedule and check posts.",
    keywords: ["social media mcp server", "claude social media scheduling", "socialreins mcp"],
    priority: 0.6,
    changeFrequency: "monthly",
  },
  {
    path: "/docs/plugins",
    title: "Plugins for AI agents: SocialReins",
    description: "Connect Claude, ChatGPT, Codex, Grok Build and Gemini CLI to SocialReins with official plugins and extensions that schedule and review social posts.",
    keywords: ["social media plugin", "claude code plugin", "chatgpt plugin", "grok build plugin", "gemini cli extension", "mcp connector"],
    priority: 0.6,
    changeFrequency: "monthly",
  },
  {
    path: AI_AGENTS_PATH,
    title: "AI agents for social media: connect SocialReins",
    description: "Connect ChatGPT, Claude, Cursor, Codex and other AI agents to SocialReins over MCP so they can draft, schedule and review social media posts.",
    keywords: ["ai agents social media", "ai social media scheduler", "mcp social media agent"],
    priority: 0.8,
    changeFrequency: "monthly",
  },
  ...aiAgents.map(
    (a): SeoPage => ({
      path: `${AI_AGENTS_PATH}/${a.slug}`,
      title: a.seoTitle,
      description: a.seoDescription,
      keywords: a.keywords,
      priority: 0.6,
      changeFrequency: "monthly",
    }),
  ),
  {
    path: "/guides",
    title: "Guides: SocialReins",
    description: "Practical guides to scheduling, approvals, self-hosting, inboxes and automations for small teams, from the team that builds SocialReins.",
    keywords: ["social media guides", "social media scheduling", "social media approvals", "self-hosted social media"],
    priority: 0.7,
    changeFrequency: "monthly",
  },
  ...articles.map(
    (g): SeoPage => ({
      path: `/guides/${g.slug}`,
      title: `${g.title}: SocialReins`,
      description: g.description,
      keywords: g.keywords,
      priority: 0.6,
      changeFrequency: "monthly",
      lastModified: g.updated,
    }),
  ),
  ...networks.map(
    (n): SeoPage => ({
      path: `/${n.slug}`,
      title: `What you can post to ${n.name}: SocialReins`,
      description: n.description,
      keywords: [`post to ${n.name}`, `${n.name} social media scheduler`, "social media post types"],
      priority: 0.6,
      changeFrequency: "monthly",
    }),
  ),
  {
    path: "/compare",
    title: "Compare SocialReins with other tools: SocialReins",
    description: "SocialReins next to Buffer, Postiz, PostSyncer, Post Bridge, Manychat and more: what each one does, what it costs and where it fits.",
    keywords: ["social media manager comparison", "social media tool alternatives", "buffer alternative"],
    priority: 0.7,
    changeFrequency: "monthly",
  },
  ...rivals.map(
    (r): SeoPage => ({
      path: `/compare/${r.slug}`,
      title: compareFocus[r.slug] ? `SocialReins vs ${r.name}: ${compareFocus[r.slug]}` : `SocialReins vs ${r.name}: SocialReins`,
      description: r.description,
      keywords: [`socialreins vs ${r.name.toLowerCase()}`, `${r.name} alternative`, "social media manager comparison"],
      priority: 0.5,
      changeFrequency: "monthly",
      lastModified: isoDate(r.checked),
    }),
  ),
];

export function seoPage(path: string): SeoPage {
  // /app-status is in the table (so in the sitemap and llms.txt) only once lib/app-status.ts offers it to search engines;
  // its page still takes its title and description from here either way.
  const page = seoPages.find((p) => p.path === path) ?? (path === appStatusPage.path ? appStatusPage : undefined);
  if (!page) throw new Error(`No SEO entry for ${path}; add it to seoPages in lib/seo.ts`);
  return page;
}

export function pageMetadata(path: string): Metadata {
  const page = seoPage(path);
  return {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    // A docs page has a Markdown twin for AI agents (lib/doc-markdown.ts).
    alternates: { canonical: path, ...(path === "/docs" || path.startsWith("/docs/") ? { types: { "text/markdown": path === "/docs" ? "/docs.md" : `${path}.md` } } : {}) },
    openGraph: {
      type: "website",
      url: path,
      siteName: SITE_NAME,
      title: page.title,
      description: page.description,
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: [TWITTER_IMAGE],
    },
  };
}

// Structured data. One block per type on a page: Organization, WebSite and SoftwareApplication come from
// the root layout, and a page adds only BreadcrumbList, FAQPage and, on a guide, Article.
export const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  sameAs: [org],
};

export const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  inLanguage: "en",
};

export const softwareApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  isAccessibleForFree: true,
  offers: plans.map((p) => ({
    "@type": "Offer",
    name: p.name,
    price: p.offer.price,
    priceCurrency: p.offer.priceCurrency,
    description: `${p.price}. ${p.note}`,
  })),
};

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

// A guide as an Article, with the two dates machines read. Dates come from the guide's own data, which is
// also what the page and the feed show, so the three cannot disagree.
export function articleSchema(a: { title: string; description: string; path: string; published: string; updated: string; author: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    url: `${SITE_URL}${a.path}`,
    mainEntityOfPage: `${SITE_URL}${a.path}`,
    datePublished: a.published,
    dateModified: a.updated,
    inLanguage: "en",
    author: { "@type": "Organization", name: a.author, url: SITE_URL },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` } },
  };
}

export function faqSchema(pairs: [string, string][], url?: string) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(url ? { url } : {}),
    mainEntity: pairs.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

// app/sitemap.ts: the same table, minus a lastModified we do not really have.
// A self-hosted install passes its own address and the test for the pages it serves (lib/edition.ts); Cloud passes nothing.
export function sitemapEntries(origin: string = SITE_URL, listed: (path: string) => boolean = () => true): MetadataRoute.Sitemap {
  return seoPages.filter((p) => listed(p.path)).map((p) => ({
    url: `${origin}${p.path === "/" ? "" : p.path}`,
    lastModified: p.lastModified,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}

// app/llms.txt/route.ts: plain text for AI assistants, built from the same table.
// A self-hosted install passes its own address and the test for the pages it serves (lib/edition.ts), so it lists only those and the
// "Compare" section is left out; Cloud passes nothing and gets the file it always had.
export function llmsTxt(origin: string = SITE_URL, listed: (path: string) => boolean = () => true): string {
  const group = (path: string) => (path.startsWith("/docs") ? "Docs" : path.startsWith("/compare/") ? "Compare" : null);
  const line = (p: SeoPage) => `- [${p.title}](${origin}${p.path === "/" ? "/" : p.path})`;
  const served = seoPages.filter((p) => listed(p.path));
  const pages = served.filter((p) => group(p.path) === null).map(line);
  // A docs page is listed by its Markdown address, the form an agent reads best (lib/doc-markdown.ts).
  const docs = served.filter((p) => group(p.path) === "Docs").map((p) => `- [${p.title}](${origin}${p.path === "/docs" ? "/docs.md" : `${p.path}.md`})`);
  const compare = served.filter((p) => group(p.path) === "Compare").map(line);
  // The pages an assistant should read first to answer a question about the product, in the order that answers one.
  const first = [
    "/",
    "/features",
    "/pricing",
    "/post-types",
    "/docs/self-hosted",
    "/docs/self-hosted/ai",
    "/docs/api",
    "/docs/mcp",
    "/docs/plugins",
    "/ai-agents",
    "/compare/postiz",
    "/guides/self-hosting-a-social-media-scheduler",
    "/tools/character-counter",
    "/tools/thread-splitter",
  ]
    .filter(listed)
    .map((path) => line(seoPage(path)));
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "## What it is for",
    "",
    "Small teams and solo operators who want to schedule posts and answer comments and messages without renting a hosted tool: anyone who can run Docker can host SocialReins on their own server, free. It publishes to nine networks and keeps a team's posts, approvals, comments and DMs in one place. Its inbox and automations are live on Bluesky, Facebook Pages and Instagram; Threads, X and YouTube are in testing.",
    "",
    "## Read these first",
    "",
    ...first,
    "",
    "## Pages",
    "",
    ...pages,
    "",
    "## Docs",
    "",
    `Every docs page is also plain Markdown at its address plus \`.md\` (for example /docs/self-hosted.md), so it can be read or handed to an agent as it is. All of them in one file: ${origin}/llms-full.txt.`,
    "",
    ...docs,
    "",
    ...(compare.length ? ["## Compare", "", ...compare, ""] : []),
    "## Source code",
    "",
    `- [SocialReins on GitHub](${organizationSchema.sameAs[0]})`,
    "",
  ].join("\n");
}
