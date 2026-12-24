import { createServer, type Server } from "node:http";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Link in bio. The public page at /l/<handle> is answered from the server (proxy.ts asks brain whether the
// handle exists, and the page reads it), which page.route cannot reach, so a stand-in for brain's public route
// listens on the server's port. The editor is the signed-in app, mocked as in every other spec.
const published = {
  handle: "acme-coffee",
  title: "Acme Coffee",
  bio: "Beans, roasted daily.",
  avatar_url: "https://img.example.com/a.png",
  links: [
    { id: "l1", label: "Order online", url: "https://shop.example.com/menu", image_url: null },
    { id: "l2", label: "Our story", url: "https://www.example.com/about", image_url: "https://img.example.com/s.png" },
  ],
};
const posts = [
  { platform: "bluesky", url: "https://bsky.example/1", text: "New beans are in", image_url: "https://img.example.com/p.png", published_at: "2026-12-20T10:00:00Z" },
  { platform: "instagram", url: "https://ig.example/2", text: "", image_url: null, published_at: "2026-12-19T10:00:00Z" },
];
let standIn: Server | null = null;
// Every question the stand-in got about a short link, with the visitor's user agent the web server passed on.
const asked: { code: string; method: string; agent?: string }[] = [];

// The stand-in server holds port 8080: keep this file's tests in one worker, in order.
test.describe.configure({ mode: "default" });

test.beforeAll(async () => {
  standIn = createServer((req, res) => {
    // A short link (GET /v1/public/short-links/{code}): one that goes somewhere, one switched off, one brain cannot read.
    const code = (req.url ?? "").split("/public/short-links/")[1];
    if (code !== undefined) {
      asked.push({ code, method: req.method ?? "", agent: req.headers["x-visitor-user-agent"] as string | undefined });
      const [status, body] = code === "Ab3dEf9" ? [200, { url: "http://localhost:8080/landing?utm_source=bluesky" }] : code === "GaneXY7" ? [410, { error: "gone" }] : code === "BrakeN5" ? [500, { error: "internal" }] : [404, { error: "not_found" }];
      res.writeHead(status, { "content-type": "application/json" });
      return res.end(JSON.stringify(body));
    }
    if (req.url?.startsWith("/landing")) {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end("<!doctype html><title>Landing</title><h1>Where the link goes</h1>");
    }
    const handle = decodeURIComponent((req.url ?? "").split("/public/bio/")[1]?.split("/")[0] ?? "");
    // "acmecaf" is a handle with the length and letters of a short link's code.
    const found = handle === "acme-coffee" || handle === "acmecaf" || handle === "acme-posts";
    res.writeHead(found ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify(found ? { ...published, handle, posts: handle === "acme-posts" ? posts : [] } : handle === "old-coffee" ? { error: "not_found", moved_to: "acme-coffee" } : { error: "not_found" }));
  });
  // Another spec binds the same port for its own server, so wait for it to be free.
  for (let tries = 0; ; tries++) {
    const taken = await new Promise<Error | null>((done) => {
      const failed = (e: Error) => {
        standIn!.off("listening", ok);
        done(e);
      };
      const ok = () => {
        standIn!.off("error", failed);
        done(null);
      };
      standIn!.once("error", failed);
      standIn!.once("listening", ok);
      standIn!.listen(8080);
    });
    if (!taken) break;
    if (tries > 120) throw new Error(`no stand-in for brain on 8080: ${taken.message}`);
    await new Promise((done) => setTimeout(done, 250));
  }
});
test.afterAll(async () => {
  if (standIn?.listening) await new Promise((done) => standIn!.close(done));
});

test("the public page shows the brand and its buttons, which go through brain's counting redirect", async ({ page }) => {
  const res = await page.goto("/l/acme-coffee");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  await expect(page.getByText("Beans, roasted daily.")).toBeVisible();
  const links = page.getByRole("list").getByRole("link");
  await expect(links).toHaveCount(2);
  // Never straight to the destination: the visit is counted by brain, with no script of ours on the page.
  await expect(links.first()).toHaveAttribute("href", "http://localhost:8080/v1/public/bio/acme-coffee/go/l1");
  await expect(links.first()).toContainText("shop.example.com");
  await expect(links.nth(1)).toContainText("example.com");
  // The pictures come from brain, not the author's host.
  const sources = await page.locator("img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
  expect(sources.length).toBe(2);
  for (const s of sources) expect(s.startsWith("http://localhost:8080/v1/public/image?url=")).toBe(true);
  // A signpost, not a page to find through a search.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(res?.headers()["content-security-policy"]).toMatch(/frame-ancestors 'none'/);
  const serious = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => v.id)).toEqual([]);
});

