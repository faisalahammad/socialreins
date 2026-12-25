import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { appStatusIndexed } from "../../lib/app-status";

const publicPages = ["/", "/contact", "/privacy", "/terms", "/data-deletion", "/changelog", ...(appStatusIndexed ? ["/app-status"] : []), "/post-types", "/socials", "/tools", "/tools/character-counter", "/tools/thread-splitter", "/tools/character-limits", "/tools/facebook-character-counter", "/tools/instagram-character-counter", "/tools/threads-character-counter", "/tools/linkedin-character-counter", "/tools/bluesky-character-counter", "/tools/x-character-counter", "/tools/tiktok-character-counter", "/tools/youtube-character-counter", "/tools/pinterest-character-counter", "/features", "/features/automations", "/features/inboxes", "/pricing", "/docs", "/docs/self-hosted", "/docs/self-hosted/use", "/docs/self-hosted/comments", "/docs/self-hosted/inbox", "/docs/self-hosted/networks", "/docs/self-hosted/ai", "/docs/self-hosted/apps", "/docs/self-hosted/operate", "/docs/cloud", "/docs/cloud/use", "/docs/cloud/comments", "/docs/cloud/inbox", "/docs/cloud/networks", "/docs/cloud/ai", "/docs/cloud/apps", "/docs/api", "/docs/mcp", "/docs/plugins", "/ai-agents", "/ai-agents/chatgpt", "/ai-agents/openai-dots", "/ai-agents/claude", "/ai-agents/claude-duet", "/ai-agents/claude-cowork", "/ai-agents/claude-code", "/ai-agents/codex", "/ai-agents/cursor", "/ai-agents/gemini", "/ai-agents/openclaw", "/ai-agents/hermes-agent", "/ai-agents/grok-bot", "/ai-agents/grok-build", "/ai-agents/deepseek", "/ai-agents/kimi-k3", "/ai-agents/muse", "/ai-agents/manus", "/ai-agents/cue", "/ai-agents/rakazo", "/ai-agents/perplexity-computer", "/ai-agents/nanoclaw", "/ai-agents/paperclip", "/ai-agents/mcp-server", "/ai-agents/ai-agents-cli", "/guides", "/guides/schedule-post-to-several-networks", "/guides/social-media-approval-workflow", "/guides/self-hosting-a-social-media-scheduler", "/guides/x-inbox-cost", "/guides/social-media-mcp-server", "/guides/answering-social-comments-at-scale", "/guides/utm-tags-and-short-links-for-social-posts", "/guides/social-inbox-automations", "/guides/open-source-vs-hosted-social-media-tools", "/guides/posting-cadence-small-team", "/guides/slashing-time-per-network", "/guides/instagram-facebook-posting-limits", "/guides/bluesky-for-brands", "/guides/linkedin-page-posting-what-works", "/bluesky", "/threads", "/linkedin", "/facebook", "/instagram", "/youtube", "/x", "/tiktok", "/pinterest", "/compare", "/compare/postsyncer", "/compare/manychat", "/compare/buffer", "/compare/hootsuite", "/compare/later", "/compare/postiz", "/compare/publer", "/compare/socialbee", "/compare/metricool", "/compare/sprout-social", "/compare/post-bridge", "/compare/mixpost", "/compare/ayrshare", "/compare/socialpilot", "/compare/agorapulse", "/compare/planable", "/compare/typefully", "/compare/chatfuel", "/compare/upload-post", "/compare/openquok"];
const hiddenPages = ["/login", "/login/email", "/signup", "/signup/email", "/welcome", "/welcome/terms", "/admin/waitlist", "/home", "/posts", ...(appStatusIndexed ? [] : ["/app-status"])];
const noindex = /<meta name="robots" content="noindex"/;
// lib/seo.ts repeats this alt text (a page-level openGraph replaces the file-based image). Next uses the .alt.txt files verbatim, so they must not end with a newline.
const shareAlt = readFileSync("app/opengraph-image.alt.txt", "utf8");

// Every structured data block on a page, parsed. JSON in a script may escape < as \u003c, so this works.
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]) as Record<string, unknown>);
}

function meta(html: string, pattern: RegExp): string {
  return html.match(pattern)?.[1] ?? "";
}

