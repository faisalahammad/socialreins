import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

// Fixed zone so "Publish at" converts to a known UTC time.
test.use({ timezoneId: "Europe/Berlin" });

const me = {
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,

  current_team: { id: "t1", name: "Acme", code: "acme22", role: "member" },
};
const sets = [
  { id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
  { id: "s1", name: "Clients", is_default: false, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
];
const alice = {
  id: "c1",
  provider: "bluesky",
  external_id: "did:plc:alice",
  handle: "alice.bsky.social",
  display_name: "Alice",
  avatar_url: null,
  token_expires_at: null,
  set_ids: ["d"],
  created_at: "2026-10-20T10:00:00Z",
};
type Post = ReturnType<typeof post>;
const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  social_set_id: "d",
  platform: "bluesky",
  body: `Body of ${id}`,
  media: [] as string[],
  thread: [] as { body: string; media: string[] }[],
  status: "draft",
  scheduled_at: null as string | null,
  published_at: null as string | null,
  error: null as string | null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [] as Record<string, unknown>[],
  lists: [] as { id: string; name: string; position: number }[],
  group_id: null as string | null,
  ...extra,
});
const target = (extra: Record<string, unknown> = {}) => ({
  id: "tg1",
  social_account_id: "c1",
  status: "published",
  remote_id: "at://did:plc:alice/app.bsky.feed.post/1",
  remote_url: "https://bsky.app/profile/alice.bsky.social/post/1",
  error: null,
  published_at: "2026-11-03T08:00:00Z",
  parts: [] as Record<string, unknown>[],
  ...extra,
});

async function brain(page: Page, { accounts = [alice] }: { accounts?: unknown[] } = {}) {
  await page.route("**/auth/me", (route) => route.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: sets }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: accounts }));
}

test("app links to posts", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/home");
  await openGroup(page, "Publish");
  await page.getByRole("link", { name: "Posts", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/posts");
});

test("posts sends a signed-out visitor to login", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/posts");
  await expect(page).toHaveURL("/login");
});

test("calendar shows the month's posts, with filter and month steps; posts lists them with drafts", { tag: "@cross-browser" }, async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await brain(page);
  const queries: URLSearchParams[] = [];
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    queries.push(q);
    if (q.get("status") === "draft") return route.fulfill({ json: [post("p-draft", { body: "An unfinished thought" })] });
    // A day either side of the month: a post may sit on another day in its set's zone.
    if (q.get("from")?.startsWith("2026-10-30")) {
      return route.fulfill({
        json: [
          post("p-sched", { status: "scheduled", scheduled_at: "2026-11-12T09:30:00Z", body: "Launch day" }),
          post("p-pub", { status: "published", scheduled_at: "2026-11-03T08:00:00Z", published_at: "2026-11-03T08:00:00Z", body: "Hello Bluesky", targets: [target()] }),
        ],
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/posts");
  await expect(page.getByRole("heading", { name: "November 2026" })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  const days = page.getByRole("list", { name: "Posts in November 2026" });
  await expect(days.getByRole("link", { name: /10:30.*Launch day$/ })).toHaveAttribute("href", "/t/acme22/posts/p-sched");
  await expect(page.getByRole("region", { name: "Drafts" }).getByRole("link", { name: "An unfinished thought" })).toHaveAttribute("href", "/t/acme22/posts/p-draft");
  expect(queries.find((q) => q.get("from"))?.get("to")).toBe("2026-12-01T23:00:00.000Z");

  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Calendar" }).click();
  await expect(page).toHaveURL("/t/acme22/calendar");
  await expect(page.getByRole("heading", { name: "Calendar", level: 1 })).toBeVisible();
  const table = page.getByRole("table", { name: "Posts in November 2026" });
  await expect(table.getByRole("link", { name: /^Scheduled: 10:30.*Launch day$/ })).toHaveAttribute("href", "/t/acme22/posts/p-sched");
  await expect(table.getByRole("link", { name: /^Published: 0?9:00.*Hello Bluesky$/ })).toHaveAttribute("href", "/t/acme22/posts/p-pub");
  // The links out live in a busy day's "+N more" list, not on the chips.
  await expect(table.getByRole("link", { name: "View on Bluesky" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Drafts" })).toHaveCount(0);

  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
  await expect.poll(() => queries.some((q) => q.get("from") === "2026-11-29T23:00:00.000Z")).toBe(true);
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "All sets" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "Clients" }).click();
  await expect(page.locator("#set-menu")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Clients" })).toBeVisible();
  await expect.poll(() => queries.some((q) => q.get("social_set_id") === "s1" && q.get("from") !== null)).toBe(true);

  // The picked set filters the drafts on Posts, is the default for a new post, and survives a reload.
  await page.goto("/posts");
  await expect.poll(() => queries.some((q) => q.get("social_set_id") === "s1" && q.get("status") === "draft")).toBe(true);
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Clients" })).toBeVisible();
  await page.goto("/posts/new");
  // The set is the top bar's, so the composer has no picker of its own.
  await expect(page.getByLabel("Set", { exact: true })).toHaveCount(0);
});

test("on a phone the month is a list of days, not a wide grid", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) =>
    route.fulfill({
      json: new URL(route.request().url()).searchParams.get("status") === "draft" ? [] : [post("p-sched", { status: "scheduled", scheduled_at: "2026-11-12T09:30:00Z", body: "Launch day" })],
    }),
  );
  await page.goto("/calendar");
  await expect(page.getByRole("table")).toBeHidden();
  const days = page.getByRole("list", { name: "Posts in November 2026" });
  await expect(days.getByRole("link", { name: /Launch day/ })).toHaveAttribute("href", "/t/acme22/posts/p-sched");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// A month of posts for the list's filters: today is 10 November.
async function listMonth(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).searchParams.get("status") === "draft"
          ? [post("p-draft", { body: "An unfinished launch note", error: "Not posted: it was due at 2026-11-09 08:00 UTC and is more than an hour late. Schedule it again." })]
          : [
              post("p-old", { status: "published", scheduled_at: "2026-11-03T08:00:00Z", published_at: "2026-11-03T08:00:00Z", body: "Hello Bluesky", targets: [target({ retried: true })] }),
              post("p-fail", { status: "failed", scheduled_at: "2026-11-05T08:00:00Z", error: "Bluesky refused the image", body: "Broken upload" }),
              post("p-today", { status: "scheduled", scheduled_at: "2026-11-10T15:00:00Z", body: "Launch day" }),
              post("p-x", { platform: "x", status: "scheduled", scheduled_at: "2026-11-20T15:00:00Z", body: "Follow-up on X" }),
            ],
    }),
  );
}

test("a retry that is still waiting says when it runs, and is Retried once only after", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await brain(page);
  const waiting = target({ status: "pending", remote_id: null, remote_url: null, published_at: null, error: "Rate limited. Nothing was posted.", retried: true, retry_at: "2026-11-10T11:05:00Z" });
  const ran = { ...waiting, retry_at: null };
  let current = waiting;
  await page.route(/\/v1\/posts(\?.*)?$/, (route) =>
    route.fulfill({
      json: new URL(route.request().url()).searchParams.get("status") === "draft" ? [] : [post("p-wait", { status: "queued", scheduled_at: "2026-11-10T11:58:00Z", body: "Busy platform", targets: [current] })],
    }),
  );
  await page.goto("/posts");
  const row = page.getByRole("listitem").filter({ hasText: "Busy platform" });
  await expect(row.getByText(/^Retrying at /)).toBeVisible();
  await expect(row.getByText("Retried once")).toHaveCount(0);
  current = ran;
  await page.reload();
  await expect(row.getByText("Retried once")).toBeVisible();
  await expect(row.getByText(/^Retrying at /)).toHaveCount(0);
});

test("posts shows today and later first and folds the earlier days of the month", async ({ page }) => {
  await listMonth(page);
  await page.goto("/posts");
  const upcoming = page.getByRole("list", { name: "Posts in November 2026" });
  await expect(upcoming.getByRole("link", { name: /^(?!Duplicate).*Launch day$/ })).toHaveAttribute("href", "/t/acme22/posts/p-today");
  await expect(upcoming.getByText("Today")).toBeVisible();
  await expect(upcoming.getByText("Scheduled")).toHaveCount(2);
  const earlier = page.getByRole("list", { name: "Earlier posts in November 2026" });
  await expect(earlier.getByRole("link", { name: /^(?!Duplicate).*Hello Bluesky$/ })).toBeHidden();
  await page.getByText("Earlier this month (2 posts)").click();
  await expect(earlier.getByRole("link", { name: /^(?!Duplicate).*Hello Bluesky$/ })).toHaveAttribute("href", "/t/acme22/posts/p-old");
  await expect(earlier.getByRole("link", { name: "View on Bluesky" })).toBeVisible();
  await expect(earlier.getByText("Failed", { exact: true })).toBeVisible();
  await expect(earlier.getByText("Bluesky refused the image")).toBeVisible();
  await expect(earlier.getByText("Retried once")).toBeVisible();
  // A draft brain put back for being late says why.
  await expect(page.getByRole("region", { name: "Drafts" }).getByText(/more than an hour late/)).toBeVisible();

  // Another month shows every day, with nothing folded.
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByRole("heading", { name: "October 2026" })).toBeVisible();
  await expect(page.getByText(/Earlier this month/)).toHaveCount(0);
});

