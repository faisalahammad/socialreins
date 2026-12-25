import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// The month the list asks for starts at local midnight: pin the zone so it is the same everywhere.
test.use({ timezoneId: "Europe/Berlin" });

const me = { id: "u-me", email: "me@example.com", name: "Mira", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
const alice = { id: "c1", provider: "bluesky", external_id: "did:plc:alice", handle: "alice.bsky.social", display_name: "Alice", avatar_url: null, token_expires_at: null, set_ids: ["d"], created_at: "2026-10-20T10:00:00Z" };
const metrics = (likes: number | null, comments: number | null, shares: number | null, views: number | null, fetched_at = "2026-11-10T10:00:00Z") => ({ likes, comments, shares, views, fetched_at });
const target = (extra: Record<string, unknown> = {}) => ({
  id: "tg1", social_account_id: "c1", status: "published", remote_id: "r1", remote_url: "https://bsky.app/profile/alice.bsky.social/post/1",
  error: null, published_at: "2026-11-08T08:00:00Z", parts: [], metrics: null, ...extra,
});
const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id, social_set_id: "d", platform: "bluesky", body: `Body of ${id}`, media: [], thread: [], status: "published",
  scheduled_at: "2026-11-08T08:00:00Z", published_at: "2026-11-08T08:00:00Z", error: null, created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", targets: [target()], lists: [], group_id: null, ...extra,
});
const zero = { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 };
const report = {
  supported: ["bluesky", "facebook", "instagram", "threads", "youtube"],
  totals: { posts: 4, likes: 1234, comments: 56, shares: 7, views: 8900 },
  by_platform: [
    { platform: "bluesky", posts: 2, likes: 1200, comments: 50, shares: 7, views: null, supported: true },
    { platform: "youtube", posts: 1, likes: 34, comments: 6, shares: null, views: 8900, supported: true },
    { platform: "linkedin", ...zero, posts: 1, supported: false },
  ],
  by_day: [
    { date: "2026-11-08", posts: 3, likes: 1200, comments: 50, shares: 7, views: 0 },
    { date: "2026-11-09", ...zero },
    { date: "2026-11-10", posts: 1, likes: 34, comments: 6, shares: 0, views: 8900 },
  ],
  top_posts: [
    post("p-top", { body: "The big launch", targets: [target({ metrics: metrics(1200, 50, 7, null) })] }),
    post("p-vid", { platform: "youtube", body: "Our video", targets: [target({ metrics: metrics(34, 6, null, 8900) })] }),
  ],
};

// A mock brain; `queries` holds every /v1/analytics request, in whatever order they came.
async function brain(page: Page, answer: unknown = report) {
  const queries: URLSearchParams[] = [];
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route("**/v1/connections", (r) => r.fulfill({ json: [alice] }));
  await page.route(/\/v1\/analytics(\?.*)?$/, (r) => {
    queries.push(new URL(r.request().url()).searchParams);
    return r.fulfill({ json: answer });
  });
  return queries;
}
const asked = (queries: URLSearchParams[], from: string) => queries.some((q) => q.get("from") === from && q.get("to") === "2026-11-10" && q.get("social_set_id") === "d");

test("the sidebar links to Analytics at the end of Publish", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => r.fulfill({ json: [] }));
  await page.goto("/posts");
  const links = page.getByRole("navigation", { name: "App" }).getByRole("link");
  await expect(links.nth(5)).toHaveText("Library");
  await expect(links.nth(6)).toHaveText("Analytics");
  await links.nth(6).click();
  await expect(page).toHaveURL("/t/acme22/analytics");
  await expect(page.getByRole("heading", { name: "Analytics", level: 1 })).toBeVisible();
  await expect(links.nth(6)).toHaveAttribute("aria-current", "page");
});

