import { expect, test, type Page } from "@playwright/test";

// Home says "Today" and "Good afternoon" by the local clock: pin the zone so it reads the same everywhere.
test.use({ timezoneId: "Europe/Berlin" });

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
const post = (id: string, extra: Record<string, unknown>) => ({
  id, social_set_id: "d", platform: "bluesky", body: `Body of ${id}`, media: [], thread: [], status: "draft",
  scheduled_at: null, published_at: null, error: null, created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", targets: [], lists: [], group_id: null, ...extra,
});
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
// One of the numbers under Performance (Engagement, Published, Scheduled).
const strip = (page: Page, label: string) => page.getByRole("region", { name: "Performance" }).getByRole("list", { name: "Numbers" }).getByRole("link", { name: new RegExp(` ${label} `) });
// A 1x1 picture, so a thumbnail that is asked for through brain's image proxy loads.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
// What brain's analytics answers for the window that starts on `from`: the week of the 4th (this one) or the week before it.
const reportFor = (from: string | null, now: object, before: object) => (from === "2026-11-04" || from === "2026-10-12" ? now : before);

// A mock brain at 13:00 in Berlin on Tuesday 10 November, with `posts` in the set "d". Everything else answers an empty list.
async function brain(page: Page, posts: unknown[] = []) {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => {
    localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now()));
    localStorage.setItem("current-set:t1", "d");
  });
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => r.fulfill({ json: posts }));
}

test("home greets, and shows what failed, what waits in the inbox, what is next and a few counts for the current set", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "2026-10-01T10:00:00Z", deleted_at: null }] }));
  await page.route("**/v1/connections", (r) =>
    r.fulfill({ json: [{ id: "c1", provider: "bluesky", external_id: "did:plc:a", handle: "acme.bsky.social", display_name: "Acme", avatar_url: null, token_expires_at: null, set_ids: ["d"], created_at: "2026-10-20T10:00:00Z" }] }),
  );
  const queries: URLSearchParams[] = [];
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => {
    const q = new URL(r.request().url()).searchParams;
    queries.push(q);
    return r.fulfill({
      json: [
        post("p-soon", { status: "scheduled", scheduled_at: "2026-11-12T09:00:00Z", body: "Launch day" }),
        post("p-later", { status: "scheduled", scheduled_at: "2026-11-30T09:00:00Z", body: "Month end" }),
        post("p-pub", { status: "published", scheduled_at: "2026-11-08T09:00:00Z", published_at: "2026-11-08T09:00:00Z", body: "Hello" }),
        post("p-fail", { status: "failed", scheduled_at: "2026-11-09T09:00:00Z", error: "Bluesky refused the image", body: "Broken" }),
        post("p-old-fail", { status: "failed", scheduled_at: "2026-11-01T09:00:00Z", error: "An old failure", body: "Old" }),
      ],
    });
  });
  await page.route("**/v1/inboxes", (r) => r.fulfill({ json: [{ id: "all", name: "All", is_all: true, open_count: 9, open_dm_count: 2, open_comment_count: 7, filters: { account_ids: [], kinds: [], platforms: [], keywords: [], unanswered: false }, created_at: "", updated_at: "" }] }));
  // Home reads the counts only: it never asks for a page of inbox items.
  let itemCalls = 0;
  await page.route(/\/v1\/inboxes\/all\/items/, (r) => {
    itemCalls += 1;
    return r.fulfill({ json: { items: [], next_cursor: null } });
  });
  await page.route("**/v1/automations", (r) => r.fulfill({ json: [{ id: "a1", name: "Guide", active: true, runs: { count: 3, last_at: null } }, { id: "a2", name: "Off", active: false, runs: { count: 9, last_at: null } }] }));

  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  // 12:00 UTC is 13:00 in Berlin.
  await expect(page.getByRole("heading", { name: "Good afternoon, Me", level: 2 })).toBeVisible();
  await expect(page.getByText("Tuesday, November 10")).toBeVisible();
  await expect(page.getByRole("link", { name: "New post" })).toHaveAttribute("href", "/t/acme22/posts/new");
  // One action: the CSV upload lives on the Posts page.
  await expect(page.getByRole("link", { name: "Upload CSV" })).toHaveCount(0);
  await expect(strip(page, "Scheduled")).toContainText("1");
  await expect(strip(page, "Scheduled")).toHaveAttribute("href", "/t/acme22/calendar");

  // The next posts under their days, however far off.
  const next = page.getByRole("region", { name: "Going out next" });
  await expect(next.getByRole("link", { name: /Launch day/ })).toHaveAttribute("href", "/t/acme22/posts/p-soon");
  await expect(next.getByRole("listitem")).toHaveCount(2);
  await expect(next.getByRole("listitem").nth(1)).toContainText("Month end");
  await expect(next.getByRole("link", { name: "Open calendar" })).toHaveAttribute("href", "/t/acme22/calendar");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention).toContainText("Bluesky refused the image");
  // One failed post links straight to it.
  await expect(attention.getByRole("link", { name: /1 post failed on Bluesky/ })).toHaveAttribute("href", "/t/acme22/posts/p-fail");
  // Failures older than a week drop off Home.
  await expect(attention).not.toContainText("An old failure");
  // What waits for an answer is one line each, from the counts of "All inboxes".
  await expect(attention.getByRole("link", { name: /2 open messages/ })).toHaveAttribute("href", "/t/acme22/inbox");
  await expect(attention.getByRole("link", { name: /7 open comments/ })).toHaveAttribute("href", "/t/acme22/comments");
  expect(itemCalls).toBe(0);
  // The lists that live on their own pages are not on Home.
  for (const name of ["Recently published", "Inbox", "Comments", "Top post this week", "Automations"]) await expect(page.getByRole("region", { name })).toHaveCount(0);
  // The sections of the page, each its own region.
  for (const name of ["Needs attention", "Performance", "Going out next", "Accounts", "Best post this week"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();

  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "All sets" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "All sets" }).click();
  await expect.poll(() => queries.some((q) => q.get("social_set_id") === "d")).toBe(true);
  // The posts read a week back (the clock is 2026-11-10T12:00Z); the checklist asks for one published post.
  expect(queries.some((q) => q.get("from") === "2026-11-03T12:00:00.000Z" && q.get("to") === "2026-12-10T12:00:00.000Z" && !q.has("status"))).toBe(true);
  expect(queries.some((q) => q.get("status") === "published" && q.get("order") === "desc" && q.get("limit") === "1")).toBe(true);
});