test("the calendar on a phone starts at today and folds the earlier days", async ({ page }) => {
  await listMonth(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/calendar");
  await expect(page.getByRole("list", { name: "Posts in November 2026" })).toBeVisible();
  const earlier = page.getByRole("list", { name: "Earlier posts in November 2026" });
  await expect(earlier).toBeHidden();
  await page.getByText("Earlier this month (2 posts)").click();
  await expect(earlier).toBeVisible();
});

test("posts search matches the text of posts and drafts, in the URL", async ({ page }) => {
  await listMonth(page);
  await page.goto("/posts");
  await page.getByRole("searchbox", { name: "Search posts" }).fill("LAUNCH");
  await expect(page).toHaveURL("/t/acme22/posts?q=LAUNCH");
  await expect(page.getByRole("list", { name: "Posts in November 2026" }).getByRole("link", { name: /^(?!Duplicate)/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Follow-up on X/ })).toHaveCount(0);
  await expect(page.getByText(/Earlier this month/)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Drafts" }).getByRole("link", { name: "An unfinished launch note" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "Search posts" })).toHaveValue("LAUNCH");
  await expect(page.getByRole("link", { name: /Follow-up on X/ })).toHaveCount(0);
});

test("posts status and network filters count, narrow the list and survive a reload", async ({ page }) => {
  await listMonth(page);
  await page.goto("/posts");
  const status = page.getByRole("list", { name: "Status" });
  await expect(status.getByRole("button", { name: "All 5" })).toHaveAttribute("aria-pressed", "true");
  await expect(status.getByRole("button", { name: "Scheduled 2" })).toBeVisible();
  await expect(status.getByRole("button", { name: "Draft 1" })).toBeVisible();
  await status.getByRole("button", { name: /^Scheduled/ }).click();
  await expect(page).toHaveURL("/t/acme22/posts?status=scheduled");
  await expect(page.getByRole("list", { name: "Posts in November 2026" }).getByRole("link", { name: /^(?!Duplicate)/ })).toHaveCount(2);
  await expect(page.getByText(/Earlier this month/)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Drafts" }).getByText("No drafts match these filters.")).toBeVisible();

  const network = page.getByRole("list", { name: "Network" });
  await network.getByRole("button", { name: /^X/ }).click();
  await expect(page).toHaveURL("/t/acme22/posts?status=scheduled&network=x");
  await page.reload();
  await expect(page.getByRole("list", { name: "Status" }).getByRole("button", { name: /^Scheduled/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("list", { name: "Network" }).getByRole("button", { name: /^X/ })).toHaveAttribute("aria-pressed", "true");
  const shown = page.getByRole("list", { name: "Posts in November 2026" }).getByRole("link", { name: /^(?!Duplicate)/ });
  await expect(shown).toHaveCount(1);
  await expect(shown).toHaveAttribute("href", "/t/acme22/posts/p-x");
});

test("posts says when the filters hide everything and clears them", async ({ page }) => {
  await listMonth(page);
  await page.goto("/posts?q=nothing%20like%20this");
  await expect(page.getByText("No posts in November 2026 match these filters.")).toBeVisible();
  await expect(page.getByText("No drafts match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).first().click();
  await expect(page).toHaveURL("/t/acme22/posts");
  await expect(page.getByRole("searchbox", { name: "Search posts" })).toHaveValue("");
  await expect(page.getByRole("link", { name: /^(?!Duplicate).*Launch day$/ })).toBeVisible();
});

test("on a phone the posts list fits the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await listMonth(page);
  await page.goto("/posts");
  await expect(page.getByRole("link", { name: /^(?!Duplicate).*Launch day$/ })).toBeVisible();
  await page.getByText(/Earlier this month/).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a team without Bluesky sees a note linking to connections", async ({ page }) => {
  await brain(page, { accounts: [] });
  await page.goto("/posts/new");
  const note = page.getByText("No social account is connected to this team yet");
  await expect(note).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect an account" })).toHaveAttribute("href", "/t/acme22/connections");
});

test("compose checks length, images and schedule before asking brain", async ({ page }) => {
  await brain(page);
  let creates = 0;
  await page.route("**/v1/posts", (route) => {
    creates++;
    return route.fulfill({ status: 422, json: { error: "invalid_media" } });
  });
  await page.goto("/posts/new");
  const body = page.getByLabel("Post", { exact: true });
  await body.fill("👨‍👩‍👧");
  await expect(page.getByText("Bluesky 1/300")).toBeVisible();
  await body.fill("a".repeat(301));
  await expect(page.getByText("Bluesky 301/300")).toBeVisible();
  await expect(body).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert").filter({ hasText: "1 over Bluesky's limit" })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "at most 300 characters" })).toBeVisible();

  await body.fill("");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Write something or add an image" })).toBeVisible();

  await body.fill("Hello");
  await page.getByRole("button", { name: "Add image" }).click();
  await expect(page.getByLabel("Image 1 link")).toBeFocused();
  await page.getByLabel("Image 1 link").fill("http://example.com/a.png");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "must be public https links" })).toBeVisible();
  await page.getByLabel("Image 1 link").fill("");
  await page.getByRole("button", { name: "Schedule" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pick a date and time" })).toBeVisible();
  expect(creates).toBe(0);

  // brain still judges, e.g. an image over 1 MB.
  await page.getByLabel("Image 1 link").fill("https://example.com/huge.png");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "must be public https links" })).toBeVisible();
  expect(creates).toBe(1);
});

test("schedule sends the local time as UTC and moves to the post's address", async ({ page }) => {
  await brain(page, { accounts: [{ ...alice, set_ids: ["d", "s1"] }] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", { ...sent, status: "scheduled" }) });
  });
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s1"));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Launch day");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/a.png");
  await page.getByLabel("Publish at").fill("2026-11-20T09:30");
  await expect(page.getByText("In your time zone, Europe/Berlin.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Schedule" }).click();
  await expect(page.getByText(/^Scheduled for .*20, 2026/).last()).toBeFocused();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toEqual({
    social_set_id: "s1",
    platform: "bluesky",
    body: "Launch day",
    media: ["https://example.com/a.png"],
    thread: [],
    scheduled_at: "2026-11-20T08:30:00.000Z",
  });
});

test("the composer picks times in the set's queue time zone, DST included", async ({ page }) => {
  await brain(page, { accounts: [{ ...alice, set_ids: ["d", "s1"] }] });
  await page.route(/\/v1\/social-sets\/s1\/queue$/, (route) => route.fulfill({ json: { time_zone: "America/New_York", slots: [{ weekday: 1, time: "09:00" }], next: [] } }));
  const sent: Record<string, unknown>[] = [];
  await page.route("**/v1/posts", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: post("p1", { ...sent.at(-1), status: "scheduled" }) });
  });
  await page.route("**/v1/posts/p1", (route) => route.fulfill({ json: post("p1", { ...sent.at(-1), social_set_id: "s1", status: "scheduled" }) }));
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s1"));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Summer");
  await expect(page.getByText("In this set's time zone, America/New_York.")).toBeVisible();
  // 09:30 in New York is 13:30 UTC in July and 14:30 in December, whatever the browser's zone.
  await page.getByLabel("Publish at").fill("2026-07-01T09:30");
  await page.getByRole("button", { name: "Schedule" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent[0]!.scheduled_at).toBe("2026-07-01T13:30:00.000Z");
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-07-01T09:30");
});

test("no time is typed before the set's zone is known, and a skipped time moves past the gap", async ({ page }) => {
  await brain(page, { accounts: [{ ...alice, set_ids: ["d", "s1"] }] });
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route(/\/v1\/social-sets\/s1\/queue$/, async (route) => {
    await held;
    await route.fulfill({ json: { time_zone: "America/New_York", slots: [{ weekday: 1, time: "09:00" }], next: [] } });
  });
  const sent: Record<string, unknown>[] = [];
  await page.route("**/v1/posts", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: post("p1", { ...sent.at(-1), status: "scheduled" }) });
  });
  await page.route("**/v1/posts/p1", (route) => route.fulfill({ json: post("p1", { ...sent.at(-1), social_set_id: "s1", status: "scheduled" }) }));
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s1"));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Spring");
  await expect(page.getByLabel("Publish at")).toBeDisabled();
  await expect(page.getByText("Loading time zone...")).toBeVisible();
  answer();
  await expect(page.getByLabel("Publish at")).toBeEnabled();
  // 02:30 on 8 March 2026 does not exist in New York: it becomes 03:00 EDT, 07:00 UTC.
  await page.getByLabel("Publish at").fill("2026-03-08T02:30");
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-03-08T03:00");
  await expect(page.getByText("02:30 does not exist that day (the clocks go forward), so it is 03:00.")).toBeVisible();
  await page.getByRole("button", { name: "Schedule" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent[0]!.scheduled_at).toBe("2026-03-08T07:00:00.000Z");
});

test("a thread is written, checked, previewed and sent in order", async ({ page }) => {
  await brain(page);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("One");
  await page.getByRole("button", { name: "Add to thread" }).click();
  await expect(page.getByRole("textbox", { name: "Post 2" })).toBeFocused();
  await page.getByRole("textbox", { name: "Post 2" }).fill("Two");
  await page.getByRole("button", { name: "Add to thread" }).click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Post 3 of the thread: Write something" })).toBeVisible();
  expect(sent).toBeUndefined();
  await page.getByRole("button", { name: "Remove post 3" }).click();
  await expect(page.getByRole("button", { name: "Add to thread" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Preview" }).getByText("Two")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent?.thread).toEqual([{ body: "Two", media: [] }]);
  await expect(page.getByRole("textbox", { name: "Post 2" })).toHaveValue("Two");
});

test("each thread post takes its own images", async ({ page }) => {
  await brain(page);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("One");
  await page.getByRole("button", { name: "Add to thread" }).click();
  await page.getByRole("textbox", { name: "Post 2", exact: true }).fill("Two");

  const add = page.getByRole("button", { name: "Add image to post 2" });
  await add.click();
  await expect(page.getByLabel("Image 1 link of post 2")).toBeFocused();
  await page.getByLabel("Image 1 link of post 2").fill("https://drive.google.com/file/d/abc/view");
  await add.click();
  await expect(page.getByLabel("Image 2 link of post 2")).toBeFocused();
  await page.getByLabel("Image 2 link of post 2").fill("http://example.com/b.png");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Post 2 of the thread:" })).toBeVisible();
  expect(sent).toBeUndefined();

  await page.getByRole("button", { name: "Remove image 2 of post 2" }).click();
  await expect(add).toBeFocused();
  // The first post's images are separate.
  await expect(page.getByLabel("Image 1 link", { exact: true })).toHaveCount(0);
  const preview = page.getByRole("region", { name: "Preview" });
  await expect(preview.getByRole("listitem")).toHaveCount(1);
  await expect(preview.getByRole("listitem")).toHaveText("view");

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent?.media).toEqual([]);
  expect(sent?.thread).toEqual([{ body: "Two", media: ["https://drive.google.com/file/d/abc/view"] }]);
  await expect(page.getByLabel("Image 1 link of post 2")).toHaveValue("https://drive.google.com/file/d/abc/view");
});

test("a published thread links each follow-up post", async ({ page }) => {
  await brain(page);
  const part = { remote_id: "at://did:plc:alice/app.bsky.feed.post/2", remote_url: "https://bsky.app/profile/alice.bsky.social/post/2", published_at: null };
  await page.route("**/v1/posts/p6", (route) =>
    route.fulfill({
      json: post("p6", {
        status: "published",
        published_at: "2026-11-03T08:00:00Z",
        thread: [{ body: "Two", media: [] }],
        targets: [target({ parts: [part] })],
      }),
    }),
  );
  await page.goto("/posts/p6");
  await expect(page.getByText("Thread: 1 of 1 follow-up posts out.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Post 2 on / })).toHaveAttribute("href", part.remote_url);
});

test("publish now polls until the post is published", async ({ page }) => {
  await brain(page);
  let state: Post = post("p2");
  let polls = 0;
  await page.route("**/v1/posts", (route) => {
    state = post("p2", { body: route.request().postDataJSON().body });
    return route.fulfill({ status: 201, json: state });
  });
  await page.route("**/v1/posts/p2/publish", (route) => {
    state = { ...state, status: "queued", scheduled_at: new Date().toISOString() };
    return route.fulfill({ status: 202, json: state });
  });
  await page.route("**/v1/posts/p2", (route) => {
    polls++;
    if (polls >= 2) state = { ...state, status: "published", published_at: new Date().toISOString(), targets: [target()] };
    return route.fulfill({ json: state });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Right now");
  await page.getByRole("button", { name: "Publish now" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Publishing. This page updates by itself." })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: /^Published on / })).toBeVisible({ timeout: 10_000 });
  // No "publishing" message is left behind once the post is out (the Publishing rules links are not one).
  await expect(page.getByText(/Publishing(?! rules)|Sent to Bluesky/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "View on Bluesky" })).toHaveAttribute("href", "https://bsky.app/profile/alice.bsky.social/post/1");
  await expect(page.getByRole("region", { name: "Bluesky Published" }).getByText("Alice", { exact: true })).toBeVisible();
  expect(polls).toBe(2);
});

test("publish now explains the daily quota", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/posts", (route) => route.fulfill({ status: 201, json: post("p4") }));
  await page.route("**/v1/posts/p4/publish", (route) => route.fulfill({ status: 429, json: { error: "publish_quota" } }));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("One too many");
  await page.getByRole("button", { name: "Publish now" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "limit of 100 published posts today" })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/posts/p4");
});

test("a published TikTok post has no Take down, only where to delete it", async ({ page }) => {
  await brain(page);
  const published = post("p9", { platform: "tiktok", status: "published", scheduled_at: "2026-11-03T08:00:00Z", published_at: "2026-11-03T08:00:00Z", targets: [target()] });
  await page.route("**/v1/posts/p9", (route) => route.fulfill({ json: published }));
  await page.goto("/posts/p9");
  await expect(page.getByText("TikTok does not let other apps delete a post. Delete it in the TikTok app.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Take down" })).toHaveCount(0);
});

test("take down shows brain's message when it can't finish, then succeeds", async ({ page }) => {
  await brain(page);
  const published = post("p3", { status: "published", scheduled_at: "2026-11-03T08:00:00Z", published_at: "2026-11-03T08:00:00Z", targets: [target()] });
  let deletes = 0;
  await page.route("**/v1/posts/p3", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: published });
    deletes++;
    return deletes === 1
      ? route.fulfill({ status: 422, json: { error: "takedown_failed", message: "Alice's app password was revoked. Delete the post on Bluesky by hand." } })
      : route.fulfill({ json: { ...published, status: "deleted", targets: [target({ status: "deleted" })] } });
  });
  await page.goto("/posts/p3");
  await expect(page.getByLabel("Post", { exact: true })).toHaveCount(0);
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down" }).click();
  await expect(page.getByRole("button", { name: "Yes, take it down" })).toBeFocused();
  await page.getByRole("button", { name: "Yes, take it down" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Alice's app password was revoked. Delete the post on Bluesky by hand." })).toBeVisible();
  await expect(page.getByLabel("Actions", { exact: true })).toBeFocused();
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down" }).click();
  await page.getByRole("button", { name: "Yes, take it down" }).click();
  await expect(page.getByText("Taken down from Bluesky.")).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Taken down." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Take down" })).toHaveCount(0);
});

test("a failed post is read-only with its error and target statuses", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/posts/p5", (route) =>
    route.fulfill({
      json: post("p5", {
        status: "failed",
        error: "Alice: the image is over 1 MB.",
        targets: [target({ status: "failed", remote_url: null, remote_id: null, error: "image too large" })],
      }),
    }),
  );
  await page.goto("/posts/p5");
  await expect(page.getByRole("status").filter({ hasText: "Failed." })).toBeVisible();
  // The account's own error, with what to do about it, and Retry or Duplicate for it.
  const why = page.getByRole("group", { name: "What went wrong for Alice" });
  await expect(why).toContainText("image too large");
  await expect(why).toContainText("What to do:");
  await expect(why.getByRole("button", { name: "Retry Bluesky" })).toBeVisible();
  await expect(why.getByRole("link", { name: "Duplicate" })).toHaveAttribute("href", "/t/acme22/posts/new?from=p5");
  await expect(page.getByRole("button", { name: /Delete|Take down|Save draft/ })).toHaveCount(0);
});