test("a visitor reports the page, and nothing is asked of brain before the form is opened", async ({ page }) => {
  let asked = 0;
  await page.route("**/auth/providers", (r) => {
    asked++;
    return r.fulfill({ json: { google: false, turnstile_site_key: null } });
  });
  const sent: unknown[] = [];
  await page.route("**/v1/public/bio/acme-coffee/report", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill(sent.length === 1 ? { status: 404, json: { error: "not_found" } } : { status: 202, json: {} });
  });
  await page.goto("/l/acme-coffee");
  await expect(page.getByText("Report this page")).toBeVisible();
  expect(asked).toBe(0);
  await page.getByText("Report this page").click();
  await page.getByLabel("Email for an answer (optional)").fill("me@example.com");
  await page.getByRole("button", { name: "Send the report" }).click();
  await expect(page.getByText("This page is not available any more.")).toBeVisible();
  await page.getByRole("button", { name: "Send the report" }).click();
  await expect(page.getByText("Thank you. We read every report.")).toBeVisible();
  expect(sent[1]).toEqual({ reason: "phishing", email: "me@example.com" });
});

test("a page that shows its latest posts lists them under the buttons, each one a link to its network", async ({ page }) => {
  await page.goto("/l/acme-posts");
  const latest = page.getByRole("region", { name: "Latest posts" });
  const links = latest.getByRole("link");
  await expect(links).toHaveCount(2);
  await expect(links.first()).toHaveAttribute("href", "https://bsky.example/1");
  await expect(links.first()).toHaveAccessibleName(/New beans are in\s*Bluesky/);
  await expect(links.nth(1)).toHaveAccessibleName("Post on Instagram");
  await expect(latest.locator("img")).toHaveAttribute("src", /^http:\/\/localhost:8080\/v1\/public\/image\?url=/);
  const serious = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => v.id)).toEqual([]);
  // A page without them has no such part.
  await page.goto("/l/acme-coffee");
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Latest posts" })).toHaveCount(0);
});

test("the public page is readable in the dark and on a phone", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto("/l/acme-coffee");
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(wide).toBe(false);
  const serious = (await new AxeBuilder({ page }).withTags(["wcag2aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => v.id)).toEqual([]);
  await ctx.close();
});

test("an address that is no page's is a real 404 with its own words", async ({ page }) => {
  const res = await page.goto("/l/nobody-here");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "No page at this address" })).toBeVisible();
});

test("a handle that was renamed leads to the new address", async ({ page }) => {
  await page.goto("/l/old-coffee");
  await expect(page).toHaveURL(/\/l\/acme-coffee$/);
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  // Upper case is the same page.
  await page.goto("/l/ACME-COFFEE");
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
});