test("a section that fails to load says so with Retry while the others render", async ({ page }) => {
  await brain(page);
  let down = true;
  await page.route(/\/v1\/posts(\?.*)?$/, (r) =>
    down ? r.fulfill({ status: 500 }) : r.fulfill({ json: [post("p-today", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z", body: "Back again" })] }),
  );
  await page.goto("/home");
  const next = page.getByRole("region", { name: "Going out next" });
  await expect(next.getByRole("alert")).toContainText("couldn't be loaded");
  await expect(page.getByRole("region", { name: "Needs attention" })).toHaveCount(0);
  // Nobody knows whether anything failed, so Home does not claim all is clear.
  await expect(page.getByText("All clear.")).toHaveCount(0);
  await expect(strip(page, "Scheduled")).toContainText("-");
  // The stats have their own call and are fine.
  await expect(strip(page, "Engagement")).toContainText("0");

  down = false;
  await next.getByRole("button", { name: "Retry the next posts" }).click();
  await expect(next.getByRole("link", { name: /Back again/ })).toBeVisible();
  await expect(next.getByRole("alert")).toHaveCount(0);
  await expect(strip(page, "Scheduled")).toContainText("1");
  await expect(page.getByText("All clear. Nothing needs your attention.")).toBeVisible();
});

test("the inbox counts failing says so with Retry, and Home does not claim all is clear", async ({ page }) => {
  await brain(page);
  let down = true;
  await page.route("**/v1/inboxes", (r) => (down ? r.fulfill({ status: 500 }) : r.fulfill({ json: [] })));
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("alert")).toContainText("The inbox counts couldn't be loaded.");
  await expect(page.getByText("All clear.")).toHaveCount(0);
  down = false;
  await attention.getByRole("button", { name: "Retry the inbox counts" }).click();
  await expect(page.getByText("All clear. Nothing needs your attention.")).toBeVisible();
});

test("the same failure on one network is one row with a count, the reason once and a link to the list", async ({ page }) => {
  const failed = (id: string, hour: string, extra: Record<string, unknown> = {}) =>
    post(id, { platform: "tiktok", status: "failed", scheduled_at: `2026-11-09T${hour}:00:00Z`, error: "TikTok refused the video", body: `Clip ${id}`, ...extra });
  await brain(page, [failed("f1", "08"), failed("f2", "09"), failed("f3", "10"), failed("f4", "11", { platform: "bluesky", error: "Bluesky refused the image" })]);
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("listitem")).toHaveCount(2);
  const tiktok = attention.getByRole("listitem").filter({ hasText: "3 posts failed on TikTok" });
  await expect(attention.getByText("TikTok refused the video")).toHaveCount(1);
  await expect(tiktok.getByRole("link", { name: /View failed posts on TikTok/ })).toHaveAttribute("href", "/t/acme22/posts?status=failed&network=tiktok");
  await expect(attention.getByText("1 post failed on Bluesky")).toBeVisible();
  await expect(attention.getByRole("link", { name: /1 post failed on Bluesky/ })).toHaveAttribute("href", "/t/acme22/posts/f4");
  await expect(page.getByText("All clear.")).toHaveCount(0);
});

const metrics = (likes: number, comments: number) => ({ likes, comments, shares: 0, views: null, fetched_at: "2026-11-10T10:00:00Z" });
const sent = (id: string, day: string, extra: Record<string, unknown> = {}) =>
  post(id, { status: "published", scheduled_at: `2026-11-${day}T09:00:00Z`, published_at: `2026-11-${day}T09:00:00Z`, ...extra });
// Two posts in the next week (one goes to two networks), three out in the last week and one before it.
const week = [
  post("s-b", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z", body: "Launch day", group_id: "g1" }),
  post("s-x", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z", body: "Launch day", group_id: "g1", platform: "x" }),
  post("s-2", { status: "scheduled", scheduled_at: "2026-11-11T08:00:00Z", body: "Morning tip" }),
  post("s-far", { status: "scheduled", scheduled_at: "2026-11-25T08:00:00Z", body: "Far away" }),
  sent("p-1", "09", { body: "With numbers", targets: [{ id: "tg1", social_account_id: "c1", status: "published", remote_id: "r", remote_url: null, error: null, published_at: "2026-11-09T09:00:00Z", parts: [], metrics: metrics(12, 1) }] }),
  sent("p-2", "08"),
  sent("p-3", "05"),
  sent("p-old", "01"),
];

const analyticsNow = {
  supported: ["bluesky", "facebook", "instagram", "youtube"],
  totals: { posts: 3, likes: 1234, comments: 56, shares: 7, views: 8900 },
  by_platform: [],
  by_day: [
    { date: "2026-11-08", posts: 1, likes: 1200, comments: 50, shares: 7, views: 0 },
    { date: "2026-11-09", posts: 1, likes: 34, comments: 6, shares: 0, views: 8900 },
  ],
  top_posts: [
    sent("p-small", "09", { body: "A smaller one", targets: [{ id: "tg1", social_account_id: "c1", status: "published", remote_id: "r", remote_url: null, error: null, published_at: "2026-11-09T09:00:00Z", parts: [], metrics: metrics(12, 1) }] }),
    sent("p-top", "08", { body: "The big launch", platform: "instagram", targets: [{ id: "tg2", social_account_id: "c1", status: "published", remote_id: "r", remote_url: null, error: null, published_at: "2026-11-08T09:00:00Z", parts: [], metrics: { ...metrics(1200, 50), shares: 7 } }] }),
  ],
};
// The 7 days before: 1000 likes, comments and shares in all, from 2 posts.
const analyticsBefore = { ...analyticsNow, totals: { posts: 2, likes: 900, comments: 80, shares: 20, views: 0 }, by_day: [{ date: "2026-10-30", posts: 2, likes: 900, comments: 80, shares: 20, views: 0 }], top_posts: [] };

// brain's analytics, by the window asked for. `asked` collects the questions.
async function analytics(page: Page, now: object = analyticsNow, before: object = analyticsBefore) {
  const asked: URLSearchParams[] = [];
  await page.route(/\/v1\/analytics(\?.*)?$/, (r) => {
    const q = new URL(r.request().url()).searchParams;
    asked.push(q);
    return r.fulfill({ json: reportFor(q.get("from"), now, before) });
  });
  return asked;
}

test("Performance shows the last 7 days against the 7 before, each number linking to its page", async ({ page }) => {
  await brain(page, week);
  const asked = await analytics(page);
  await page.route("**/v1/inboxes", (r) => r.fulfill({ json: [{ id: "all", name: "All", is_all: true, open_count: 12, open_dm_count: 5, open_comment_count: 7, filters: { account_ids: [], kinds: [], platforms: [], keywords: [], unanswered: false }, created_at: "", updated_at: "" }] }));
  await page.route(/\/v1\/inboxes\/all\/items/, (r) => r.fulfill({ json: { items: [], next_cursor: null } }));
  await page.goto("/home");

  const performance = page.getByRole("region", { name: "Performance" });
  await expect(strip(page, "Scheduled")).toContainText("2");
  // 3 posts against 2 before.
  await expect(strip(page, "Published")).toContainText("3");
  await expect(strip(page, "Published")).toContainText("\u2191 50%");
  await expect(strip(page, "Published")).toHaveAttribute("href", "/t/acme22/posts?status=published");
  // 1234 likes, 56 comments and 7 shares (1297) against 1000 before.
  const engagement = strip(page, "Engagement");
  await expect(engagement).toContainText("1.3K");
  await expect(engagement).toContainText("\u2191 30%");
  await expect(engagement).toContainText("Up 30% on the previous 7 days");
  await expect(engagement).toHaveAttribute("href", "/t/acme22/analytics?range=7");
  await expect(engagement).toHaveAttribute("title", "Stats cover Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube");
  await expect(performance.getByText("Stats cover Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube.")).toBeVisible();
  // Three numbers: what is open in the inbox is under Needs attention.
  await expect(performance.getByRole("list", { name: "Numbers" }).getByRole("listitem")).toHaveCount(3);
  // The Inbox lists DMs: 5 of the 12 open items.
  await expect(page.getByRole("region", { name: "Needs attention" }).getByRole("link", { name: /5 open messages/ })).toBeVisible();
  // The last 7 days and the 7 before them, both for the picked set.
  await expect.poll(() => asked.length).toBe(2);
  expect(asked.some((q) => q.get("from") === "2026-11-04" && q.get("to") === "2026-11-10" && q.get("social_set_id") === "d")).toBe(true);
  expect(asked.some((q) => q.get("from") === "2026-10-28" && q.get("to") === "2026-11-03" && q.get("social_set_id") === "d")).toBe(true);
  await expect(page.getByText("All clear.")).toHaveCount(0);
});

test("the chart has a text summary, a label and the same numbers as a table", async ({ page }) => {
  await brain(page, week);
  await analytics(page);
  await page.goto("/home");
  const performance = page.getByRole("region", { name: "Performance" });
  await expect(performance.getByText("Engagement 1.3K in the last 7 days, up 30% on the previous 7 days. 3 posts published, up 50%.")).toBeVisible();
  await expect(performance.getByRole("img", { name: /^Engagement by day, last 7 days, with the previous period dashed/ })).toBeVisible();
  await expect(performance.getByRole("img", { name: "Posts published each day" })).toBeVisible();
  // The table is closed until it is asked for, and then has one row per day and the previous period beside it.
  await performance.getByText("Show as a table").click();
  const table = performance.getByRole("table", { name: "Engagement and published posts by day" });
  await expect(table.getByRole("row")).toHaveCount(8);
  // Each day beside the same day of the week before: nothing on Nov 8's counterpart, 1,000 on Nov 6's.
  await expect(table.getByRole("row", { name: /Nov 8 1,257 0 1/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Nov 6 0 1,000 0/ })).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Day", "Engagement", "Previous period", "Posts"]);
});

test("the range switch shows 30 days against the 30 before, and goes back", async ({ page }) => {
  await brain(page, week);
  const asked = await analytics(page);
  await page.goto("/home");
  const performance = page.getByRole("region", { name: "Performance" });
  const seven = performance.getByRole("button", { name: "7 days" });
  const thirty = performance.getByRole("button", { name: "30 days" });
  await expect(seven).toHaveAttribute("aria-pressed", "true");
  await expect(thirty).toHaveAttribute("aria-pressed", "false");
  await expect(strip(page, "Engagement")).toContainText("last 7 days");

  await thirty.click();
  await expect(thirty).toHaveAttribute("aria-pressed", "true");
  await expect(strip(page, "Engagement")).toContainText("last 30 days");
  await expect(strip(page, "Engagement")).toHaveAttribute("href", "/t/acme22/analytics?range=30");
  await expect(performance.getByText(/in the last 30 days, .* on the previous 30 days\./)).toBeVisible();
  // The 30 days ending today, and the 30 before them (2026-10-12 to 11-10, and 09-12 to 10-11).
  await expect.poll(() => asked.some((q) => q.get("from") === "2026-10-12" && q.get("to") === "2026-11-10")).toBe(true);
  expect(asked.some((q) => q.get("from") === "2026-09-12" && q.get("to") === "2026-10-11")).toBe(true);
  // Scheduled is always the next 7 days.
  await expect(strip(page, "Scheduled")).toContainText("next 7 days");

  await seven.click();
  await expect(strip(page, "Engagement")).toContainText("last 7 days");
  await expect(seven).toHaveAttribute("aria-pressed", "true");
});

test("the numbers failing says so with Retry while the other sections render, and the comparison failing leaves the numbers", async ({ page }) => {
  await brain(page, week);
  let down = true;
  let beforeDown = true;
  await page.route(/\/v1\/analytics(\?.*)?$/, (r) => {
    const from = new URL(r.request().url()).searchParams.get("from");
    if (down && from === "2026-11-04") return r.fulfill({ status: 500 });
    if (beforeDown && from === "2026-10-28") return r.fulfill({ status: 500 });
    return r.fulfill({ json: reportFor(from, analyticsNow, analyticsBefore) });
  });
  await page.goto("/home");
  const performance = page.getByRole("region", { name: "Performance" });
  await expect(performance.getByRole("alert").first()).toContainText("The numbers couldn't be loaded.");
  await expect(strip(page, "Engagement")).toContainText("-");
  // Everything else is there.
  await expect(page.getByRole("region", { name: "Going out next" }).getByRole("link", { name: /Morning tip/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Best post this week" }).getByRole("alert")).toContainText("The best post couldn't be loaded.");

  down = false;
  await performance.getByRole("button", { name: "Retry the numbers" }).click();
  await expect(strip(page, "Engagement")).toContainText("1.3K");
  // The 7 days before are still down: the numbers stay, with no percent, and a way to try again.
  await expect(performance.getByRole("alert")).toContainText("The previous 7 days couldn't be loaded");
  await expect(strip(page, "Engagement")).not.toContainText("\u2191");
  await expect(page.getByRole("region", { name: "Best post this week" })).toContainText("The big launch");
  beforeDown = false;
  await performance.getByRole("button", { name: "Retry the comparison" }).click();
  await expect(strip(page, "Engagement")).toContainText("\u2191 30%");
  await expect(performance.getByRole("alert")).toHaveCount(0);
});

test("a period with nothing published says so instead of drawing a flat chart", async ({ page }) => {
  await brain(page);
  const empty = { ...analyticsNow, totals: { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 }, by_day: [], top_posts: [] };
  await analytics(page, empty, empty);
  await page.goto("/home");
  const performance = page.getByRole("region", { name: "Performance" });
  await expect(performance).toContainText("Nothing was published in the last 7 days.");
  await expect(performance.getByRole("link", { name: "Write a post" })).toHaveAttribute("href", "/t/acme22/posts/new");
  await expect(performance.getByRole("img")).toHaveCount(0);
  await expect(strip(page, "Engagement")).toContainText("No change");
  await expect(page.getByRole("region", { name: "Best post this week" })).toContainText("No post of the last 7 days has numbers yet.");
});

test("a previous period with nothing in it is not a percent", async ({ page }) => {
  await brain(page);
  const empty = { ...analyticsNow, totals: { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 }, by_day: [], top_posts: [] };
  await analytics(page, analyticsNow, empty);
  await page.goto("/home");
  await expect(strip(page, "Engagement")).toContainText("New");
  await expect(strip(page, "Engagement")).toContainText("Nothing in the previous 7 days to compare with");
});

test("the best post of the week is the one with the most engagement, with its network and numbers", async ({ page }) => {
  await brain(page);
  await analytics(page);
  await page.goto("/home");
  const best = page.getByRole("region", { name: "Best post this week" });
  const link = best.getByRole("link");
  await expect(link).toContainText("The big launch");
  await expect(link).toContainText("Instagram");
  await expect(link).toContainText("1.3K");
  await expect(link).toContainText("1.2K likes, 50 comments, 7 shares");
  await expect(link).toHaveAttribute("href", "/t/acme22/posts/p-top");
});

const upcomingAt = (n: number, extra: Record<string, unknown> = {}) =>
  post(`u${n}`, { status: "scheduled", scheduled_at: `2026-11-${String(11 + Math.floor(n / 3)).padStart(2, "0")}T0${n % 9}:00:00Z`, body: `Later ${n}`, ...extra });

test("up to eight posts sit under their days, a post on several networks is one card, and the rest are on the calendar", async ({ page }) => {
  await brain(page, [...week, ...[2, 3, 4, 5, 6, 7, 8].map((n) => upcomingAt(n))]);
  await page.goto("/home");
  const next = page.getByRole("region", { name: "Going out next" });
  await expect(next.getByRole("heading", { level: 3 }).first()).toHaveText("Today");
  await expect(next.getByRole("heading", { level: 3 }).nth(1)).toHaveText("Tomorrow");
  await expect(next.getByRole("listitem")).toHaveCount(8);
  const launch = next.getByRole("link", { name: /Launch day/ });
  await expect(launch).toHaveCount(1);
  await expect(launch).toContainText("4:00 PM");
  await expect(launch).toContainText("Bluesky");
  await expect(launch).toContainText("X:");
  await expect(launch).toHaveAttribute("href", "/t/acme22/posts/s-b");
  // 10 posts are scheduled in all (the two on the 10th are one, then "Morning tip", "Far away" and seven later ones): the last two are left to the calendar.
  await expect(next.getByRole("link", { name: /See all in calendar/ })).toHaveAttribute("href", "/t/acme22/calendar");
  await expect(next.getByRole("link", { name: /See all in calendar/ })).toContainText("2 more");
  await expect(next).not.toContainText("Far away");
  await expect(next.getByRole("link", { name: "Open calendar" })).toHaveAttribute("href", "/t/acme22/calendar");
});

test("few posts have no 'See all' link", async ({ page }) => {
  await brain(page, week);
  await page.goto("/home");
  const next = page.getByRole("region", { name: "Going out next" });
  await expect(next.getByRole("listitem")).toHaveCount(3);
  await expect(next.getByRole("link", { name: /See all in calendar/ })).toHaveCount(0);
});

test("an upcoming card shows the first picture of the post, the time, the text and what it waits for", async ({ page }) => {
  await brain(page, [
    post("with-pic", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z", body: "A post with a picture", media: ["https://cdn.example.com/clip.mp4", "https://cdn.example.com/first.png", "https://cdn.example.com/second.png"] }),
    post("no-pic", { status: "scheduled", scheduled_at: "2026-11-10T16:00:00Z", body: "Text only", approval: "pending" }),
    post("queued", { status: "queued", scheduled_at: "2026-11-11T16:00:00Z", body: "From the queue" }),
  ]);
  // After brain(), whose catch-all would answer first otherwise: the last route added is asked first.
  await page.route("**/v1/public/image**", (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  await page.goto("/home");
  const next = page.getByRole("region", { name: "Going out next" });
  const withPic = next.getByRole("link", { name: /A post with a picture/ });
  const thumb = withPic.locator("img[data-thumb]");
  await expect(thumb).toHaveCount(1);
  await expect(thumb).toHaveAttribute("src", /\/v1\/public\/image\?url=https%3A%2F%2Fcdn\.example\.com%2Ffirst\.png$/);
  await expect(thumb).toHaveAttribute("alt", "");
  await expect(withPic).toContainText("4:00 PM");
  await expect(withPic).toHaveAttribute("href", "/t/acme22/posts/with-pic");
  // No picture, no gap for one: the card has no thumbnail, and says what it waits for.
  const noPic = next.getByRole("link", { name: /Text only/ });
  await expect(noPic.locator("img")).toHaveCount(0);
  await expect(noPic).toContainText("Needs approval");
  await expect(next.getByRole("link", { name: /From the queue/ })).toContainText("Publishing");
});

test("a picture that does not load leaves the card without a thumbnail", async ({ page }) => {
  await brain(page, [post("gone", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z", body: "Picture gone", media: ["https://cdn.example.com/gone.png"] })]);
  await page.route("**/v1/public/image**", (r) => r.fulfill({ status: 404, body: "no" }));
  await page.goto("/home");
  const card = page.getByRole("region", { name: "Going out next" }).getByRole("link", { name: /Picture gone/ });
  await expect(card).toBeVisible();
  await expect(card.locator("img")).toHaveCount(0);
});

test("a team with nothing scheduled is asked to schedule a post", async ({ page }) => {
  await brain(page);
  await page.goto("/home");
  const next = page.getByRole("region", { name: "Going out next" });
  await expect(next).toContainText("Nothing is scheduled.");
  await expect(next.getByRole("link", { name: "Schedule a post" })).toHaveAttribute("href", "/t/acme22/posts/new");
});

test("home has no sideways scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await brain(page, [...week, post("f1", { platform: "tiktok", status: "failed", scheduled_at: "2026-11-09T08:00:00Z", error: "TikTok refused the video because the file is longer than the account may post", body: "A clip with a long caption that has to be cut short on a narrow screen" }), post("pic", { status: "scheduled", scheduled_at: "2026-11-10T18:00:00Z", body: "A very long caption that goes on and on and has to wrap inside the card without making the page wider than the phone", media: ["https://cdn.example.com/a.png"] })]);
  await page.route("**/v1/public/image**", (r) => r.fulfill({ contentType: "image/png", body: PNG }));
  await analytics(page);
  await page.goto("/home");
  await expect(page.getByRole("region", { name: "Needs attention" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Engagement by day/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  // The three numbers sit in one row.
  const boxes = await Promise.all(["Scheduled", "Published", "Engagement"].map((l) => strip(page, l).boundingBox()));
  expect(boxes[1]!.y).toBe(boxes[0]!.y);
  expect(boxes[2]!.y).toBe(boxes[0]!.y);
});

const accountsRegion = (page: Page) => page.getByRole("region", { name: "Accounts", exact: true });

test("Accounts lists every account with its health, the ones to reconnect first with a Reconnect link for owners", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  const li = { id: "c2", provider: "linkedin", external_id: "abc", handle: null, avatar_url: null, set_ids: [], created_at: "2026-10-20T10:00:00Z" };
  await page.route("**/v1/connections", (r) =>
    r.fulfill({
      json: [
        { id: "c1", provider: "bluesky", external_id: "did:plc:a", handle: "acme.bsky.social", display_name: "Acme", avatar_url: null, token_expires_at: null, set_ids: [], created_at: "2026-10-20T10:00:00Z", status: "ok" },
        { ...li, display_name: "Soon Sam", status: "expiring", token_expires_at: "2026-11-20T10:00:00Z" },
        { ...li, id: "c3", display_name: "Gone Gia", status: "reconnect", token_expires_at: "2026-11-01T10:00:00Z" },
      ],
    }),
  );
  await page.goto("/home");
  const accounts = accountsRegion(page);
  await expect(accounts.getByRole("listitem")).toHaveCount(3);
  // What needs a person comes first, the connected one last.
  await expect(accounts.getByRole("listitem").nth(0)).toContainText("Gone Gia");
  await expect(accounts.getByRole("listitem").nth(0)).toContainText("Needs reconnecting");
  await expect(accounts.getByRole("listitem").nth(1)).toContainText("Soon Sam");
  await expect(accounts.getByRole("listitem").nth(1)).toContainText("Stops working on");
  await expect(accounts.getByRole("listitem").nth(2)).toContainText("Acme");
  await expect(accounts.getByRole("listitem").nth(2)).toContainText("Connected");
  await expect(accounts.getByText("2 of 3 accounts need a look.")).toBeVisible();
  await expect(accounts.getByRole("link", { name: "Reconnect Gone Gia" })).toHaveAttribute("href", /\/connections\/linkedin\/redirect\?team=acme22$/);
  await expect(accounts.getByRole("link", { name: "Reconnect Soon Sam" })).toBeVisible();
  // The healthy one has no button.
  await expect(accounts.getByRole("listitem").nth(2).getByRole("link")).toHaveCount(0);
  await expect(accounts.getByRole("link", { name: "Manage accounts" })).toHaveAttribute("href", "/t/acme22/connections");
  // The two that need a person are one row of Needs attention too.
  await expect(page.getByRole("region", { name: "Needs attention" }).getByRole("link", { name: /2 accounts need reconnecting/ })).toHaveAttribute("href", "/t/acme22/connections");
});

test("a member sees the health of the accounts but no Reconnect button, and no approvals or invitations", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: { ...me, current_team: { ...me.current_team, role: "member" } } }));
  await page.route("**/v1/connections", (r) =>
    r.fulfill({ json: [{ id: "c3", provider: "linkedin", external_id: "abc", handle: null, display_name: "Gone Gia", avatar_url: null, set_ids: [], created_at: "2026-10-20T10:00:00Z", status: "reconnect", token_expires_at: "2026-11-01T10:00:00Z" }] }),
  );
  // Never asked for by a member: a refusal here would be a row.
  await page.route("**/v1/team/invitations", (r) => r.fulfill({ status: 403, json: { error: "forbidden" } }));
  await page.goto("/home");
  const accounts = accountsRegion(page);
  await expect(accounts).toContainText("Gone Gia");
  await expect(accounts).toContainText("Needs reconnecting");
  await expect(accounts.getByRole("link", { name: /^Reconnect/ })).toHaveCount(0);
  await expect(accounts).toContainText("Ask a team owner or admin to reconnect it.");
  await expect(page.getByRole("region", { name: "Needs attention" }).getByRole("link", { name: /invitation/ })).toHaveCount(0);
});

test("Needs attention has a row for every kind of thing waiting that has a count, each linking to the page for it", async ({ page }) => {
  await brain(page, [
    post("p-fail", { status: "failed", scheduled_at: "2026-11-09T09:00:00Z", error: "Bluesky refused the image", body: "Broken" }),
    post("p-wait", { status: "scheduled", scheduled_at: "2026-11-12T09:00:00Z", approval: "pending", body: "Wait for me" }),
  ]);
  await page.route("**/v1/inboxes", (r) => r.fulfill({ json: allInbox({ open_count: 12, open_dm_count: 5, open_comment_count: 7 }) }));
  await page.route("**/v1/tasks/counts**", (r) => r.fulfill({ json: { open: 6, done: 1, overdue: 2, due_today: 1, mine_open: 3 } }));
  // One invitation is open, one has run out (they last 7 days).
  await page.route("**/v1/team/invitations", (r) =>
    r.fulfill({
      json: [
        { id: "i1", email: "new@example.com", role: "admin", invited_by: null, expires_at: "2026-11-15T10:00:00Z", created_at: "2026-11-08T10:00:00Z" },
        { id: "i2", email: "late@example.com", role: "member", invited_by: null, expires_at: "2026-11-01T10:00:00Z", created_at: "2026-10-25T10:00:00Z" },
      ],
    }),
  );
  await page.route("**/v1/connections", (r) =>
    r.fulfill({ json: [{ id: "c3", provider: "linkedin", external_id: "abc", handle: null, display_name: "Gone Gia", avatar_url: null, set_ids: ["d"], created_at: "2026-10-20T10:00:00Z", status: "reconnect", token_expires_at: "2026-11-01T10:00:00Z" }] }),
  );
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  const rows: [RegExp, string][] = [
    [/1 post failed on Bluesky/, "/t/acme22/posts/p-fail"],
    [/1 post needs approval/, "/t/acme22/posts?approval=pending"],
    [/5 open messages/, "/t/acme22/inbox"],
    [/7 open comments/, "/t/acme22/comments"],
    [/2 tasks overdue/, "/t/acme22/tasks?due=overdue"],
    [/1 task due today/, "/t/acme22/tasks?due=today"],
    [/1 account needs reconnecting/, "/t/acme22/connections"],
    [/1 pending invitation/, "/t/acme22/team#invitations-heading"],
  ];
  await expect(attention.getByRole("listitem")).toHaveCount(rows.length);
  for (const [name, href] of rows) await expect(attention.getByRole("link", { name })).toHaveAttribute("href", href);
  // In that order, the most urgent first.
  await expect(attention.getByRole("link")).toHaveCount(rows.length);
  await expect(page.getByText("All clear.")).toHaveCount(0);
});

test("only the rows with a count above zero are shown", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/inboxes", (r) => r.fulfill({ json: allInbox({ open_count: 0, open_dm_count: 0, open_comment_count: 3 }) }));
  await page.route("**/v1/tasks/counts**", (r) => r.fulfill({ json: { open: 1, done: 0, overdue: 0, due_today: 1, mine_open: 0 } }));
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("listitem")).toHaveCount(2);
  await expect(attention).toContainText("3 open comments");
  await expect(attention).toContainText("1 task due today");
  await expect(attention).not.toContainText("overdue");
  await expect(attention).not.toContainText("open messages");
  await expect(attention).not.toContainText("approval");
});

test("the task counts failing is a row with Retry, never all clear", async ({ page }) => {
  await brain(page);
  let down = true;
  await page.route("**/v1/tasks/counts**", (r) => (down ? r.fulfill({ status: 500 }) : r.fulfill({ json: { open: 1, done: 0, overdue: 4, due_today: 0, mine_open: 0 } })));
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("alert")).toContainText("The tasks couldn't be loaded.");
  await expect(page.getByText("All clear.")).toHaveCount(0);
  down = false;
  await attention.getByRole("button", { name: "Retry the tasks" }).click();
  await expect(attention.getByRole("link", { name: /4 tasks overdue/ })).toBeVisible();
});

test("home warns about only the picked set's accounts", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now()));
    localStorage.setItem("current-set:t1", "s2");
  });
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  const set = (id: string, name: string) => ({ id, name, is_default: id === "d", account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null });
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: [set("d", "All sets"), set("s2", "English")] }));
  const account = { id: "c1", provider: "bluesky", external_id: "did:plc:a", handle: "acme.bsky.social", display_name: "Acme", avatar_url: null, token_expires_at: null, set_ids: ["d", "s2"], created_at: "2026-10-20T10:00:00Z", status: "ok" };
  await page.route("**/v1/connections", (r) =>
    r.fulfill({ json: [account, { ...account, id: "c2", provider: "linkedin", handle: null, display_name: "Gone Gia", set_ids: ["d"], status: "reconnect", token_expires_at: "2026-11-01T10:00:00Z" }] }),
  );
  await page.goto("/home");
  await expect(page.getByText("All clear. Nothing needs your attention.")).toBeVisible();
  await expect(accountsRegion(page).getByRole("listitem")).toHaveCount(1);
  await expect(accountsRegion(page)).toContainText("Every account is connected.");
  // The default set holds every account, the one to reconnect included.
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "English" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "All sets" }).click();
  await expect(accountsRegion(page).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Needs attention" }).getByRole("link", { name: /1 account needs reconnecting/ })).toBeVisible();
});