test("the Saved notice is at the top right, under the header, and Dismiss clears it", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/posts/p6", (route) =>
    route.fulfill({ json: post("p6", { body: route.request().method() === "PUT" ? route.request().postDataJSON().body : "Old words" }) }),
  );
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/posts/p6");
  await page.getByLabel("Post", { exact: true }).fill("New words");
  await page.getByRole("button", { name: "Save draft" }).click();
  const saved = page.getByRole("status").filter({ hasText: "Draft saved." });
  await expect(saved).toBeVisible();
  const box = (await page.locator("#notices > div").first().boundingBox())!;
  const bar = (await page.getByRole("banner").first().boundingBox())!;
  const size = page.viewportSize()!;
  expect(box.x + box.width).toBeCloseTo(size.width - 16, 0);
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  // Not in the sticky bottom bar beside the buttons.
  await expect(page.locator("#notices").getByText("Draft saved.")).toBeVisible();
  await page.locator("#notices").getByRole("button", { name: "Dismiss" }).click();
  await expect(saved).toHaveCount(0);
});

test("a draft can be edited and deleted", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  const calls: string[] = [];
  await page.route("**/v1/posts/p6", (route) => {
    const m = route.request().method();
    calls.push(m);
    if (m === "GET") return route.fulfill({ json: post("p6", { body: "Old words" }) });
    if (m === "PUT") return route.fulfill({ json: post("p6", { body: route.request().postDataJSON().body }) });
    return route.fulfill({ status: 204 });
  });
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/posts/p6");
  await expect(page.getByLabel("Post", { exact: true })).toHaveValue("Old words");
  await page.getByLabel("Post", { exact: true }).fill("New words");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeFocused();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page).toHaveURL("/t/acme22/posts");
  expect(calls).toEqual(["GET", "PUT", "DELETE"]);
});

const account = (id: string, provider: string, name: string) => ({ ...alice, id, provider, external_id: id, handle: null, display_name: name });
const threadsAcc = account("c2", "threads", "Alice on Threads");
const instaAcc = account("c3", "instagram", "Alice on Instagram");

test("a post for several platforms is one group, published on each", async ({ page }) => {
  await brain(page, { accounts: [alice, threadsAcc, instaAcc] });
  const ids = { bluesky: "g-b", threads: "g-t", instagram: "g-i" } as const;
  const owner: Record<string, string> = { "g-b": "c1", "g-t": "c2", "g-i": "c3" };
  let sent: Record<string, unknown> | undefined;
  let state: Post[] = [];
  const published: string[] = [];
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    state = (Object.keys(ids) as (keyof typeof ids)[]).map((p) => post(ids[p], { platform: p, group_id: "g1", body: "Hello all", media: ["https://example.com/a.jpg"] }));
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: state } });
  });
  await page.route(/\/v1\/posts\/g-.\/publish$/, (route) => {
    const id = route.request().url().split("/").at(-2)!;
    published.push(id);
    state = state.map((p) => (p.id === id ? { ...p, status: "queued" } : p));
    return route.fulfill({ status: 202, json: state.find((p) => p.id === id) });
  });
  await page.route(/\/v1\/posts\?group_id=g1$/, (route) => {
    state = state.map((p) => ({
      ...p,
      status: "published",
      published_at: "2026-11-03T08:00:00Z",
      targets: [target({ id: `t-${p.id}`, social_account_id: owner[p.id], remote_url: `https://example.com/${p.platform}/1` })],
    }));
    return route.fulfill({ json: state });
  });
  await page.goto("/posts/new");
  const to = page.getByRole("group", { name: "Post to" });
  // Every platform with an account in the set is ticked to start with.
  for (const name of [/Bluesky/, /Threads/, /Instagram/]) await expect(to.getByRole("checkbox", { name })).toBeChecked();
  await page.getByLabel("Post", { exact: true }).fill("Hello all");
  await expect(page.getByText("Bluesky 9/300")).toBeVisible();
  await expect(page.getByText("Threads 9/500")).toBeVisible();
  await expect(page.getByText("Instagram 9/2,200")).toBeVisible();
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/a.jpg");
  await page.getByRole("button", { name: "Add to thread" }).click();
  await page.getByRole("textbox", { name: "Post 2" }).fill("Two");
  await expect(page.getByText("Instagram can't post threads, so it gets only the first post.")).toBeAttached();
  await page.getByRole("button", { name: "Publish now" }).click();

  await expect(page).toHaveURL("/t/acme22/posts/g-b");
  await expect(page.getByRole("status").filter({ hasText: /^Published on / })).toBeVisible({ timeout: 10_000 });
  expect(sent).toEqual({
    social_set_id: "d",
    platforms: ["bluesky", "threads", "instagram"],
    body: "Hello all",
    media: ["https://example.com/a.jpg"],
    thread: [{ body: "Two", media: [] }],
    scheduled_at: null,
    overrides: { instagram: { thread: [] } },
  });
  expect(published).toEqual(["g-b", "g-t", "g-i"]);
  await expect(page.getByRole("link", { name: "View on Bluesky" })).toHaveAttribute("href", "https://example.com/bluesky/1");
  // One post with a tab per network, each with its status; the opened one is selected.
  const tabs = page.getByRole("tablist", { name: "Networks" });
  await expect(tabs.getByRole("tab")).toHaveText([/Bluesky\s*Published/, /Threads\s*Published/, /Instagram\s*Published/]);
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/Bluesky/);
  await tabs.getByRole("tab", { name: /Threads/ }).click();
  await expect(page.getByRole("link", { name: "View on Threads" })).toHaveAttribute("href", "https://example.com/threads/1");
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: /Instagram/ })).toBeFocused();
  await expect(page.getByRole("link", { name: "View on Instagram" })).toHaveAttribute("href", "https://example.com/instagram/1");
});

test("Instagram without an image is flagged before brain is asked", async ({ page }) => {
  await brain(page, { accounts: [alice, instaAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Words only");
  const warning = page.getByRole("listitem").filter({ hasText: "Instagram needs at least one image or video." });
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Instagram needs at least one image or video." })).toBeVisible();
  expect(sent).toBeUndefined();

  // Without Instagram it is a single Bluesky post.
  await page.getByRole("group", { name: "Post to" }).getByRole("checkbox", { name: /Instagram/ }).uncheck();
  await expect(warning).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "bluesky", body: "Words only" });
});

test("the network tabs follow the arrow keys and the issues summary goes to the field to fix", async ({ page }) => {
  await brain(page, { accounts: [alice, instaAcc] });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Words only");
  const all = page.getByRole("tab", { name: "All networks" });
  await expect(all).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Instagram" })).toHaveAccessibleName("Instagram (1 issue)");
  await all.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Bluesky" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Bluesky" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "Preview" })).toContainText("Alice");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Instagram" })).toBeFocused();
  await expect(page.getByRole("listitem").filter({ hasText: "Instagram needs at least one image or video." })).toBeVisible();
  await page.keyboard.press("Home");
  await expect(all).toBeFocused();

  const summary = page.getByRole("button", { name: "1 issue" });
  await page.getByRole("tab", { name: "Instagram" }).click();
  await summary.click();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  // The shared images are where Instagram's media comes from, so the link goes to the All tab's images.
  await page.getByRole("button", { name: "Instagram needs at least one image or video." }).click();
  await expect(all).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#media-shared")).toBeFocused();
});

const linkedinAcc = account("c4", "linkedin", "Alice on LinkedIn");

