import { expect, test } from "@playwright/test";

// The service worker is blocked in the other specs (playwright.config.ts); these turn it on.
test.use({ serviceWorkers: "allow" });

test("the manifest and its icons are served and make the app installable", async ({ page, request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/manifest+json");
  const m = await res.json();
  expect(m).toMatchObject({ id: "/", name: "SocialReins", short_name: "SocialReins", start_url: "/home", scope: "/", display: "standalone" });
  expect(m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  expect(m.shortcuts.map((s: { name: string }) => s.name)).toEqual(["Compose", "Calendar", "Inbox", "Comments"]);
  for (const src of [...m.icons, ...m.shortcuts.flatMap((s: { icons: unknown[] }) => s.icons)].map((i: { src: string }) => i.src)) {
    const icon = await request.get(src);
    expect(icon.status(), src).toBe(200);
    expect(icon.headers()["content-type"]).toBe("image/png");
  }
  expect((await request.get("/apple-icon.png")).status()).toBe(200);

  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);

  // Chrome's own installability check (the same one that decides whether the install button shows).
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors).toEqual([]);
});

test("the service worker controls the page and answers an offline page load with the offline page", async ({ page, context }) => {
  await page.goto("/pricing");
  await page.evaluate(() => navigator.serviceWorker.ready);
  // clients.claim() in the worker's activate step takes control without a reload.
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // Playwright's offline switch does not reach a worker's own requests, so make the worker's fetch fail the way a lost connection does.
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => {
    self.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
  });
  for (const path of ["/pricing", "/home", "/t/abc123/posts"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Try again" })).toBeVisible();
  }
});

test("the service worker caches only the offline page and the icons, never a page, the app or an API answer", async ({ page }) => {
  await page.route("http://localhost:8080/**", (route) => route.fulfill({ json: { user: null }, status: 401 }));
  for (const path of ["/", "/pricing", "/login", "/t/abc123/posts"]) await page.goto(path);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const cached = await page.evaluate(async () => {
    const out: Record<string, string[]> = {};
    for (const name of await caches.keys()) out[name] = (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname);
    return out;
  });
  expect(cached).toEqual({ "sr-shell-v1": ["/offline.html", "/icon-192.png", "/icon-512.png"] });
});

test("the worker and the offline page keep the site's security headers", async ({ request }) => {
  for (const path of ["/sw.js", "/offline.html"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()["content-security-policy"], path).toContain("default-src 'self'");
    expect(res.headers()["x-content-type-options"], path).toBe("nosniff");
  }
  expect((await request.get("/sw.js")).headers()["content-type"]).toMatch(/javascript/);
});

test("an app left open says when a newer version is out, and reloading takes it", async ({ page }) => {
  let version = "aaa111";
  await page.route("**/version", (route) => route.fulfill({ json: { version } }));
  await page.goto("/pricing");
  await expect.poll(() => page.evaluate(() => document.readyState)).toBe("complete");
  await expect(page.getByText("A new version of SocialReins is ready.")).toHaveCount(0);

  // Same version when the app comes back to the front: nothing to say.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("A new version of SocialReins is ready.")).toHaveCount(0);

  version = "bbb222";
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const banner = page.getByRole("status").filter({ hasText: "A new version of SocialReins is ready." });
  await expect(banner).toBeVisible();
  const loaded = page.waitForEvent("load");
  await banner.getByRole("button", { name: "Reload" }).click();
  await loaded;
  await expect(page.getByText("A new version of SocialReins is ready.")).toHaveCount(0);
});

test("the version route answers the running deploy and is never cached", async ({ request }) => {
  const res = await request.get("/version");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("no-store");
  const body = await res.json();
  expect(typeof body.version).toBe("string");
  // Added beside it, never instead of it: the commit the build came from, and the release tag (null unless a release image).
  expect(typeof body.commit).toBe("string");
  expect(body.release === null || typeof body.release === "string").toBe(true);
});