test("analytics shows totals, the chart with its table, networks and top posts", async ({ page }) => {
  const queries = await brain(page);
  await page.goto("/analytics");
  const totals = page.getByLabel("Totals");
  await expect(totals).toContainText("Posts4");
  await expect(totals).toContainText("Likes1.2K");
  await expect(totals).toContainText("Comments56");
  await expect(totals).toContainText("Shares7");
  await expect(totals).toContainText("Views8.9K");
  await expect.poll(() => asked(queries, "2026-10-12")).toBe(true);
  await expect(page.locator("[data-stats-note]")).toHaveText(
    "Stats come from Bluesky, Facebook, Instagram, Threads and YouTube. The other networks you post to are not available yet. Numbers refresh about every hour for two days after a post goes out, then twice a day, for 30 days.",
  );

  const days = page.getByRole("region", { name: "Engagement by day" });
  await expect(days.getByRole("img", { name: /Engagement by day, last 30 days/ })).toBeVisible();
  await expect(days.locator("svg rect")).toHaveCount(3);
  await expect(days).toContainText("The tallest bar is 1,257.");
  await days.getByText("Show as a table").click();
  const dayRows = days.getByRole("table", { name: "Engagement by day" }).getByRole("row");
  await expect(dayRows).toHaveCount(4);
  await expect(dayRows.nth(1).getByRole("cell")).toHaveText(["3", "1,200", "50", "7"]);
  await expect(dayRows.nth(2).getByRole("cell")).toHaveText(["0", "0", "0", "0"]);

  const networks = page.getByRole("region", { name: "By network" });
  await expect(networks.getByRole("row", { name: /Bluesky/ }).getByRole("cell")).toHaveText(["2", "1,200", "50", "7", /not given/]);
  await expect(networks.getByRole("row", { name: /YouTube/ }).getByRole("cell")).toHaveText(["1", "34", "6", /not given/, "8,900"]);
  await expect(networks.getByRole("row", { name: /LinkedIn/ }).getByRole("cell")).toHaveText(["1", "Not available yet"]);

  const top = page.getByRole("region", { name: "Top posts" }).getByRole("link");
  await expect(top).toHaveCount(2);
  await expect(top.nth(0)).toContainText("The big launch");
  await expect(top.nth(0)).toContainText("1.2K likes, 50 comments, 7 shares");
  await expect(top.nth(0)).toHaveAttribute("href", "/t/acme22/posts/p-top");
  await expect(top.nth(1)).toContainText("YouTube: Our video");
  await expect(top.nth(1)).toContainText("34 likes, 6 comments, 8.9K views");

  // On a phone the wide table scrolls inside its card, not the page.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(networks).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Download CSV saves the days, networks and top posts the page shows", async ({ page }) => {
  await brain(page);
  await page.goto("/analytics?range=7");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("socialreins-analytics-2026-11-04-to-2026-11-10.csv");
  const rows = readFileSync((await file.path())!, "utf8").split("\r\n");
  expect(rows[0]).toBe("date,posts,likes,comments,shares,views");
  expect(rows[1]).toBe("2026-11-08,3,1200,50,7,0");
  expect(rows).toContain("youtube,1,34,6,,8900");
  // A network without stats keeps its post count and nothing else.
  expect(rows).toContain("linkedin,1,,,,");
  expect(rows).toContain("The big launch,bluesky,2026-11-08T08:00:00Z,https://bsky.app/profile/alice.bsky.social/post/1,1200,50,7,");
});

// The same report from a team with short links: brain adds `clicks`, null where no post has a short link.
const clickReport = {
  ...report,
  totals: { ...report.totals, clicks: 1530 },
  by_platform: [{ ...report.by_platform[0]!, clicks: 1500 }, { ...report.by_platform[1]!, clicks: null }, { ...report.by_platform[2]!, clicks: 30 }],
  by_day: [{ ...report.by_day[0]!, clicks: 1530 }, { ...report.by_day[1]!, clicks: null }, { ...report.by_day[2]!, clicks: null }],
  top_posts: [{ ...report.top_posts[0]!, clicks: 1500 }, { ...report.top_posts[1]!, clicks: null }],
};