test("LinkedIn takes 3000 characters and no thread", async ({ page }) => {
  await brain(page, { accounts: [linkedinAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  const body = page.getByLabel("Post", { exact: true });
  await body.fill("a".repeat(3001));
  await expect(page.getByRole("alert").filter({ hasText: "1 over LinkedIn's limit of 3,000" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to thread" })).toHaveCount(0);
  await body.fill("a".repeat(3000));
  await expect(page.getByText("LinkedIn 3,000/3,000")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "linkedin", body: "a".repeat(3000) });
});

test("a first comment is offered on LinkedIn, counted and sent with the post", async ({ page }) => {
  await brain(page, { accounts: [linkedinAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("A claim");
  const comment = page.getByLabel("First comment", { exact: true });
  await comment.fill("a".repeat(1251));
  await expect(page.getByRole("alert").filter({ hasText: "1 over LinkedIn's first comment limit of 1,250" })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "LinkedIn takes a first comment of at most 1,250 characters." })).toBeVisible();
  expect(sent).toBeUndefined();
  await comment.fill("Sources: example.org");
  await expect(page.getByText("LinkedIn 20/1,250")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "linkedin", body: "A claim", first_comment: "Sources: example.org" });
});

test("link tags: off by default, the preview shows each link as the network gets it, and the post saves its own choice", async ({ page }) => {
  await brain(page, { accounts: [linkedinAcc] });
  let sent: Record<string, unknown> | undefined;
  const previews: Record<string, unknown>[] = [];
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.route("**/v1/team/utm-preview", (route) => {
    const body = route.request().postDataJSON();
    previews.push(body);
    const tagged = String(body.text).replace("https://example.com/a", "https://example.com/a?utm_source=linkedin&utm_medium=social&utm_campaign=spring");
    return route.fulfill({ json: { previews: Object.fromEntries(body.platforms.map((p: string) => [p, tagged])) } });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Read https://example.com/a now");
  const on = page.getByRole("checkbox", { name: "Tag links with UTM parameters" });
  await expect(on).not.toBeChecked();
  expect(previews).toEqual([]);
  await on.check();
  await page.getByLabel("Campaign for this post").fill("Spring");
  await expect(page.getByText("Links as each network gets them")).toBeVisible();
  await expect(page.getByText("https://example.com/a?utm_source=linkedin&utm_medium=social&utm_campaign=spring")).toBeVisible();
  expect(previews.at(-1)).toMatchObject({ text: "Read https://example.com/a now", platforms: ["linkedin"], utm: { on: true, campaign: "Spring" } });
  // Text a tag cannot carry is caught here.
  await page.getByLabel("Campaign for this post").fill("???");
  await expect(page.getByText("Use letters or digits.")).toBeVisible();
  await page.getByLabel("Campaign for this post").fill("Spring");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "linkedin", utm: { on: true, campaign: "Spring" } });
});

test("short links: off by default and nothing is sent; ticked, the post saves its own choice and keeps it", async ({ page }) => {
  await brain(page, { accounts: [linkedinAcc] });
  const sent: Record<string, unknown>[] = [];
  await page.route("**/v1/posts", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: post("p1", sent.at(-1)) });
  });
  await page.route("**/v1/posts/p1", (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: post("p1", sent.at(-1)) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Read https://example.com/a now");
  const on = page.getByRole("checkbox", { name: "Shorten links and count clicks" });
  await expect(on).not.toBeChecked();
  await expect(page.getByText("Off for the team. Each web link goes out as a socialreins.com/l/ link when the post publishes, and its clicks are counted.")).toBeAttached();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  // Left alone, the field is not in the request at all: brain takes the team's setting.
  expect(sent[0]).toMatchObject({ platform: "linkedin", body: "Read https://example.com/a now" });
  expect(sent[0]).not.toHaveProperty("short_links");
  await on.check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({ platform: "linkedin", short_links: true });
  // The post has its own setting now: it stays ticked, and a save that does not move it sends nothing again.
  await expect(on).toBeChecked();
  await page.getByLabel("Post", { exact: true }).fill("Read https://example.com/a today");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => sent.length).toBe(3);
  expect(sent[2]).not.toHaveProperty("short_links");
});

test("short links: the preview shows them and the count is of the text as it goes out", async ({ page }) => {
  await brain(page, { accounts: [alice] });
  await page.goto("/posts/new");
  const text = `${"a".repeat(240)} https://example.com/${"p".repeat(100)}`;
  await page.getByLabel("Post", { exact: true }).fill(text);
  await expect(page.getByRole("alert").filter({ hasText: "over Bluesky's limit of 300" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Shorten links and count clicks" }).check();
  await expect(page.getByRole("alert").filter({ hasText: "over Bluesky's limit" })).toHaveCount(0);
  const preview = page.getByRole("region", { name: /Preview/ });
  await expect(preview.getByText(/\/l\/\u2022{7}$/).first()).toBeVisible();
  await expect(preview.getByText("https://example.com/")).toHaveCount(0);
});

test("short links on for the team: a new post starts ticked, a group sends an unticked choice, and an older post keeps its own", async ({ page }) => {
  await brain(page, { accounts: [alice, linkedinAcc] });
  await page.route("**/auth/me", (route) => route.fulfill({ json: { ...me, current_team: { ...me.current_team, short_links: true } } }));
  let sent: Record<string, unknown> | undefined;
  const made = ["bluesky", "linkedin"].map((p) => post(`g-${p}`, { platform: p, group_id: "g1", body: "Read https://example.com/a", short_links: false }));
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: made } });
  });
  await page.route(/\/v1\/posts\?group_id=g1$/, (route) => route.fulfill({ json: made }));
  await page.route("**/v1/posts/p6", (route) => route.fulfill({ json: post("p6", { body: "Made before the switch" }) }));
  await page.goto("/posts/new");
  const on = page.getByRole("checkbox", { name: "Shorten links and count clicks" });
  await expect(on).toBeChecked();
  await expect(page.getByText("On for the team. Untick it to send this post's links as they are.")).toBeAttached();
  await page.getByLabel("Post", { exact: true }).fill("Read https://example.com/a");
  await on.uncheck();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => sent).toBeTruthy();
  expect(sent).toMatchObject({ platforms: ["bluesky", "linkedin"], short_links: false });
  // A post made before the team's switch has none, whatever the team says today.
  await page.goto("/posts/p6");
  await expect(page.getByLabel("Post", { exact: true })).toHaveValue("Made before the switch");
  await expect(on).not.toBeChecked();
});

test("a platform without first comments hides the box and a group sends empty overrides there", async ({ page }) => {
  await brain(page, { accounts: [alice, linkedinAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: [post("g-b", { group_id: "g1" }), post("g-l", { platform: "linkedin", group_id: "g1" })] } });
  });
  await page.goto("/posts/new");
  const to = page.getByRole("group", { name: "Post to" });
  // Bluesky alone has no first comment box.
  await to.getByRole("checkbox", { name: /LinkedIn/ }).uncheck();
  await expect(page.getByLabel("First comment", { exact: true })).toHaveCount(0);
  await to.getByRole("checkbox", { name: /LinkedIn/ }).check();
  await page.getByLabel("Post", { exact: true }).fill("Hello");
  await page.getByLabel("First comment", { exact: true }).fill("Sources");
  await expect(page.getByText("Bluesky can't post one, so it gets none.")).toBeAttached();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/g-b");
  expect(sent).toMatchObject({ platforms: ["bluesky", "linkedin"], first_comment: "Sources", overrides: { bluesky: { first_comment: "" } } });
});

test("a published post shows its first comment and whether each account posted it", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/posts/p7", (route) =>
    route.fulfill({
      json: post("p7", {
        platform: "linkedin",
        status: "published",
        published_at: "2026-11-03T08:00:00Z",
        first_comment: "Sources: example.org",
        targets: [target({ comment_status: "failed", comment_error: "Comment: LinkedIn refused it." })],
      }),
    }),
  );
  await page.goto("/posts/p7");
  await expect(page.getByRole("heading", { name: "First comment" })).toBeVisible();
  await expect(page.getByText("Sources: example.org")).toBeVisible();
  await expect(page.getByText(/First comment: not posted\. Comment: LinkedIn refused it\. It is not tried again/)).toBeVisible();
});

const facebookAcc = account("c7", "facebook", "Alice on Facebook");
const tiktokAcc = account("c8", "tiktok", "Alice on TikTok");
const creatorInfo = {
  nickname: "Ann Lee",
  username: "annlee",
  privacy_level_options: ["FOLLOWER_OF_CREATOR", "PUBLIC_TO_EVERYONE", "SELF_ONLY"],
  comment_disabled: false,
  duet_disabled: true,
  stitch_disabled: false,
  max_video_post_duration_sec: 600,
  can_post: true,
  reason: null as string | null,
};
const tiktokCreator = (page: Page, info: object | number) =>
  page.route("**/v1/connections/c8/tiktok", (route) => (typeof info === "number" ? route.fulfill({ status: info, json: { error: "tiktok_failed" } }) : route.fulfill({ json: info })));

test("a cover image is offered for exactly one video, checked and sent with the post", async ({ page }) => {
  await brain(page, { accounts: [youtubeAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  const cover = page.getByLabel("Cover image link");
  await expect(cover).toHaveCount(0);
  await page.getByLabel("Post", { exact: true }).fill("My title");
  await page.getByRole("button", { name: "Add image" }).click();
  // An image link has no cover, a video link does.
  await page.getByLabel("Image 1 link").fill("https://example.com/pic.png");
  await expect(cover).toHaveCount(0);
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await expect(cover).toBeVisible();
  await page.getByLabel("About the cover image").click();
  await expect(page.getByText("YouTube takes a JPEG or PNG")).toBeVisible();
  await expect(page.getByText("YouTube needs a verified channel")).toBeVisible();

  await cover.fill("http://example.com/cover.jpg");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The cover image needs a public https link." })).toBeVisible();
  expect(sent).toBeUndefined();
  await cover.fill("https://example.com/cover.jpg");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "youtube", media: ["https://example.com/clip.mp4"], cover: "https://example.com/cover.jpg" });
});

test("an Instagram trial reel is offered for one video, off until ticked, and sent with the post", async ({ page }) => {
  await brain(page, { accounts: [account("c9", "instagram", "Alice on Instagram")] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  const trial = page.getByRole("checkbox", { name: "Trial reel" });
  await page.getByLabel("Post", { exact: true }).fill("A reel");
  await page.getByRole("button", { name: "Add image" }).click();
  // An image has no trial reel, a video does, and it starts off.
  await page.getByLabel("Image 1 link").fill("https://example.com/pic.png");
  await expect(trial).toHaveCount(0);
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await expect(trial).not.toBeChecked();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent?.instagram).toBeUndefined();

  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("A reel");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await trial.check();
  await page.getByRole("radio", { name: /Keep as a trial/ }).check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "instagram", instagram: { trial_reel: "MANUAL" } });
});

