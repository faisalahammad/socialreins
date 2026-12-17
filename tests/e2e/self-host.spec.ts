import { expect, test } from "@playwright/test";

// A self-hosted install (lib/edition.ts): this spec runs against the second server of playwright.config.ts, whose edition is left to the
// address. localhost is not socialreins.com, so it is a self-hosted install, exactly as docker compose on a first try is. Cloud's own pages
// are tested by every other spec, on the first server (SOCIALREINS_EDITION=cloud).
const selfPort = Number(process.env.E2E_PORT ?? "3000") + 1;
const origin = `http://localhost:${selfPort}`;
test.use({ baseURL: origin });

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };

const marketing = ["/pricing", "/compare", "/compare/postiz", "/features", "/features/automations", "/guides", "/guides/self-hosting-a-social-media-scheduler", "/guides/rss.xml", "/tools", "/tools/character-counter", "/changelog", "/app-status", "/socials", "/post-types", "/bluesky", "/x", "/youtube"];

test.describe("the front door", () => {
  test("/ is the sign-in page for a visitor with no session, and the landing page is not served", async ({ page }) => {
    await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
    await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, turnstile_site_key: null, signup: "open", mail: true } }));
    const res = await page.goto("/");
    expect(res!.status()).toBe(200);
    await expect(page).toHaveURL(`${origin}/login`);
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.getByText("Every social account, one set of reins.")).toHaveCount(0);
    await expect(page.getByText("Cloud by invitation")).toHaveCount(0);
  });

  test("/ goes straight into the app for a visitor who is signed in", async ({ page }) => {
    await page.route("**/auth/me", (route) => route.fulfill({ json: me }));
    await page.goto("/");
    await expect(page).toHaveURL(/\/t\/[^/]+\/home/);
  });

  test("/ is a plain 307 to the sign-in page that is never kept", async ({ request }) => {
    const res = await request.get("/", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    // Read against the site's own address, so a redirect to another host would show as another origin.
    expect(new URL(res.headers().location, origin).href).toBe(`${origin}/login?door=1`);
    expect(res.headers()["cache-control"]).toBe("no-store");
    expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  });

  test("Railway's health check on / still gets a 200", async ({ request }) => {
    const res = await request.get("/", { maxRedirects: 0, headers: { host: "healthcheck.railway.app" } });
    expect(res.status()).toBe(200);
  });
});

test.describe("the pages that sell the hosted service", () => {
  test("are a 404 with the site's not-found page, not a redirect", async ({ request }) => {
    for (const path of marketing) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(404);
      expect(await res.text(), path).toContain("This page could not be found");
    }
  });

  test("a visitor who opens one sees the not-found page", async ({ page }) => {
    const res = await page.goto("/pricing");
    expect(res!.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "This page could not be found" })).toBeVisible();
  });
});

test.describe("what the install keeps", () => {
  test("serves sign-in, sign-up, the docs, the legal pages, the status page and the version", async ({ request }) => {
    for (const path of ["/login", "/signup", "/docs", "/docs/self-hosted", "/docs/self-hosted/operate", "/docs/api", "/docs/mcp", "/docs/cloud", "/terms", "/privacy", "/data-deletion", "/contact", "/status", "/version", "/config.js", "/manifest.webmanifest", "/icon.svg", "/llms-full.txt"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(200);
    }
  });

  test("the docs have no link to a page the install hides, and no Pricing or Compare menu", async ({ page }) => {
    for (const path of ["/docs", "/docs/self-hosted", "/docs/self-hosted/operate", "/docs/self-hosted/apps", "/docs/cloud/apps", "/terms", "/status"]) {
      await page.goto(path);
      const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
      const hidden = hrefs.filter((h) => /^\/(pricing|compare|features|guides|tools|changelog|app-status|socials|post-types|bluesky|x|youtube)(\/|#|$)/.test(h));
      expect(hidden, path).toEqual([]);
      await expect(page.getByRole("link", { name: "Pricing", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Compare", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Docs", exact: true }).first()).toBeVisible();
    }
  });

  test("a docs link to a hidden page goes to Cloud's site instead", async ({ page }) => {
    await page.goto("/docs/self-hosted/operate");
    const link = page.getByRole("link", { name: "changelog" }).first();
    await expect(link).toHaveAttribute("href", "https://socialreins.com/changelog");
    await expect(link).toHaveAttribute("target", "_blank");
  });

  test("the install's pages name no socialreins.com address of their own: canonical and share links are its own, and there is no structured data", async ({ page }) => {
    await page.goto("/docs/self-hosted");
    await expect(page.locator("html")).toHaveAttribute("data-edition", "self-hosted");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/docs/self-hosted`);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `${origin}/docs/self-hosted`);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  });

  test("the docs index leaves out the Guides section", async ({ page }) => {
    await page.goto("/docs");
    await expect(page.getByRole("heading", { name: "Self-hosted" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Guides", exact: true })).toHaveCount(0);
  });
});

test.describe("robots, sitemap and llms files", () => {
  test("list only what the install serves, at its own address", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(`<loc>${origin}/docs/self-hosted</loc>`);
    expect(sitemap).toContain(`<loc>${origin}/terms</loc>`);
    expect(sitemap).not.toContain("socialreins.com");
    for (const path of ["/pricing", "/compare", "/guides", "/tools", "/features", "/changelog", "/app-status", "/post-types"]) expect(sitemap, path).not.toContain(`${origin}${path}`);

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(robots).toContain("Disallow: /admin");

    const llms = await (await request.get("/llms.txt")).text();
    expect(llms).toContain(`(${origin}/docs/self-hosted.md)`);
    for (const path of ["/pricing", "/compare", "/guides", "/tools", "/features"]) expect(llms, path).not.toContain(`${origin}${path}`);

    const full = await (await request.get("/llms-full.txt")).text();
    expect(full).toContain(`<!-- ${origin}/docs/self-hosted.md -->`);
    expect(full).not.toContain("<!-- https://socialreins.com");
  });

  test("a docs page's Markdown twin names the install's own address", async ({ request }) => {
    const res = await request.get("/docs/self-hosted.md");
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain(`> Markdown version of ${origin}/docs/self-hosted,`);
    expect(res.headers().link).toBeUndefined();
  });
});

// The same server, asked for under Cloud's own address: the edition follows the address, so these are the pages Cloud serves. The first
// server (every other spec) is the rest of that proof; this is the one place the address itself is the only thing that differs.
test.describe("an address of Cloud's, on the same server", () => {
  const cloud = { host: "socialreins.com" };

  test("/ is the landing page, not a redirect", async ({ request }) => {
    const res = await request.get("/", { maxRedirects: 0, headers: cloud });
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("Every social account, one set of reins.");
    expect(html).toContain("Cloud by invitation");
    expect(html).not.toContain('data-edition="self-hosted"');
  });

  test("the marketing pages are served and Cloud's files name socialreins.com", async ({ request }) => {
    for (const path of ["/pricing", "/compare", "/features", "/guides", "/tools", "/changelog", "/app-status", "/post-types"]) {
      expect((await request.get(path, { maxRedirects: 0, headers: cloud })).status(), path).toBe(200);
    }
    const sitemap = await (await request.get("/sitemap.xml", { headers: cloud })).text();
    expect(sitemap).toContain("<loc>https://socialreins.com/pricing</loc>");
    const html = await (await request.get("/docs/self-hosted", { headers: cloud })).text();
    expect(html).toContain("application/ld+json");
    expect(html).toContain('rel="canonical" href="https://socialreins.com/docs/self-hosted"');
  });
});