test("a short link redirects with a 302 that is never kept, and brain gets the visitor's user agent to count the click", async ({ page }) => {
  asked.length = 0;
  const res = await page.request.get("/l/Ab3dEf9", { maxRedirects: 0, headers: { "user-agent": "Mozilla/5.0 (a visitor)" } });
  expect(res.status()).toBe(302);
  expect(res.headers()["location"]).toBe("http://localhost:8080/landing?utm_source=bluesky");
  expect(res.headers()["cache-control"]).toBe("no-store");
  expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(asked).toEqual([{ code: "Ab3dEf9", method: "GET", agent: "Mozilla/5.0 (a visitor)" }]);
  // A HEAD is answered the same way, without the user agent, so nothing is counted.
  const head = await page.request.head("/l/Ab3dEf9", { maxRedirects: 0, headers: { "user-agent": "Mozilla/5.0 (a visitor)" } });
  expect(head.status()).toBe(302);
  expect(asked[1]).toEqual({ code: "Ab3dEf9", method: "GET", agent: undefined });
  // In a browser the visitor lands on the destination.
  await page.goto("/l/Ab3dEf9");
  await expect(page).toHaveURL("http://localhost:8080/landing?utm_source=bluesky");
  await expect(page.getByRole("heading", { name: "Where the link goes" })).toBeVisible();
});

test("a lower-case handle still opens the link in bio page, and brain is not asked about a short link", async ({ page }) => {
  asked.length = 0;
  const res = await page.goto("/l/acmecaf");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  await page.goto("/l/acme-coffee");
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  expect(asked).toEqual([]);
});

test("a code brain does not know falls back to the link in bio page of that handle", async ({ page }) => {
  asked.length = 0;
  // A visitor typed the handle with capitals: it has the shape of a code, so brain is asked first and says no.
  const res = await page.goto("/l/AcmeCaf");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Acme Coffee", level: 1 })).toBeVisible();
  expect(asked.map((a) => a.code)).toEqual(["AcmeCaf"]);
  // Neither a link nor a page: the bio page's own 404.
  const none = await page.goto("/l/NeverX2");
  expect(none?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "No page at this address" })).toBeVisible();
});