test("a group sends the cover only to the platforms that take one and says so for the rest", async ({ page }) => {
  await brain(page, { accounts: [facebookAcc, tiktokAcc] });
  await tiktokCreator(page, creatorInfo);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: [post("g-f", { platform: "facebook", group_id: "g1" }), post("g-t", { platform: "tiktok", group_id: "g1" })] } });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Hello");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await page.getByLabel("Cover image link").fill("https://example.com/cover.png");
  await page.getByLabel("About the cover image").click();
  await expect(page.getByText("TikTok can't take one (TikTok can only pick a frame of the video), so it gets none.")).toBeVisible();
  // TikTok's settings live on its tab.
  await page.getByRole("tab", { name: "TikTok" }).click();
  await page.getByLabel("Who can view this video").selectOption("SELF_ONLY");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/g-f");
  expect(sent).toMatchObject({ platforms: ["facebook", "tiktok"], overrides: { facebook: { cover: "https://example.com/cover.png" } } });
  expect(sent).not.toHaveProperty("cover");
  expect(sent).not.toHaveProperty("overrides.tiktok");

  // TikTok alone has no cover field.
  await page.goto("/posts/new");
  await page.getByRole("group", { name: "Post to" }).getByRole("checkbox", { name: /Facebook/ }).uncheck();
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await expect(page.getByLabel("Cover image link")).toHaveCount(0);
});

test("a published post shows why its cover was not set, and tries it again", async ({ page }) => {
  await brain(page, { accounts: [youtubeAcc] });
  const video = (cover_error: string | null) =>
    post("p8", {
      platform: "youtube",
      status: "published",
      published_at: "2026-11-03T08:00:00Z",
      media: ["https://example.com/clip.mp4"],
      cover: "https://example.com/cover.jpg",
      targets: [target({ social_account_id: "c5", cover_error })],
    });
  const refused = "The video is up, but its cover image was not set. Cover: YouTube refused the custom thumbnail.";
  await page.route("**/v1/posts/p8", (route) => route.fulfill({ json: video(refused) }));
  const tries: string[] = [];
  await page.route("**/v1/posts/p8/cover/retry", (route) => {
    tries.push(route.request().method());
    return route.fulfill({ json: video(tries.length === 1 ? refused : null) });
  });
  await page.goto("/posts/p8");
  await expect(page.getByRole("heading", { name: "Cover image" })).toBeVisible();
  await expect(page.getByText("https://example.com/cover.jpg")).toBeVisible();
  await expect(page.getByText(`Cover image: ${refused}`)).toBeVisible();

  const again = page.getByRole("button", { name: "Try the cover again" });
  await again.click();
  await expect(page.getByText("The cover was not set. The reason is on this page.")).toBeVisible();
  await again.click();
  await expect(page.getByText("The cover is set.")).toBeVisible();
  await expect(again).toHaveCount(0);
  await expect(page.getByText(refused)).toHaveCount(0);
  expect(tries).toEqual(["POST", "POST"]);
});

test("a YouTube video goes up private unless another visibility is chosen", async ({ page }) => {
  await brain(page, { accounts: [youtubeAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("My title");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  const visibility = page.getByLabel("YouTube visibility");
  await expect(visibility).toHaveValue("private");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "youtube", youtube: { privacy: "private" } });

  // The saved draft keeps its choice, and a new one is sent.
  await expect(visibility).toHaveValue("private");
  await page.route("**/v1/posts/p1", (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    sent = route.request().postDataJSON();
    return route.fulfill({ json: post("p1", sent) });
  });
  await visibility.selectOption("public");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => (sent?.youtube as { privacy?: string } | undefined)?.privacy).toBe("public");
  await expect(visibility).toHaveValue("public");
});

test("a group gives the YouTube visibility to its YouTube post", async ({ page }) => {
  await brain(page, { accounts: [youtubeAcc, facebookAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: [post("g-y", { platform: "youtube", group_id: "g1" }), post("g-f", { platform: "facebook", group_id: "g1" })] } });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("My title");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await page.getByRole("tab", { name: "YouTube" }).click();
  await page.getByLabel("YouTube visibility").selectOption("unlisted");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/g-y");
  expect(sent).toMatchObject({ youtube: { privacy: "unlisted" } });
});

test("a published YouTube post shows its visibility", async ({ page }) => {
  await brain(page, { accounts: [youtubeAcc] });
  const published = (id: string, youtube: object | null) =>
    page.route(`**/v1/posts/${id}`, (route) =>
      route.fulfill({
        json: post(id, { platform: "youtube", status: "published", published_at: "2026-11-03T08:00:00Z", media: ["https://example.com/clip.mp4"], youtube, targets: [target({ social_account_id: "c5" })] }),
      }),
    );
  await published("p8", { privacy: "public" });
  await published("p9", null);
  const shown = page.getByRole("region", { name: "YouTube visibility" });
  await page.goto("/posts/p8");
  await expect(shown).toContainText("Public");
  await expect(page.getByRole("combobox", { name: "YouTube visibility" })).toHaveCount(0);
  // A post saved without a choice went up private.
  await page.goto("/posts/p9");
  await expect(shown).toContainText("Private");
});

const pinAcc = { ...account("c9", "pinterest", "Ann Pins"), handle: "annpins" };
const pinBoards = [
  { id: "111", name: "Recipes", privacy: "PUBLIC" },
  { id: "222", name: "Travel", privacy: "PROTECTED" },
];
const pinterestBoards = (page: Page, id = "c9") => page.route(`**/v1/connections/${id}/pinterest/boards`, (route) => route.fulfill({ json: { boards: pinBoards } }));

test("a pin goes to the picked board with its title and link, and the image's alt text", async ({ page }) => {
  await brain(page, { accounts: [pinAcc] });
  await pinterestBoards(page);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("A recipe worth saving");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/pie.jpg");
  const board = page.getByLabel("Board", { exact: true });
  await expect(board.getByRole("option", { name: "Travel (protected)" })).toHaveCount(1);
  // The account has no default board, so one must be chosen.
  await expect(page.getByText("This account has no default board, so choose one.")).toBeVisible();
  await board.selectOption("222");
  await page.getByLabel("Title (optional)").fill("  Apple pie  ");
  await page.getByLabel("Link (optional)").fill("https://example.com/pie");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "pinterest", body: "A recipe worth saving", pinterest: { board_id: "222", title: "Apple pie", link: "https://example.com/pie" } });
});

test("a pin without a board uses the account's default board", async ({ page }) => {
  await brain(page, { accounts: [{ ...pinAcc, default_board_id: "111", default_board_name: "Recipes" }] });
  await pinterestBoards(page);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Pasta");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/pasta.jpg");
  const board = page.getByLabel("Board", { exact: true });
  await expect(board.getByRole("option", { name: "Default board: Recipes" })).toHaveCount(1);
  await expect(page.getByText("This account has no default board")).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "pinterest", pinterest: { board_id: null, title: null, link: null } });
});

test("a pin needs an image, a title within 100 characters and a web link", async ({ page }) => {
  await brain(page, { accounts: [{ ...pinAcc, default_board_id: "111", default_board_name: "Recipes" }] });
  await pinterestBoards(page);
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Pasta");
  await page.getByLabel("Title (optional)").fill("t".repeat(101));
  await expect(page.getByText("101 of 100 characters")).toBeVisible();
  await page.getByLabel("Link (optional)").fill("ftp://example.com");
  await expect(page.getByText("Use a web address that starts with http:// or https://.")).toBeVisible();
  await expect(page.getByLabel("Title (optional)")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Link (optional)")).toHaveAttribute("aria-invalid", "true");
});

test("a group gives the Pinterest settings to its Pinterest post, and one account's boards are offered only for one account", async ({ page }) => {
  await brain(page, { accounts: [pinAcc, facebookAcc] });
  await pinterestBoards(page);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: [post("g-p", { platform: "pinterest", group_id: "g1" }), post("g-f", { platform: "facebook", group_id: "g1" })] } });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Pasta night");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/pasta.jpg");
  await page.getByRole("tab", { name: "Pinterest" }).click();
  await page.getByLabel("Board", { exact: true }).selectOption("111");
  await page.getByLabel("Title (optional)").fill("Pasta");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/g-p");
  expect(sent).toMatchObject({ pinterest: { board_id: "111", title: "Pasta", link: null } });
});

test("with several Pinterest accounts the pin uses each default board, and a saved board that is not listed stays visible", async ({ page }) => {
  const second = { ...account("c10", "pinterest", "Second Pins"), handle: "second", default_board_id: "111" };
  await brain(page, { accounts: [{ ...pinAcc, default_board_id: "111" }, second] });
  await pinterestBoards(page);
  await page.goto("/posts/new");
  await expect(page.getByText("This pin goes to 2 Pinterest accounts")).toBeVisible();
  await expect(page.getByLabel("Board", { exact: true })).toHaveCount(0);

  await brain(page, { accounts: [pinAcc] });
  await page.route("**/v1/posts/p9", (route) => route.fulfill({ json: post("p9", { platform: "pinterest", media: ["https://example.com/pie.jpg"], pinterest: { board_id: "999", title: null, link: null } }) }));
  await page.goto("/posts/p9");
  const board = page.getByLabel("Board", { exact: true });
  await expect(board.getByRole("option", { name: "Board 999 (not in the list)" })).toHaveCount(1);
  await expect(board).toHaveValue("999");
});

test("a saved pin shows its settings", async ({ page }) => {
  await brain(page, { accounts: [pinAcc] });
  await page.route("**/v1/posts/p8", (route) =>
    route.fulfill({
      json: post("p8", { platform: "pinterest", status: "published", published_at: "2026-11-03T08:00:00Z", media: ["https://example.com/pie.jpg"], pinterest: { board_id: "222", title: "Apple pie", link: "https://example.com/pie" }, targets: [target({ social_account_id: "c9" })] }),
    }),
  );
  await page.goto("/posts/p8");
  const shown = page.getByRole("region", { name: "Pinterest settings" });
  await expect(shown).toContainText("Board 222");
  await expect(shown).toContainText("Title: Apple pie");
  await expect(shown).toContainText("Link: https://example.com/pie");
});

const xAcc = { ...account("c6", "x", "Ann on X"), handle: "ann_lee" };