test("home says all is clear when every account is fine and nothing failed", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route("**/v1/connections", (r) =>
    r.fulfill({ json: [{ id: "c1", provider: "bluesky", external_id: "did:plc:a", handle: "acme.bsky.social", display_name: "Acme", avatar_url: null, token_expires_at: null, set_ids: [], created_at: "2026-10-20T10:00:00Z", status: "ok" }] }),
  );
  await page.route("**/v1/tasks/counts**", (r) => r.fulfill({ json: { open: 0, done: 0, overdue: 0, due_today: 0, mine_open: 0 } }));
  await page.goto("/home");
  await expect(page.getByText("All clear. Nothing needs your attention.")).toBeVisible();
  await expect(accountsRegion(page)).toContainText("Every account is connected.");
  await expect(page.getByRole("region", { name: "Needs attention" })).toHaveCount(0);
});

const allInbox = (counts: Record<string, number>) => [{ id: "all", name: "All", is_all: true, ...counts, filters: { account_ids: [], kinds: [], platforms: [], keywords: [], unanswered: false }, created_at: "", updated_at: "" }];

test("a brain that sends no DM count leaves the inbox rows unknown, never the total and never all clear", async ({ page }) => {
  await brain(page);
  // `open_count` holds the comments too, so it is not a DM count.
  await page.route("**/v1/inboxes", (r) => r.fulfill({ json: allInbox({ open_count: 12 }) }));
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("alert")).toContainText("The inbox counts couldn't be loaded.");
  await expect(attention.getByRole("link", { name: /open messages/ })).toHaveCount(0);
  await expect(page.getByText("All clear.")).toHaveCount(0);
});