// A description reaches the HTML escaped, and an apostrophe alone is five characters there. Measure what a person
// reads, which is what the 110 to 160 rule is about (tests/unit/seo.test.ts checks the same string unescaped).
function decoded(value: string): string {
  return value
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

test("robots.txt allows the public pages, shuts the private ones and names the sitemap", async ({ request }) => {
  const body = await (await request.get("/robots.txt")).text();
  expect(body).toContain("Allow: /");
  // /t/ and /p/ end in a slash: a robots prefix is a string prefix, so "/t" would also close /tools, /terms and
  // /threads, and "/p" would close /pricing, /post-types, /privacy and /pinterest.
  for (const path of ["/app/", "/app$", "/t/", "/p/", "/admin", "/login", "/invitations"]) expect(body).toContain(`Disallow: ${path}`);
  for (const path of ["/app-status", "/tools", "/pricing", "/post-types", "/privacy", "/terms", "/threads", "/pinterest", "/tiktok"]) {
    expect(body, path).not.toContain(`Disallow: ${path}\n`);
  }
  expect(body).toContain("Sitemap: https://socialreins.com/sitemap.xml");
});

test("pages tell browsers to stay on https", async ({ request }) => {
  for (const path of ["/", "/login", "/docs"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["strict-transport-security"], path).toBe("max-age=31536000");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
  }
});

test("the sitemap lists the public pages and no app page", async ({ request }) => {
  const body = await (await request.get("/sitemap.xml")).text();
  const urls = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(urls).toEqual(publicPages.map((p) => `https://socialreins.com${p === "/" ? "" : p}`));
  // Only pages whose own copy carries a date say when they changed.
  expect(body).toMatch(/<loc>https:\/\/socialreins\.com\/privacy<\/loc>\s*<lastmod>2026-12-25/);
  expect(body).not.toMatch(/<loc>https:\/\/socialreins\.com\/<\/loc>\s*<lastmod>/);
});

test("/indexnow.txt serves the IndexNow key from INDEXNOW_KEY", async ({ request }) => {
  const response = await request.get("/indexnow.txt");
  expect(response.status()).toBe(200);
  expect((await response.text()).trim()).toBe("e2e-indexnow-key");
});

test("llms.txt lists the product, its pages and the docs", async ({ request }) => {
  const response = await request.get("/llms.txt");
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toContain("# SocialReins");
  expect(response.headers()["content-type"]).toContain("text/plain");
  for (const path of ["/pricing", "/features/automations", "/docs/self-hosted", "/docs/cloud/use", "/compare/buffer"]) expect(body).toContain(`https://socialreins.com${path}`);
});

test("llms-full.txt holds every docs page as Markdown", async ({ request }) => {
  const response = await request.get("/llms-full.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/plain");
  const body = await response.text();
  expect(body).toContain("# SocialReins docs");
  for (const path of ["/docs.md", "/docs/self-hosted.md", "/docs/cloud/inbox.md"]) expect(body).toContain(`<!-- https://socialreins.com${path} -->`);
  expect(body).toContain("# Install SocialReins on your own server");
  expect(body).not.toContain("Not included right now");
  expect(body).not.toContain("SocialReins is run by Binary Labs LLC");
  expect(await (await request.get("/llms.txt")).text()).toContain("/llms-full.txt");
});

for (const path of publicPages) {
  test(`${path} is indexable with a canonical URL and a share image`, async ({ request }) => {
    const html = await (await request.get(path)).text();
    const url = `https://socialreins.com${path === "/" ? "" : path}`;
    expect(html).not.toMatch(noindex);
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="${url}/?"`));
    expect(html).toMatch(new RegExp(`<meta property="og:url" content="${url}/?"`));
    expect(html).toContain('<meta property="og:type" content="website"');
    expect(html).toContain('<meta property="og:title"');
    expect(html).toContain('<meta property="og:description"');
    expect(html).toContain('<meta property="og:site_name" content="SocialReins"');
    expect(html).toContain('<meta property="og:image" content="https://socialreins.com/opengraph-image.png');
    expect(html).toContain('<meta property="og:image:width" content="1200"');
    expect(html).toContain(`<meta property="og:image:alt" content="${shareAlt}"`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(html).toContain('<meta name="twitter:title"');
    expect(html).toContain('<meta name="twitter:description"');
    expect(html).toMatch(/<meta name="twitter:image" content="https:\/\/socialreins\.com\/twitter-image\.png/);
    expect(html).toContain(`<meta name="twitter:image:alt" content="${shareAlt}"`);
    expect(meta(html, /<meta name="keywords" content="([^"]*)"/).length).toBeGreaterThan(10);
    const description = decoded(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "");
    expect(description.length).toBeGreaterThanOrEqual(110);
    expect(description.length).toBeLessThanOrEqual(160);
    // The layout puts these on every page, one block each.
    for (const type of ["Organization", "WebSite", "SoftwareApplication"]) expect(html, type).toContain(`"@type":"${type}"`);
    // The copy rule: no em dashes in the words a search engine shows.
    const shown = [meta(html, /<title>([^<]*)<\/title>/), meta(html, /<meta name="description" content="([^"]*)"/), meta(html, /<meta property="og:title" content="([^"]*)"/)];
    for (const text of shown) expect(text).not.toContain("\u2014");
  });
}

test("no two public pages share a title", async ({ request }) => {
  const titles = await Promise.all(publicPages.map(async (path) => meta(await (await request.get(path)).text(), /<title>([^<]*)<\/title>/)));
  expect(titles.every(Boolean)).toBe(true);
  expect(new Set(titles).size).toBe(titles.length);
});

test("each public page has one structured data block per type", async ({ request }) => {
  for (const path of publicPages) {
    const types = jsonLd(await (await request.get(path)).text()).map((block) => block["@type"]);
    expect(new Set(types).size, path).toBe(types.length);
  }
});

test("breadcrumbs sit on the feature, compare, network, docs and guide pages", async ({ request }) => {
  for (const path of ["/features/automations", "/features/inboxes", "/compare/buffer", "/bluesky", "/docs", "/docs/cloud/use", "/guides", "/guides/social-inbox-automations"]) {
    const crumbs = jsonLd(await (await request.get(path)).text()).find((block) => block["@type"] === "BreadcrumbList");
    expect(crumbs, path).toBeTruthy();
    expect(crumbs?.itemListElement, path).toBeInstanceOf(Array);
  }
});

test("every guide carries Article data with its published and updated dates", async ({ request }) => {
  for (const path of publicPages.filter((p) => p.startsWith("/guides/"))) {
    const html = await (await request.get(path)).text();
    const article = jsonLd(html).find((block) => block["@type"] === "Article") as { datePublished: string; dateModified: string; url: string } | undefined;
    expect(article, path).toBeTruthy();
    expect(article?.datePublished, path).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(article?.dateModified, path).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(article?.url, path).toBe(`https://socialreins.com${path}`);
    // The visible "Last updated" date is the same one the markup carries.
    expect(html, path).toContain(`dateTime="${article?.dateModified}"`);
  }
});

test("/pricing answers its own questions in FAQPage data", async ({ request }) => {
  const blocks = jsonLd(await (await request.get("/pricing")).text());
  const faq = blocks.find((block) => block["@type"] === "FAQPage") as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] } | undefined;
  expect(faq?.mainEntity.map((q) => q.name)).toContain("What does the cloud version cost?");
  expect(faq?.mainEntity.every((q) => q.acceptedAnswer.text.length > 20)).toBe(true);
  const app = blocks.find((block) => block["@type"] === "SoftwareApplication") as { offers: { price: string; priceCurrency: string }[] };
  expect(app.offers.map((o) => o.price)).toEqual(["190", "490", "990", "0"]);
  expect(app.offers.every((o) => o.priceCurrency === "USD")).toBe(true);
  // We have no reviews or ratings, so no markup pretends we do.
  expect(JSON.stringify(blocks)).not.toMatch(/AggregateRating|"Review"/);
});