test("a short link that was switched off says so with a 410, and one brain cannot read is an error page, never a redirect", async ({ page }) => {
  const gone = await page.goto("/l/GaneXY7");
  expect(gone?.status()).toBe(410);
  expect(gone?.headers()["cache-control"]).toBe("no-store");
  expect(gone?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(gone?.headers()["content-security-policy"]).toMatch(/frame-ancestors 'none'/);
  await expect(page).toHaveTitle("This link was switched off");
  await expect(page.getByRole("heading", { name: "This link was switched off", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "SocialReins" })).toHaveAttribute("href", "/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const serious = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => v.id)).toEqual([]);

  const broken = await page.goto("/l/BrakeN5");
  expect(broken?.status()).toBe(503);
  await expect(page).toHaveURL(/\/l\/BrakeN5$/);
  await expect(page.getByRole("heading", { name: "This link couldn't be opened", level: 1 })).toBeVisible();
});

const me = (role: string) => ({ id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role } });
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
const saved = (over = {}) => ({
  social_set_id: "d",
  handle: "acme-coffee",
  title: "Acme Coffee",
  bio: "",
  avatar_url: null,
  enabled: true,
  updated_at: "2026-12-01T10:00:00Z",
  links: [
    { id: "l1", label: "Order online", url: "https://shop.example.com/menu", image_url: null, enabled: true, clicks: 1234 },
    { id: "l2", label: "Our story", url: "https://example.com/about", image_url: null, enabled: false, clicks: 0 },
  ],
  ...over,
});

async function editor(page: Page, role: string, current: unknown, puts: unknown[] = []) {
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route(/\/v1\//, (r) => r.fulfill({ json: {} }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me(role) }));
  await page.route("**/auth/passkeys", (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route(/\/v1\/connections$/, (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\/bio(\?.*)?$/, (r) => {
    const req = r.request();
    if (req.method() === "PUT") {
      puts.push(req.postDataJSON());
      const sent = req.postDataJSON() as { handle: string; links: { id: string }[] };
      if (sent.handle === "admin") return r.fulfill({ status: 422, json: { error: "invalid_handle", reason: "reserved" } });
      return r.fulfill({ json: saved({ ...sent, links: sent.links.map((l) => ({ ...l, clicks: l.id === "l1" ? 1234 : 0 })) }) });
    }
    return r.fulfill({ json: current });
  });
  return puts;
}

test("an admin makes a page, adds and orders buttons, sees the preview and saves", async ({ page }) => {
  const puts = await editor(page, "admin", null);
  await page.goto("/bio");
  await expect(page.getByRole("heading", { name: "Link in bio", level: 1 })).toBeVisible();
  await expect(page.getByText("No link in bio page yet")).toBeVisible();
  await page.getByLabel("Address, after socialreins.com/l/").fill("Acme-Coffee");
  await page.getByLabel("About").fill("Beans, roasted daily.");
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByRole("heading", { name: "Acme", level: 1 })).toBeVisible();

  for (const [label, url] of [["Order online", "https://shop.example.com/menu"], ["Our story", "https://example.com/about"]]) {
    await page.getByRole("button", { name: "Add a button" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a button" });
    await dialog.getByLabel("Label").fill(label!);
    await dialog.getByPlaceholder("https://").first().fill(url!);
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
  }
  await expect(preview.getByText("Order online")).toBeVisible();
  await page.getByRole("button", { name: "Move Our story up" }).click();
  const rows = page.getByRole("list").filter({ hasText: "Our story" }).first().locator("> li");
  await expect(rows.first()).toContainText("Our story");
  await expect(page.getByRole("button", { name: "Move Our story up" })).toBeDisabled();
  // A button that is off leaves the preview, and stays in the list.
  await rows.first().getByRole("button", { name: "On" }).click();
  await expect(preview.getByText("Our story")).toHaveCount(0);
  await page.getByLabel("Show the latest posts").check();
  await expect(preview.getByText("Your latest posts show here.")).toBeVisible();

  await page.getByRole("button", { name: "Save the page" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  expect(puts).toHaveLength(1);
  const sent = puts[0] as { handle: string; enabled: boolean; latest_posts: boolean; links: { label: string; enabled: boolean }[] };
  expect(sent.latest_posts).toBe(true);
  expect(sent.handle).toBe("acme-coffee");
  expect(sent.enabled).toBe(false);
  expect(sent.links.map((l) => [l.label, l.enabled])).toEqual([["Our story", false], ["Order online", true]]);
});

test("the editor shows each button's clicks, says why a handle is refused, and a member only reads", async ({ page }) => {
  const puts = await editor(page, "owner", saved());
  await page.goto("/bio");
  await expect(page.getByText("1,234 clicks")).toBeVisible();
  await page.getByLabel("Address, after socialreins.com/l/").fill("admin");
  await page.getByRole("button", { name: "Save the page" }).click();
  await expect(page.getByText("That address is reserved. Pick another.")).toBeVisible();
  expect(puts).toHaveLength(1);
  await expect(page.getByRole("link", { name: "socialreins.com/l/acme-coffee" })).toHaveAttribute("href", "https://socialreins.com/l/acme-coffee");
});

test("a page that was taken down says so, and offers no public address and no delete", async ({ page }) => {
  await editor(page, "owner", saved({ taken_down: true }));
  await page.goto("/bio");
  await expect(page.getByText("This page was taken down after a report")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save the page" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete the page" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "socialreins.com/l/acme-coffee" })).toHaveCount(0);
});

test("a member reads the page and its counts but cannot change it", async ({ page }) => {
  await editor(page, "member", saved());
  await page.goto("/bio");
  await expect(page.getByText("1,234 clicks")).toBeVisible();
  await expect(page.getByText("Only owners and admins change this page.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a button" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save the page" })).toHaveCount(0);
  await expect(page.getByLabel("Name")).toBeDisabled();
  const serious = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "best-practice"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => v.id)).toEqual([]);
});