test("the accounts failing to load is a row with Retry, never all clear", async ({ page }) => {
  await brain(page);
  let down = true;
  const gone = { id: "c3", provider: "linkedin", external_id: "abc", handle: null, display_name: "Gone Gia", avatar_url: null, set_ids: ["d"], created_at: "2026-10-20T10:00:00Z", status: "reconnect", token_expires_at: "2026-11-01T10:00:00Z" };
  await page.route("**/v1/connections", (r) => (down ? r.fulfill({ status: 500 }) : r.fulfill({ json: [gone] })));
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("alert")).toContainText("The accounts couldn't be loaded.");
  await expect(page.getByText("All clear.")).toHaveCount(0);
  down = false;
  // The Accounts panel has its own failure state, and both ask again.
  await expect(accountsRegion(page).getByRole("alert")).toContainText("The accounts couldn't be loaded.");
  await attention.getByRole("button", { name: "Retry the accounts" }).click();
  await expect(accountsRegion(page)).toContainText("Gone Gia");
  await expect(attention.getByRole("link", { name: /1 account needs reconnecting/ })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "accounts couldn't" })).toHaveCount(0);
});

test("the open messages and comments are those of the picked set's accounts", async ({ page }) => {
  await brain(page);
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s2"));
  const set = (id: string, name: string) => ({ id, name, is_default: id === "d", account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null });
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: [set("d", "All sets"), set("s2", "English")] }));
  const account = { id: "c1", provider: "bluesky", external_id: "did:plc:a", handle: "acme.bsky.social", display_name: "Acme", avatar_url: null, token_expires_at: null, set_ids: ["d", "s2"], created_at: "2026-10-20T10:00:00Z", status: "ok" };
  await page.route("**/v1/connections", (r) => r.fulfill({ json: [account, { ...account, id: "c2", set_ids: ["d"] }] }));
  await page.route("**/v1/inboxes", (r) => r.fulfill({ json: allInbox({ open_count: 12, open_dm_count: 5, open_comment_count: 7 }) }));
  // The counts of one set: the same call the Inbox page makes, narrowed to the set's accounts.
  await page.route(/\/v1\/inboxes\/all\/count/, (r) => {
    const q = new URL(r.request().url()).searchParams;
    const count = q.get("account_ids") !== "c1" || q.get("state") !== "open" ? 99 : q.get("kind") === "dm" ? 2 : 3;
    return r.fulfill({ json: { count } });
  });
  await page.goto("/home");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention.getByRole("link", { name: /2 open messages/ })).toBeVisible();
  await expect(attention.getByRole("link", { name: /3 open comments/ })).toBeVisible();
  // The default set holds every account: the team's totals, with no extra call.
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "English" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "All sets" }).click();
  await expect(attention.getByRole("link", { name: /5 open messages/ })).toBeVisible();
  await expect(attention.getByRole("link", { name: /7 open comments/ })).toBeVisible();
});