for (const path of hiddenPages) {
  test(`${path} stays out of search`, async ({ request }) => {
    expect(await (await request.get(path)).text()).toMatch(noindex);
  });
}

test("the home page has Organization structured data", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const json = html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/)?.[1];
  expect(JSON.parse(json ?? "{}")).toMatchObject({ "@type": "Organization", name: "SocialReins", url: "https://socialreins.com" });
});

for (const path of ["/docs", "/docs/self-hosted", "/docs/self-hosted/operate", "/docs/cloud/inbox", "/docs/api", "/docs/mcp", "/docs/plugins"]) {
  test(`${path} is also plain Markdown at its address plus .md`, async ({ request }) => {
    const res = await request.get(path === "/docs" ? "/docs.md" : `${path}.md`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/markdown");
    const md = await res.text();
    expect(md).toContain(`Markdown version of https://socialreins.com${path}`);
    expect(md).toMatch(/^# \w|\n# \w/);
    // Only the page: no menu bar, no footer, no Copy page button.
    expect(md).not.toContain("Copy page");
    expect(md).not.toContain("SocialReins is run by Binary Labs LLC");
  });
}

test("a page that is not in the docs has no Markdown", async ({ request }) => {
  expect((await request.get("/docs/cloud/nope.md")).status()).toBe(404);
  expect((await request.get("/docs/md/..%2Fadmin")).status()).toBe(404);
});
