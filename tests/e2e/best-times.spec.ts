import { expect, test, type Page } from "@playwright/test";

// Best time to post in the composer's schedule picker: from the set's own past posts, in the picker's zone.
test.use({ timezoneId: "Europe/Berlin" });

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "member" } };
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1", "c2"], account_count: 2, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
const account = (id: string, provider: string) => ({ id, provider, external_id: id, handle: null, display_name: id, avatar_url: null, token_expires_at: null, set_ids: ["d"], created_at: "2026-10-20T10:00:00Z" });
const answer = (extra: Record<string, unknown>) => ({ platform: "bluesky", tz: "Europe/Berlin", posts: 7, from: null, to: null, min_posts: 20, suggestions: [], reason: null, ...extra });

// A mock brain; `best` is what GET /v1/analytics/best-times answers, and `asked` collects the URLs asked.
async function brain(page: Page, best: { status?: number; json: unknown }, accounts = [account("c1", "bluesky"), account("c2", "linkedin")], now = "2026-11-10T12:00:00Z") {
  const asked: URL[] = [];
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route("**/v1/connections", (r) => r.fulfill({ json: accounts }));
  await page.route(/\/v1\/labels$/, (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\/analytics\/best-times/, (r) => {
    asked.push(new URL(r.request().url()));
    return r.fulfill({ status: best.status ?? 200, json: best.json });
  });
  return asked;
}

test("a suggestion fills the time in the picker's zone, and a network with no numbers says so", async ({ page }) => {
  const slot = { weekday: 4, hour: 18, posts: 4, median: 12.5 };
  const asked = await brain(page, { json: answer({ posts: 34, from: "2026-09-03", to: "2026-11-05", suggestions: [slot] }) });
  await page.goto("/posts/new");
  const box = page.getByRole("group", { name: "Best times to post" });
  await expect(box.getByRole("button", { name: "Thursday 6 PM, 4 posts, median 12.5" })).toBeVisible();
  await expect(box).toContainText("Based on 34 of your posts, Sep 3, 2026 to Nov 5, 2026");
  await expect(box).toContainText("Past results, not a promise");
  await expect(box).toContainText("No suggestion for LinkedIn");
  expect(asked.map((u) => [u.searchParams.get("platform"), u.searchParams.get("tz"), u.searchParams.get("social_set_id")])).toEqual([["bluesky", "Europe/Berlin", "d"]]);
  await box.getByRole("button", { name: "Thursday 6 PM" }).click();
  // Tuesday 10 Nov 2026 at 13:00 in Berlin: the next Thursday is the 12th.
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-11-12T18:00");
  await expect(box.getByRole("button", { name: /Thursday 6 PM/ })).toHaveAttribute("aria-pressed", "true");
  // Typing another time lets the chip go.
  await page.getByLabel("Publish at").fill("2026-11-13T09:00");
  await expect(box.getByRole("button", { name: /Thursday 6 PM/ })).toHaveAttribute("aria-pressed", "false");
});

test("an hour the clocks skip is moved to the first one after, and the picker says so", async ({ page }) => {
  // Berlin, Sunday 28 March 2027: 02:00 does not exist.
  await brain(page, { json: answer({ posts: 34, suggestions: [{ weekday: 7, hour: 2, posts: 3, median: 9 }] }) }, [account("c1", "bluesky")], "2027-03-25T12:00:00Z");
  await page.goto("/posts/new");
  await page.getByRole("button", { name: /Sunday 2 AM/ }).click();
  await expect(page.getByLabel("Publish at")).toHaveValue("2027-03-28T03:00");
  await expect(page.locator("#post-at-note")).toContainText("02:00 does not exist that day");
});

test("a set in a zone far ahead of UTC keeps brain's dates as they are", async ({ page }) => {
  await brain(page, { json: answer({ posts: 34, from: "2026-09-03", to: "2026-11-05", tz: "Pacific/Auckland", suggestions: [] , reason: "no_clear_time" }) }, [account("c1", "bluesky")]);
  await page.route(/\/queue$/, (r) => r.fulfill({ json: { time_zone: "Pacific/Auckland", slots: [], next: [] } }));
  await page.goto("/posts/new");
  await expect(page.getByRole("group", { name: "Best times to post" })).toContainText("Sep 3, 2026 to Nov 5, 2026");
});

test("with too few posts no time is suggested and the count is said", async ({ page }) => {
  await brain(page, { json: answer({ reason: "too_few_posts", posts: 7 }) }, [account("c1", "bluesky")]);
  await page.goto("/posts/new");
  const box = page.getByRole("group", { name: "Best times to post" });
  await expect(box).toContainText("Bluesky: no suggestion yet. It needs 20 of your posts with numbers, and there are 7.");
  await expect(box.getByRole("button")).toHaveCount(0);
});

test("a failed read says so and the picker still works", async ({ page }) => {
  await brain(page, { status: 500, json: { error: "internal" } }, [account("c1", "bluesky")]);
  await page.goto("/posts/new");
  await expect(page.getByRole("group", { name: "Best times to post" })).toContainText("Bluesky: best times could not be read.");
  await page.getByLabel("Publish at").fill("2026-11-20T09:30");
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-11-20T09:30");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("a suggestion is thumb-sized and the page does not scroll sideways", async ({ page }) => {
    await brain(page, { json: answer({ posts: 34, from: "2026-09-03", to: "2026-11-05", suggestions: [{ weekday: 4, hour: 18, posts: 4, median: 12.5 }] }) });
    await page.goto("/posts/new");
    await page.getByRole("button", { name: "Schedule", exact: true }).first().click();
    const b = (await page.getByRole("button", { name: "Thursday 6 PM" }).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth)).toBeLessThanOrEqual(1);
  });
});