test("X counts its own way, takes four images and a thread", async ({ page }) => {
  await brain(page, { accounts: [xAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  const body = page.getByLabel("Post", { exact: true });
  const over = (text: string) => page.getByRole("alert").filter({ hasText: text });

  // A link counts 23 however long it is, a Japanese character 2.
  await body.fill(`${"a".repeat(256)} https://example.com/${"b".repeat(80)}`);
  await expect(page.getByText("X 280/280")).toBeVisible();
  await body.fill(`${"a".repeat(257)} https://example.com/${"b".repeat(80)}`);
  await expect(over("1 over X's limit of 280")).toBeVisible();
  await body.fill("日".repeat(141));
  await expect(page.getByText("X 282/280")).toBeVisible();
  await body.fill("日".repeat(140));
  await expect(page.getByText("X 280/280")).toBeVisible();
  // With one network the media rules sit in the same disclosure as with tabs.
  await page.getByLabel("About images").click();
  await expect(page.getByText(/X takes up to 4 JPEG, PNG or WebP images, or one GIF or MP4 or MOV video\./)).toBeVisible();
  await page.keyboard.press("Escape");

  // Four images at most.
  await body.fill("Hello X");
  for (const n of [1, 2, 3, 4]) {
    await page.getByRole("button", { name: "Add image" }).click();
    await page.getByLabel(`Image ${n} link`).fill(`https://example.com/${n}.png`);
  }
  await expect(page.getByRole("button", { name: "Add image" })).toHaveCount(0);

  // Threads are allowed.
  await page.getByRole("button", { name: "Add to thread" }).click();
  await page.getByRole("textbox", { name: "Post 2" }).fill("Two");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({
    platform: "x",
    body: "Hello X",
    media: [1, 2, 3, 4].map((n) => `https://example.com/${n}.png`),
    thread: [{ body: "Two", media: [] }],
  });
});

const youtubeAcc = account("c5", "youtube", "Ann on YouTube");

test("YouTube needs one video and takes its title from the first line", async ({ page }) => {
  await brain(page, { accounts: [youtubeAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  const body = page.getByLabel("Post", { exact: true });
  const warning = (text: string) => page.getByRole("listitem").filter({ hasText: text });
  const over = (text: string) => page.getByRole("alert").filter({ hasText: text });

  // What YouTube needs shows before anything is typed.
  await expect(warning("YouTube needs a title: write it as the first line of the post.")).toBeVisible();
  await expect(warning("YouTube needs one MP4 or MOV video: add its link.")).toBeVisible();
  // With one network the media rules sit in the same disclosure as with tabs.
  await page.getByLabel("About images").click();
  await expect(page.getByText("YouTube takes exactly one MP4 or MOV video.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to thread" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The first line is counted as the title in characters, the rest as the description in bytes.
  await body.fill(`${"a".repeat(101)}\nAbout it`);
  await expect(page.getByText("YouTube title 101/100")).toBeVisible();
  await expect(over("1 over YouTube title's limit of 100 characters")).toBeVisible();
  await body.fill(`My title\n${"é".repeat(2501)}`);
  await expect(page.getByText("YouTube description 5,002/5,000 bytes")).toBeVisible();
  await expect(over("2 over YouTube description's limit of 5,000 bytes")).toBeVisible();
  await body.fill("a <b> c");
  await expect(warning("YouTube doesn't allow < or > in a title or description.")).toBeVisible();
  await body.fill("My title\nSecond line");
  await expect(page.getByText("YouTube title 8/100")).toBeVisible();
  await expect(page.getByText("YouTube description 11/5,000 bytes")).toBeVisible();
  await expect(warning("YouTube needs a title")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Preview" }).locator("xpath=..").getByText("My title", { exact: true })).toBeVisible();

  // Without the video nothing is sent.
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(over("YouTube needs one MP4 or MOV video: add its link.")).toBeVisible();
  expect(sent).toBeUndefined();

  // One video at most: the add button goes once it is there.
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await expect(page.getByRole("button", { name: "Add image" })).toHaveCount(0);
  await expect(warning("YouTube needs one MP4 or MOV video")).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "youtube", body: "My title\nSecond line", media: ["https://example.com/clip.mp4"], thread: [] });
});

test("each platform can have its own text, counted against its own limit", async ({ page }) => {
  await brain(page, { accounts: [alice, threadsAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      json: { group_id: "g1", posts: [post("g-b", { platform: "bluesky", group_id: "g1", body: "Short" }), post("g-t", { platform: "threads", group_id: "g1" })] },
    });
  });
  await page.goto("/posts/new");
  const body = page.getByLabel("Post", { exact: true });
  await body.fill("a".repeat(301));
  await expect(page.getByRole("alert").filter({ hasText: "1 over Bluesky's limit of 300" })).toBeVisible();
  await expect(body).toHaveAttribute("aria-invalid", "true");

  // The Bluesky tab holds its own text; it has an issue while the shared text is too long for it.
  const bskyTab = page.getByRole("tab", { name: "Bluesky" });
  await expect(bskyTab).toHaveAccessibleName("Bluesky (1 issue)");
  await bskyTab.click();
  await page.getByRole("button", { name: "Customize for Bluesky" }).click();
  const own = page.getByRole("textbox", { name: "Bluesky text" });
  await expect(own).toBeFocused();
  await expect(own).toHaveValue("a".repeat(301));
  await own.fill("Short");
  await expect(page.getByText("Bluesky 5/300")).toBeVisible();
  await expect(bskyTab).toHaveAccessibleName("Bluesky");
  await page.getByRole("tab", { name: "All networks" }).click();
  await expect(page.getByText("Threads 301/500")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "over" })).toHaveCount(0);
  await expect(body).not.toHaveAttribute("aria-invalid", "true");
  // The All tab notes the custom text and links to its tab.
  await page.getByRole("button", { name: "Custom text on Bluesky" }).click();
  await expect(bskyTab).toBeFocused();
  await expect(bskyTab).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Use the main post on Bluesky" }).click();
  await expect(page.getByRole("button", { name: "Customize for Bluesky" })).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "1 over Bluesky's limit" })).toBeVisible();
  await page.getByRole("button", { name: "Customize for Bluesky" }).click();
  await own.fill("Short");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Saved 2 drafts, one per platform.")).toBeVisible();
  expect(sent).toMatchObject({ platforms: ["bluesky", "threads"], body: "a".repeat(301), overrides: { bluesky: { body: "Short" } } });
  await expect(page).toHaveURL("/t/acme22/posts/g-b");
  await expect(page.getByLabel("Post", { exact: true })).toHaveValue("Short");
  await expect(page.getByRole("region", { name: "Same post on other platforms" }).getByRole("link", { name: "Threads post" })).toBeVisible();
});

test("each platform can have its own media, or none, in place of the shared images", async ({ page }) => {
  await brain(page, { accounts: [alice, threadsAcc, instaAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/post-groups", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      status: 201,
      json: { group_id: "g1", posts: [post("g-b", { platform: "bluesky", group_id: "g1" }), post("g-t", { platform: "threads", group_id: "g1" }), post("g-i", { platform: "instagram", group_id: "g1" })] },
    });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("One post, three styles");
  // Instagram needs media, so with none shared it warns until it has its own.
  await expect(page.getByText("Instagram needs", { exact: false }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Instagram" }).click();
  await page.getByRole("button", { name: "Different media for Instagram" }).click();
  const insta = page.getByRole("group", { name: "Instagram media" });
  await expect(insta).toBeFocused();
  await insta.getByRole("button", { name: "Add image" }).click();
  await insta.getByLabel("Image 1 link").fill("https://example.com/slide-1.mp4");
  await insta.getByRole("button", { name: "Add image" }).click();
  await insta.getByLabel("Image 2 link").fill("https://example.com/slide-2.jpg");
  await expect(page.getByText("Instagram needs", { exact: false })).toHaveCount(0);

  // The shared image goes to Threads; Bluesky gets its own empty list, so it posts text only.
  await page.getByRole("tab", { name: "All networks" }).click();
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/one.png");
  await page.getByRole("tab", { name: "Bluesky" }).click();
  await page.getByRole("button", { name: "Different media for Bluesky" }).click();
  const bsky = page.getByRole("group", { name: "Bluesky media" });
  // It starts as a copy of the shared images.
  await expect(bsky.getByLabel("Image 1 link")).toHaveValue("https://example.com/one.png");
  await bsky.getByRole("button", { name: "Remove image 1 for Bluesky" }).click();

  // Closing a box goes back to the shared images.
  await page.getByRole("tab", { name: "Threads" }).click();
  await page.getByRole("button", { name: "Different media for Threads" }).click();
  await page.getByRole("button", { name: "Use the main images on Threads" }).click();
  await expect(page.getByRole("button", { name: "Different media for Threads" })).toBeFocused();

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Saved 3 drafts, one per platform.")).toBeVisible();
  expect(sent).toMatchObject({
    platforms: ["bluesky", "threads", "instagram"],
    media: ["https://example.com/one.png"],
    overrides: { bluesky: { media: [] }, instagram: { media: ["https://example.com/slide-1.mp4", "https://example.com/slide-2.jpg"] } },
  });
  expect((sent!.overrides as Record<string, unknown>).threads).toBeUndefined();
});

test("custom text no longer counts once its platform is the only one left", async ({ page }) => {
  await brain(page, { accounts: [alice, threadsAcc] });
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Main words");
  await page.getByRole("tab", { name: "Bluesky" }).click();
  await page.getByRole("button", { name: "Customize for Bluesky" }).click();
  await page.getByRole("textbox", { name: "Bluesky text" }).fill("Own words");
  await page.getByRole("group", { name: "Post to" }).getByRole("checkbox", { name: /Threads/ }).uncheck();
  await expect(page.getByRole("textbox", { name: "Bluesky text" })).toHaveCount(0);
  await expect(page.getByText("Bluesky 10/300")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "bluesky", body: "Main words" });
});

test("a group publish that stops partway names what is left and carries on", async ({ page }) => {
  await brain(page, { accounts: [alice, threadsAcc, instaAcc] });
  const platformsById: Record<string, string> = { "g-b": "bluesky", "g-t": "threads", "g-i": "instagram" };
  let state: Post[] = [];
  const published: string[] = [];
  let refused = false;
  await page.route("**/v1/post-groups", (route) => {
    state = Object.entries(platformsById).map(([id, platform]) => post(id, { platform, group_id: "g1", media: ["https://example.com/a.jpg"] }));
    return route.fulfill({ status: 201, json: { group_id: "g1", posts: state } });
  });
  await page.route(/\/v1\/posts\/g-.\/publish$/, (route) => {
    const id = route.request().url().split("/").at(-2)!;
    published.push(id);
    if (id === "g-t" && !refused) {
      refused = true;
      return route.fulfill({ status: 429, json: { error: "rate_limited" } });
    }
    state = state.map((p) => (p.id === id ? { ...p, status: "queued" } : p));
    return route.fulfill({ status: 202, json: state.find((p) => p.id === id) });
  });
  // Brain keeps them queued, so the page does not settle while the test looks.
  await page.route(/\/v1\/posts\?group_id=g1$/, (route) => route.fulfill({ json: state }));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Hello all");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/a.jpg");
  await page.getByRole("button", { name: "Publish now" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Too many publish" })).toBeVisible();
  await expect(page.getByText("Not published yet on Threads and Instagram.")).toBeVisible();
  expect(published).toEqual(["g-b", "g-t"]);
  await page.getByRole("button", { name: "Publish the rest" }).click();
  await expect(page.getByText(/Not published yet/)).toHaveCount(0);
  expect(published).toEqual(["g-b", "g-t", "g-t", "g-i"]);
  await expect(page.getByRole("tab", { name: /Publishing/ })).toHaveCount(3);
});

test("calendar shows the versions of one post as one line, marked with each platform", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).searchParams.get("status") === "draft"
          ? []
          : ["bluesky", "instagram"].map((p) => post(`p-${p}`, { platform: p, group_id: "g1", status: "scheduled", scheduled_at: "2026-11-12T09:30:00Z", body: "Launch day" })),
    }),
  );
  await page.goto("/calendar");
  const table = page.getByRole("table", { name: "Posts in November 2026" });
  await expect(table.getByRole("link", { name: /Launch day$/ })).toHaveCount(1);
  await expect(table.getByRole("link", { name: /^Scheduled: 10:30.*Bluesky: Instagram: Launch day$/ })).toHaveAttribute("href", "/t/acme22/posts/p-bluesky");
});