test("clicks on short links show in the totals, by network and on the top posts, and in the CSV", async ({ page }) => {
  await brain(page, clickReport);
  await page.goto("/analytics?range=7");
  const totals = page.getByLabel("Totals");
  await expect(totals).toContainText("Views8.9K");
  await expect(totals).toContainText("Clicks1.5K");
  const networks = page.getByRole("region", { name: "By network" });
  await expect(networks.getByRole("columnheader")).toHaveText(["Network", "Posts", "Likes", "Comments", "Shares", "Views", "Clicks"]);
  await expect(networks.getByRole("row", { name: /Bluesky/ }).getByRole("cell")).toHaveText(["2", "1,200", "50", "7", /not given/, "1,500"]);
  await expect(networks.getByRole("row", { name: /YouTube/ }).getByRole("cell")).toHaveText(["1", "34", "6", /not given/, "8,900", /no short links/]);
  // brain counts clicks itself, so a network without stats has them too.
  await expect(networks.getByRole("row", { name: /LinkedIn/ }).getByRole("cell")).toHaveText(["1", "Not available yet", "30"]);
  const top = page.getByRole("region", { name: "Top posts" }).getByRole("link");
  await expect(top.nth(0)).toContainText("1.2K likes, 50 comments, 7 shares, 1.5K clicks");
  await expect(top.nth(1)).toContainText("34 likes, 6 comments, 8.9K views");
  await expect(top.nth(1)).not.toContainText("click");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const rows = readFileSync((await (await download).path())!, "utf8").split("\r\n");
  expect(rows[0]).toBe("date,posts,likes,comments,shares,views,clicks");
  expect(rows[1]).toBe("2026-11-08,3,1200,50,7,0,1530");
  // No short link on a day or a network is an empty cell, never a 0.
  expect(rows[2]).toBe("2026-11-09,0,0,0,0,0,");
  expect(rows).toContain("network,posts,likes,comments,shares,views,clicks");
  expect(rows).toContain("youtube,1,34,6,,8900,");
  expect(rows).toContain("linkedin,1,,,,,30");
  expect(rows).toContain("The big launch,bluesky,2026-11-08T08:00:00Z,https://bsky.app/profile/alice.bsky.social/post/1,1200,50,7,,1500");

  // On a phone the wider table still scrolls inside its card, not the page.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(networks).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a team without short links sees no clicks anywhere, with the field absent or null", async ({ page }) => {
  const nulled = {
    ...report,
    totals: { ...report.totals, clicks: null },
    by_platform: report.by_platform.map((p) => ({ ...p, clicks: null })),
    by_day: report.by_day.map((d) => ({ ...d, clicks: null })),
    top_posts: report.top_posts.map((p) => ({ ...p, clicks: null })),
  };
  for (const answer of [report, nulled]) {
    await brain(page, answer);
    await page.goto("/analytics?range=7");
    await expect(page.getByLabel("Totals")).toContainText("Views8.9K");
    await expect(page.getByLabel("Totals").locator("dt")).toHaveText(["Posts", "Likes", "Comments", "Shares", "Views"]);
    const networks = page.getByRole("region", { name: "By network" });
    await expect(networks.getByRole("columnheader")).toHaveText(["Network", "Posts", "Likes", "Comments", "Shares", "Views"]);
    await expect(networks.getByRole("row", { name: /LinkedIn/ }).getByRole("cell")).toHaveText(["1", "Not available yet"]);
    await expect(page.getByRole("main")).not.toContainText(/clicks?/i);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download CSV" }).click();
    const text = readFileSync((await (await download).path())!, "utf8");
    expect(text.split("\r\n")[0]).toBe("date,posts,likes,comments,shares,views");
    expect(text).not.toContain("clicks");
  }
});

test("Print or save as PDF prints the report alone: no menu, top bar, chips or buttons", async ({ page }) => {
  await brain(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/analytics?range=7");
  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => void (window as unknown as { printed: number }).printed++;
  });
  await page.getByRole("button", { name: "Print or save as PDF" }).click();
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation", { name: "App" })).toBeHidden();
  await expect(page.getByRole("banner")).toBeHidden();
  await expect(page.getByRole("list", { name: "Range" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeHidden();
  // The range the chips showed is said in words, and the numbers are all there.
  await expect(page.locator("[data-print-range]")).toHaveText("The last 7 days, 2026-11-04 to 2026-11-10.");
  await expect(page.getByRole("heading", { name: "By network" })).toBeVisible();
  await expect(page.getByText("The big launch")).toBeVisible();
});

test("a page with nothing published offers no download", async ({ page }) => {
  await brain(page, { ...report, totals: zero, by_platform: [], top_posts: [] });
  await page.goto("/analytics");
  await expect(page.getByText(/No posts were published/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Download CSV" })).toHaveCount(0);
});

test("a range chip changes the address and what is asked", async ({ page }) => {
  const queries = await brain(page);
  await page.goto("/analytics");
  const chip = (days: number) => page.getByRole("list", { name: "Range" }).getByRole("link", { name: `${days} days` });
  await expect(chip(30)).toHaveAttribute("aria-current", "true");
  await chip(7).click();
  await expect(page).toHaveURL("/t/acme22/analytics?range=7");
  await expect(chip(7)).toHaveAttribute("aria-current", "true");
  await expect(chip(30)).not.toHaveAttribute("aria-current", "true");
  await expect.poll(() => asked(queries, "2026-11-04")).toBe(true);
  await expect(page.getByRole("img", { name: /last 7 days/ })).toBeVisible();

  await page.goto("/analytics?range=90");
  await expect(chip(90)).toHaveAttribute("aria-current", "true");
  await expect.poll(() => asked(queries, "2026-08-13")).toBe(true);
});

test("analytics says so when nothing was published, or brain fails", async ({ page }) => {
  await brain(page, { ...report, totals: zero, by_platform: [], by_day: [], top_posts: [] });
  await page.goto("/analytics?range=7");
  await expect(page.getByText("No posts were published in the last 7 days.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Write a post" })).toHaveAttribute("href", "/t/acme22/posts/new");
  await expect(page.getByLabel("Totals")).toHaveCount(0);

  await page.route(/\/v1\/analytics(\?.*)?$/, (r) => r.fulfill({ status: 422, json: { error: "invalid_range" } }));
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "The analytics couldn't be loaded. That range isn't valid." })).toBeVisible();
});