test("on a wide screen the accounts and the setup sit to the right of the work, and one column below that", async ({ page }) => {
  await brain(page, [post("a1", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z" })]);
  await analytics(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/home");
  const performance = page.getByRole("region", { name: "Performance" });
  const next = page.getByRole("region", { name: "Going out next" });
  const accounts = accountsRegion(page);
  const best = page.getByRole("region", { name: "Best post this week" });
  await expect(next).toBeVisible();
  await expect(best).toBeVisible();
  const [p, a, b] = [(await performance.boundingBox())!, (await accounts.boundingBox())!, (await best.boundingBox())!];
  expect(a.x).toBeGreaterThan(p.x + p.width - 1);
  // Level with the first section, not pushed below the work.
  expect(a.y).toBeLessThan(p.y + p.height);
  // The two panels share the right column.
  expect(Math.abs(b.x - a.x)).toBeLessThan(2);
  expect(b.y).toBeGreaterThan(a.y + a.height - 1);
  await page.setViewportSize({ width: 900, height: 900 });
  const [n2, a2] = [(await next.boundingBox())!, (await accounts.boundingBox())!];
  expect(a2.y).toBeGreaterThan(n2.y + n2.height - 1);
  expect(Math.abs(a2.x - n2.x)).toBeLessThan(2);
});