// A group of posts, one per platform, with the given statuses. POST /v1/post-groups/g1/takedown takes the published
// ones down, except where `refuse` names a post's first answer; TikTok never comes down. Opens the Bluesky post;
// returns the post ids each take-down call took down.
async function groupPage(page: Page, statuses: Record<string, string>, refuse: Record<string, string> = {}) {
  await brain(page, { accounts: [alice, threadsAcc, instaAcc] });
  const platforms: Record<string, string> = { "g-b": "bluesky", "g-t": "threads", "g-i": "instagram", "g-k": "tiktok" };
  let state: Post[] = Object.entries(statuses).map(([id, status]) =>
    post(id, { platform: platforms[id], group_id: "g1", status, published_at: status === "published" ? "2026-11-03T08:00:00Z" : null }),
  );
  const calls: string[][] = [];
  await page.route(/\/v1\/posts\/g-.$/, (route) => {
    const id = route.request().url().split("/").at(-1)!;
    return route.fulfill({ json: state.find((p) => p.id === id) });
  });
  await page.route(/\/v1\/posts\?group_id=g1$/, (route) => route.fulfill({ json: state }));
  await page.route(/\/v1\/post-groups\/g1\/takedown$/, (route) => {
    const tried: string[] = [];
    const results = state.map((p) => {
      const r = { post_id: p.id, platform: p.platform, state: "failed", message: null as string | null };
      if (p.status === "deleted") r.state = "already_gone";
      else if (p.status !== "published") r.state = "not_published";
      else if (p.platform === "tiktok") r.message = "TikTok does not let other apps delete posts. Delete the post in the TikTok app if it is still up.";
      else if (refuse[p.id]) {
        r.message = refuse[p.id]!;
        delete refuse[p.id];
      } else {
        tried.push(p.id);
        r.state = "taken_down";
      }
      return r;
    });
    state = state.map((p) => (tried.includes(p.id) ? { ...p, status: "deleted" } : p));
    calls.push(tried);
    return route.fulfill({ json: { group_id: "g1", posts: state, results } });
  });
  await page.goto("/posts/g-b");
  return calls;
}

test("take down all asks once, names the platforms and takes the group down in one call", async ({ page }) => {
  const calls = await groupPage(page, { "g-b": "published", "g-t": "published", "g-i": "published" });
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down all" }).click();
  await expect(page.getByText("Take these 3 posts down from Bluesky, Threads, and Instagram?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Yes, take them all down" })).toBeFocused();
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "Yes, take them all down" }).click();
  const report = page.getByRole("status").filter({ hasText: "Taken down from Bluesky, Threads, and Instagram." });
  await expect(report).toBeFocused();
  await expect(report.getByRole("listitem")).toHaveText(["Bluesky: taken down", "Threads: taken down", "Instagram: taken down"]);
  expect(calls).toEqual([["g-b", "g-t", "g-i"]]);
  await expect(page.getByRole("button", { name: "Take down all" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /Taken down/ })).toHaveCount(3);
});

test("take down all names the platforms still up after a failure and retries only those", async ({ page }) => {
  const calls = await groupPage(
    page,
    { "g-b": "published", "g-t": "published", "g-i": "published" },
    { "g-t": "Threads token expired. Reconnect, then try again." },
  );
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down all" }).click();
  await page.getByRole("button", { name: "Yes, take them all down" }).click();
  const report = page.getByRole("alert").filter({ hasText: "Still to take down: Threads." });
  await expect(report).toBeFocused();
  await expect(report).toContainText("Taken down from Bluesky and Instagram.");
  await expect(report.getByRole("listitem")).toHaveText(["Bluesky: taken down", "Threads: Threads token expired. Reconnect, then try again.", "Instagram: taken down"]);
  expect(calls).toEqual([["g-b", "g-i"]]);
  await report.getByRole("button", { name: "Retry Threads" }).click();
  const done = page.getByRole("status").filter({ hasText: "Taken down from Bluesky, Threads, and Instagram." });
  await expect(done).toBeFocused();
  expect(calls).toEqual([["g-b", "g-i"], ["g-t"]]);
  await expect(page.getByRole("button", { name: /Retry/ })).toHaveCount(0);
});

test("take down all leaves posts that are not published alone, and is hidden when none is", async ({ page }) => {
  const calls = await groupPage(page, { "g-b": "published", "g-t": "draft", "g-i": "failed" });
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down all" }).click();
  await expect(page.getByText("Take this post down from Bluesky?").first()).toBeVisible();
  await page.getByRole("button", { name: "Yes, take it down" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Taken down from Bluesky." })).toBeFocused();
  expect(calls).toEqual([["g-b"]]);
  await expect(page.getByRole("button", { name: "Take down all" })).toHaveCount(0);
});

test("take down all is hidden when no post of the group is published", async ({ page }) => {
  const calls = await groupPage(page, { "g-b": "draft", "g-t": "scheduled", "g-i": "failed" });
  await expect(page.getByRole("region", { name: "Same post on other platforms" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Take down all" })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("take down all leaves TikTok out and says where to delete it", async ({ page }) => {
  const calls = await groupPage(page, { "g-b": "published", "g-t": "published", "g-k": "published" });
  const hint = "TikTok does not let other apps delete a post. Delete it in the TikTok app.";
  await expect(page.getByText(hint)).toBeVisible();
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down all" }).click();
  await expect(page.getByText("Take these 2 posts down from Bluesky and Threads?")).toBeVisible();
  await page.getByRole("button", { name: "Yes, take them all down" }).click();
  const report = page.getByRole("status").filter({ hasText: "Taken down from Bluesky and Threads." });
  await expect(report.getByRole("listitem")).toHaveText(["Bluesky: taken down", "Threads: taken down"]);
  await expect(page.getByRole("button", { name: "Take down all" })).toHaveCount(0);
  await expect(page.getByText(hint)).toBeVisible();
  expect(calls).toEqual([["g-b", "g-t"]]);
});

test("a group with only TikTok still up has no Take down all", async ({ page }) => {
  await groupPage(page, { "g-b": "deleted", "g-t": "deleted", "g-k": "published" });
  await expect(page.getByText("TikTok does not let other apps delete a post. Delete it in the TikTok app.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Take down all" })).toHaveCount(0);
});

test("the editor warns when a ticked platform's account needs a reconnect", async ({ page }) => {
  const soon = { ...threadsAcc, status: "expiring", token_expires_at: "2026-11-20T10:00:00Z" };
  const gone = { ...instaAcc, status: "reconnect" };
  await brain(page, { accounts: [alice, soon, gone] });
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/posts/new");
  const notice = page.getByRole("region", { name: "An account needs reconnecting" });
  await expect(notice.getByRole("listitem")).toHaveCount(2);
  await expect(notice).toContainText("Alice on Threads");
  await expect(notice).toContainText("Alice on Instagram needs reconnecting");
  // This test's user is a member: told who can fix it, no Reconnect link.
  await expect(notice).toContainText("Ask a team owner or admin to reconnect it.");
  await expect(notice.getByRole("link")).toHaveCount(0);
  // Unticking a platform drops its account from the notice.
  const to = page.getByRole("group", { name: "Post to" });
  await to.getByRole("checkbox", { name: /Instagram/ }).uncheck();
  await expect(notice.getByRole("listitem")).toHaveCount(1);
  await to.getByRole("checkbox", { name: /Threads/ }).uncheck();
  await expect(notice).toHaveCount(0);
});

test("media a platform likely won't take is hinted before save, and brain's media refusals read plainly", async ({ page }) => {
  await brain(page, { accounts: [tiktokAcc] });
  await tiktokCreator(page, creatorInfo);
  let creates = 0;
  await page.route("**/v1/posts", (route) => {
    creates++;
    return route.fulfill({ status: 422, json: { error: "tiktok_privacy_not_offered", platform: "tiktok", detail: "TikTok does not offer SELF_ONLY to @ann." } });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Clip");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 2 link").fill("https://example.com/a.jpg");
  await expect(page.getByText("TikTok takes one MP4 or MOV video, or photos, not both.").first()).toBeVisible();
  await page.getByLabel("Image 2 link").fill("https://example.com/a.gif");
  await expect(page.getByText("TikTok takes one MP4 or MOV video, or JPEG, PNG or WebP photos.").first()).toBeVisible();

  // The hints never block a save: brain reads the files and has the last word.
  await page.getByLabel("Who can view this video").selectOption("SELF_ONLY");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "TikTok doesn't offer that visibility to this account now" })).toBeVisible();
  expect(creates).toBe(1);
});

test("TikTok settings: privacy is chosen, the disclosure and consent follow TikTok's rules, and it is all sent", async ({ page }) => {
  await brain(page, { accounts: [tiktokAcc] });
  await tiktokCreator(page, creatorInfo);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Clip");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await expect(page.getByText("Ann Lee", { exact: true })).toBeVisible();
  await expect(page.getByText("up to 10 minutes")).toBeVisible();

  // Nothing is chosen for the user: no level, no interaction, no disclosure.
  const privacy = page.getByLabel("Who can view this video");
  await expect(privacy).toHaveValue("");
  await expect(page.locator("#tiktok-privacy-note")).toHaveText("Only the options TikTok offers this account are listed.");
  await expect(page.locator("#tiktok-audit-note")).toContainText("has not passed its audit private");
  await expect(privacy).toHaveAccessibleDescription(/Only the options TikTok offers.*has not passed its audit/);
  await expect(privacy.getByRole("option")).toHaveText(["Select who can view this video", "Followers", "Everyone", "Only me"]);
  for (const name of ["Comment", "Stitch"]) await expect(page.getByLabel(name)).not.toBeChecked();
  // Duets are off in the creator's TikTok settings, so the box is greyed out.
  await expect(page.getByLabel(/^Duet/)).toBeDisabled();
  await expect(page.getByRole("switch", { name: "Disclose post content" })).not.toBeChecked();
  await expect(page.getByText("By posting, you agree to TikTok's Music Usage Confirmation.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Music Usage Confirmation" })).toHaveAttribute("href", "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en");

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Choose who can view the TikTok post." })).toBeVisible();
  expect(sent).toBeUndefined();

  // An unfinished disclosure stops publishing before a privacy level is chosen too.
  const publish = page.getByRole("button", { name: "Publish now" });
  await page.getByRole("switch", { name: "Disclose post content" }).check();
  await expect(publish).toBeDisabled();
  await expect(publish).toHaveAttribute("title", "You need to indicate if your content promotes yourself, a third party, or both.");
  await page.getByRole("switch", { name: "Disclose post content" }).uncheck();
  await expect(publish).toBeEnabled();

  // The disclosure needs one of its two boxes; Branded content adds the policy and cannot be private.
  await privacy.selectOption("SELF_ONLY");
  await expect(publish).toBeEnabled();
  await page.getByRole("switch", { name: "Disclose post content" }).check();
  // TikTok's guidelines: nothing can be published until one is ticked, and the button says why on hover.
  for (const name of ["Publish now", "Schedule"]) {
    const button = page.getByRole("button", { name, exact: true });
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("title", "You need to indicate if your content promotes yourself, a third party, or both.");
  }
  await expect(page.getByRole("alert").filter({ hasText: "You need to indicate if your content promotes yourself, a third party, or both." })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "You need to indicate" }).first()).toBeVisible();
  expect(sent).toBeUndefined();
  await expect(page.getByLabel("Branded content")).toBeDisabled();
  await privacy.selectOption("PUBLIC_TO_EVERYONE");
  await page.getByLabel("Your brand").check();
  await expect(publish).toBeEnabled();
  await expect(publish).not.toHaveAttribute("title");
  await expect(page.getByText("labeled as 'Promotional content'")).toBeVisible();
  await page.getByLabel("Branded content").check();
  await expect(page.getByText("labeled as 'Paid partnership'")).toBeVisible();
  await expect(privacy.getByRole("option", { name: "Only me" })).toBeDisabled();
  await expect(page.locator("#tiktok-privacy-note")).toHaveText("Branded content visibility cannot be set to private.");
  await expect(page.getByText("By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Branded Content Policy" })).toHaveAttribute("href", "https://www.tiktok.com/legal/page/global/bc-policy/en");

  await page.getByLabel("Comment").check();
  await page.getByLabel("This video is AI-generated").check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({
    platform: "tiktok",
    tiktok: {
      privacy_level: "PUBLIC_TO_EVERYONE",
      allow_comment: true,
      allow_duet: false,
      allow_stitch: false,
      commercial_content: true,
      your_brand: true,
      branded_content: true,
      ai_generated: true,
    },
  });
});