test("a published post shows each account's numbers and refreshes them", async ({ page }) => {
  await brain(page);
  const first = post("p1", { targets: [target({ metrics: metrics(12, 1, 0, null, "2026-11-10T11:55:00Z") })] });
  await page.route("**/v1/posts/p1", (r) => r.fulfill({ json: first }));
  await page.route("**/v1/posts/p1/page", (r) => r.fulfill({ json: { enabled: false, details: "", code: null, live: false } }));
  let refuse = false;
  const calls: string[] = [];
  await page.route("**/v1/posts/p1/metrics/refresh", (r) => {
    calls.push(r.request().method());
    if (refuse) return r.fulfill({ status: 429, json: { error: "refreshed_recently" } });
    return r.fulfill({ json: { ...first, targets: [target({ metrics: metrics(1500, 2, 3, null, "2026-11-10T12:00:00Z") })] } });
  });
  await page.goto("/posts/p1");
  const stats = page.locator("[data-stats]");
  await expect(stats).toHaveText("12 likes, 1 comment, 0 shares, as of 5 minutes ago.");
  await page.getByRole("button", { name: "Refresh stats" }).click();
  await expect(stats).toHaveText("1.5K likes, 2 comments, 3 shares, as of now.");
  await expect(page.getByRole("status").filter({ hasText: "The stats are up to date." })).toBeVisible();
  expect(calls).toEqual(["POST"]);

  refuse = true;
  await page.getByRole("button", { name: "Refresh stats" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The stats were refreshed less than a minute ago. Wait a minute, then try again." })).toBeVisible();
  await expect(stats).toHaveText("1.5K likes, 2 comments, 3 shares, as of now.");
});

test("a post whose network refused its stats says so, and a refresh does not call them up to date", async ({ page }) => {
  await brain(page);
  const refused = (extra: Record<string, unknown>) => post("p4", { targets: [target({ stats_error: "denied", ...extra })] });
  await page.route("**/v1/posts/p4/page", (r) => r.fulfill({ json: { enabled: false, details: "", code: null, live: false } }));
  await page.route("**/v1/posts/p4", (r) => r.fulfill({ json: refused({}) }));
  await page.route("**/v1/posts/p4/metrics/refresh", (r) => r.fulfill({ json: refused({ metrics: metrics(12, 1, 0, null) }) }));
  await page.goto("/posts/p4");
  const stats = page.locator("[data-stats]");
  await expect(stats).toHaveText("Bluesky did not allow these stats. Reconnecting the account may fix it. Open Accounts");
  await expect(stats.getByRole("link", { name: "Open Accounts" })).toHaveAttribute("href", /\/connections$/);
  await page.getByRole("button", { name: "Refresh stats" }).click();
  await expect(stats).toContainText("Last read: 12 likes, 1 comment, 0 shares. Bluesky did not allow these stats.");
  await expect(page.getByText("The stats are up to date.")).toHaveCount(0);
});

test("a post on a network without stats says so, and one not read yet has no numbers", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/posts/*/page", (r) => r.fulfill({ json: { enabled: false, details: "", code: null, live: false } }));
  await page.route("**/v1/posts/p2", (r) => r.fulfill({ json: post("p2", { platform: "linkedin" }) }));
  await page.route("**/v1/posts/p3", (r) => r.fulfill({ json: post("p3") }));
  await page.goto("/posts/p2");
  await expect(page.locator("[data-stats]")).toHaveText("Stats are not available for LinkedIn yet.");
  await expect(page.getByRole("button", { name: "Refresh stats" })).toHaveCount(0);
  await page.goto("/posts/p3");
  await expect(page.locator("[data-stats]")).toHaveText("No stats read yet.");
  await expect(page.getByRole("button", { name: "Refresh stats" })).toBeVisible();
});

test("a published row of the posts list shows its likes and comments", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => {
    const q = new URL(r.request().url()).searchParams;
    if (q.get("status") === "draft" || !q.get("from")?.startsWith("2026-10-30")) return r.fulfill({ json: [] });
    return r.fulfill({
      json: [
        post("p-a", { body: "With numbers", group_id: "g1", targets: [target({ metrics: metrics(1200, 4, 1, null) })] }),
        post("p-b", { body: "With numbers", group_id: "g1", platform: "youtube", targets: [target({ id: "tg2", metrics: metrics(34, 1, null, 900) })] }),
        post("p-c", { body: "Not read yet", scheduled_at: "2026-11-07T08:00:00Z", published_at: "2026-11-07T08:00:00Z" }),
      ],
    });
  });
  await page.goto("/posts");
  // Earlier days of the month are folded.
  await page.getByText("Earlier this month (2 posts)").click();
  // The last match is the row itself, inside its day's item.
  const row = (text: string) => page.getByRole("listitem").filter({ hasText: text }).last();
  await expect(row("With numbers").locator("[data-row-stats]")).toHaveText("1.2K likes, 5 comments");
  await expect(row("Not read yet")).toBeVisible();
  await expect(row("Not read yet").locator("[data-row-stats]")).toHaveCount(0);
});