test("TikTok settings: photos have no duet or stitch, and an account that cannot post blocks saving", async ({ page }) => {
  await brain(page, { accounts: [tiktokAcc] });
  await tiktokCreator(page, { ...creatorInfo, can_post: false, reason: "This TikTok account reached its limit of posts for the day." });
  let sent = false;
  await page.route("**/v1/posts", (route) => {
    sent = true;
    return route.fulfill({ status: 201, json: post("p1") });
  });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Photos");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/a.jpg");
  await expect(page.getByLabel("Who can view this photo")).toBeVisible();
  await expect(page.getByLabel("Comment")).toBeVisible();
  await expect(page.getByLabel(/^Duet/)).toHaveCount(0);
  await expect(page.getByLabel("Stitch")).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "reached its limit of posts for the day. Try again later." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish now" })).toBeDisabled();
  await page.getByLabel("Who can view this photo").selectOption("SELF_ONLY");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "reached its limit of posts for the day. Try again later." }).last()).toBeVisible();
  expect(sent).toBe(false);
});

// The bytes are a WebM, which every test browser plays: a browser goes by what the server says a file is, not by its name.
const clip = (page: Page) =>
  page.route("https://example.com/clip.mp4", (route) => route.fulfill({ path: "public/demo/comments-inbox.webm", contentType: "video/webm" }));

test("the preview plays the post's video, and a video longer than the TikTok account may post cannot be published", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Playwright's WebKit does not play a file a test serves whole");
  await clip(page);
  await brain(page, { accounts: [tiktokAcc] });
  await tiktokCreator(page, { ...creatorInfo, max_video_post_duration_sec: 1 });
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Clip");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  const video = page.getByRole("region", { name: /^Preview/ }).locator("video");
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await expect(page.getByRole("alert").filter({ hasText: /This video is .* long\. TikTok lets this account post videos up to 1 second\./ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish now" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save draft" })).toBeEnabled();
});

test("a video the TikTok account may post can be published", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Playwright's WebKit does not play a file a test serves whole");
  await clip(page);
  await brain(page, { accounts: [tiktokAcc] });
  await tiktokCreator(page, creatorInfo);
  await page.goto("/posts/new");
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  const video = page.getByRole("region", { name: /^Preview/ }).locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await expect(page.getByText(/This video is .* long/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Publish now" })).toBeEnabled();
});

test("TikTok settings: an account that cannot be read says so and can be tried again", async ({ page }) => {
  await brain(page, { accounts: [tiktokAcc] });
  let calls = 0;
  await page.route("**/v1/connections/c8/tiktok", (route) => {
    calls += 1;
    return calls === 1 ? route.fulfill({ status: 502, json: { error: "tiktok_failed" } }) : route.fulfill({ json: creatorInfo });
  });
  await page.goto("/posts/new");
  await expect(page.getByText("The TikTok account couldn't be read.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByLabel("Who can view this video")).toBeVisible();
});

test("a saved TikTok post shows its settings and a draft loads them", async ({ page }) => {
  await brain(page, { accounts: [tiktokAcc] });
  await tiktokCreator(page, creatorInfo);
  const settings = { privacy_level: "FOLLOWER_OF_CREATOR", allow_comment: true, allow_duet: false, allow_stitch: false, commercial_content: true, your_brand: false, branded_content: true, ai_generated: true };
  await page.route("**/v1/posts/p20", (route) =>
    route.fulfill({ json: post("p20", { platform: "tiktok", status: "published", published_at: "2026-11-03T08:00:00Z", media: ["https://example.com/clip.mp4"], tiktok: settings, targets: [target({ social_account_id: "c8" })] }) }),
  );
  await page.route("**/v1/posts/p21", (route) => route.fulfill({ json: post("p21", { platform: "tiktok", media: ["https://example.com/clip.mp4"], tiktok: settings }) }));
  await page.goto("/posts/p20");
  await expect(page.getByRole("heading", { name: "TikTok settings" })).toBeVisible();
  await expect(page.getByText("Visible to: Followers. Allowed: comments. Disclosed as a paid partnership. Marked as AI-generated.")).toBeVisible();
  await page.goto("/posts/p21");
  await expect(page.getByLabel("Who can view this video")).toHaveValue("FOLLOWER_OF_CREATOR");
  await expect(page.getByLabel("Comment")).toBeChecked();
  await expect(page.getByLabel("Branded content")).toBeChecked();
});

test("the versions of a saved post that can still change open on one form and are saved together", async ({ page }) => {
  await brain(page, { accounts: [alice, threadsAcc, instaAcc] });
  const a = "https://example.com/a.jpg";
  let state: Post[] = [
    post("g-b", { platform: "bluesky", group_id: "g1", body: "Hello", media: [a] }),
    post("g-t", { platform: "threads", group_id: "g1", body: "Hello", media: [a] }),
    post("g-i", { platform: "instagram", group_id: "g1", body: "Insta words", media: ["https://example.com/b.jpg"] }),
  ];
  const sent: Record<string, Record<string, unknown>> = {};
  await page.route(/\/v1\/posts\?group_id=g1$/, (route) => route.fulfill({ json: state }));
  await page.route(/\/v1\/posts\/g-.$/, (route) => {
    const id = route.request().url().split("/").at(-1)!;
    if (route.request().method() !== "PUT") return route.fulfill({ json: state.find((p) => p.id === id) });
    sent[id] = route.request().postDataJSON();
    // Threads is refused the first time, to show the others are kept.
    if (id === "g-t" && sent[id]!.body === "Too long") return route.fulfill({ status: 422, json: { error: "too_long" } });
    state = state.map((p) => (p.id === id ? { ...p, ...sent[id] } : p));
    return route.fulfill({ json: state.find((p) => p.id === id) });
  });
  await page.goto("/posts/g-b");
  // One version at a time to start with.
  await expect(page.getByRole("textbox", { name: "Instagram text" })).toHaveCount(0);
  await page.getByRole("button", { name: "Change all 3 versions together" }).click();
  await expect(page.getByLabel("Post", { exact: true })).toHaveValue("Hello");
  // Instagram differs from the open version, so its tab shows its own text and media; Threads does not.
  await expect(page.getByRole("button", { name: "Custom text and media on Instagram" })).toBeVisible();
  await page.getByRole("tab", { name: "Instagram" }).click();
  await expect(page.getByRole("textbox", { name: "Instagram text" })).toHaveValue("Insta words");
  await expect(page.getByRole("group", { name: "Instagram media" })).toBeVisible();
  await page.getByRole("tab", { name: "Threads" }).click();
  await expect(page.getByRole("textbox", { name: "Threads text" })).toHaveCount(0);
  await page.getByRole("tab", { name: "All networks" }).click();
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);

  await page.getByLabel("Post", { exact: true }).fill("Too long");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Saved Bluesky. Threads takes at most 500 characters, where an emoji counts as its UTF-8 bytes (4 for most). Fix it and save again" })).toBeVisible();

  await page.getByLabel("Post", { exact: true }).fill("Hello again");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Saved 3 drafts, one per platform.")).toBeVisible();
  expect(sent["g-b"]).toMatchObject({ platform: "bluesky", body: "Hello again", media: [a] });
  expect(sent["g-t"]).toMatchObject({ platform: "threads", body: "Hello again", media: [a] });
  expect(sent["g-i"]).toMatchObject({ platform: "instagram", body: "Insta words", media: ["https://example.com/b.jpg"] });
  // The form stays on the whole post, and can go back to one version.
  await page.getByRole("tab", { name: "Instagram" }).click();
  await expect(page.getByRole("textbox", { name: "Instagram text" })).toHaveValue("Insta words");
  await page.getByRole("button", { name: "Change only the Bluesky version" }).click();
  await expect(page.getByRole("textbox", { name: "Instagram text" })).toHaveCount(0);
  await expect(page.getByLabel("Post", { exact: true })).toHaveValue("Hello again");
});

test("a busy calendar day shows 3 posts and +N more with the whole day, and weeks keep one height", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await brain(page);
  const busy = Array.from({ length: 8 }, (_, i) =>
    post(`p-${i}`, {
      status: "published",
      scheduled_at: `2026-11-12T0${i + 1}:00:00Z`,
      published_at: `2026-11-12T0${i + 1}:00:00Z`,
      body: `Busy post ${i}`,
      targets: [target({ id: `tg-${i}`, remote_url: `https://bsky.app/post/${i}` })],
    }),
  );
  await page.route(/\/v1\/posts(\?.*)?$/, (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).searchParams.get("status") === "draft"
          ? []
          : [...busy, post("p-quiet", { status: "scheduled", scheduled_at: "2026-11-20T09:00:00Z", body: "Quiet day" })],
    }),
  );
  await page.goto("/calendar");
  const table = page.getByRole("table", { name: "Posts in November 2026" });
  await expect(table.getByRole("link", { name: /Busy post/ })).toHaveCount(3);
  await expect(table.getByRole("link", { name: /^Published: .*Busy post 0$/ })).toHaveAttribute("href", "/t/acme22/posts/p-0");
  const more = table.getByRole("button", { name: "Show all 8 posts on Thursday, November 12" });
  await expect(more).toHaveText("+5 more");

  const heights = await table.locator("tbody tr").evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().height));
  expect(heights.length).toBeGreaterThan(3);
  // Within the one pixel the table's collapsed borders add or take away.
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);

  await more.click();
  const day = page.getByRole("dialog", { name: /Thursday, November 12/ });
  await expect(day.getByRole("link", { name: /^(?!Duplicate).*Busy post/ })).toHaveCount(8);
  await expect(day.getByRole("link", { name: "View on Bluesky" })).toHaveCount(8);
  await expect(day.getByRole("link", { name: "View on Bluesky" }).last()).toHaveAttribute("href", "https://bsky.app/post/7");
  await expect(day.getByText("Published", { exact: true })).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(day).toBeHidden();
  await expect(more).toBeFocused();
});