const week = {
  platform: "bluesky", tz: "Asia/Dhaka", posts: 24, from: "2026-07-01", to: "2026-11-05", min_posts: 20, reason: null,
  suggestions: [{ weekday: 4, hour: 18, posts: 4, median: 12.5 }],
  grid: [{ weekday: 1, hour: 9, posts: 19, median: 2 }, { weekday: 4, hour: 18, posts: 4, median: 12.5 }, { weekday: 7, hour: 23, posts: 1, median: 900 }],
};

test("the best times grid colours the week, marks thin hours and follows the network", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/social-sets/d/queue", (r) => r.fulfill({ json: { time_zone: "Asia/Dhaka", slots: [{ weekday: 1, time: "09:00" }] } }));
  const asked: string[] = [];
  await page.route(/\/v1\/analytics\/best-times/, (r) => {
    const q = new URL(r.request().url()).searchParams;
    asked.push(`${q.get("platform")} ${q.get("tz")} ${q.get("grid")}`);
    return r.fulfill({ json: q.get("platform") === "youtube" ? { ...week, platform: "youtube", posts: 1, suggestions: [], reason: "too_few_posts" } : week });
  });
  await page.goto("/analytics");
  const card = page.getByRole("region", { name: "Best times to post" });
  await expect(card).toContainText("Bluesky: Thursday 6 PM. 24 posts, Asia/Dhaka time.");
  await expect(card.getByRole("img", { name: /Best times to post on Bluesky/ })).toBeVisible();
  await expect(card.locator("[data-slot=best]")).toHaveCount(1);
  await expect(card.locator("[data-slot=known]")).toHaveCount(1);
  // One post with 900 likes is no best time: it has no colour, and does not pale the others.
  await expect(card.locator("[data-slot=thin]")).toHaveCount(1);
  await expect(card.locator("[data-slot=best] rect")).toHaveAttribute("fill-opacity", "1");
  await card.getByText("Show as a table").click();
  await expect(card.getByRole("row", { name: /Thursday 6 PM/ }).getByRole("cell")).toHaveText(["4", "12.5"]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: test.info().outputPath("best-times-phone.png") });
  await page.setViewportSize({ width: 1280, height: 900 });
  await card.screenshot({ path: test.info().outputPath("best-times-wide.png") });

  await card.getByRole("button", { name: "YouTube" }).click();
  await expect(card).toContainText("YouTube: not enough posts yet. It needs 20 with numbers, and there is 1.");
  await expect(card.getByRole("img")).toHaveCount(0);
  expect([...new Set(asked)]).toEqual(["bluesky Asia/Dhaka true", "youtube Asia/Dhaka true"]);
});
