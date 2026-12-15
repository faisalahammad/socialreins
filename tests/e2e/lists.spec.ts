import { expect, test, type Page } from "@playwright/test";

test.use({ timezoneId: "Europe/Berlin" });

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "member" } };
const sets = [
  { id: "d", name: "All sets", is_default: true, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
  { id: "s1", name: "Clients", is_default: false, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
];
type Ref = { id: string; name: string; position: number };
const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  social_set_id: "d",
  platform: "bluesky",
  body: `Body of ${id}`,
  media: [] as string[],
  thread: [] as { body: string; media: string[] }[],
  status: "scheduled",
  scheduled_at: "2026-11-12T09:30:00Z" as string | null,
  published_at: null,
  error: null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [],
  lists: [] as Ref[],
  ...extra,
});
const list = (extra: Record<string, unknown> = {}) => ({
  id: "l1",
  social_set_id: null as string | null,
  name: "Series",
  remote_ids: {},
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  ...extra,
});

async function brain(page: Page) {
  await page.route("**/auth/me", (route) => route.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: sets }));
  // A Bluesky account in the Default set, so the editor has a platform to post to.
  const alice = { id: "c1", provider: "bluesky", external_id: "did:plc:alice", handle: "alice.bsky.social", display_name: "Alice", avatar_url: null, set_ids: ["d"] };
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [alice] }));
}

test("app links to lists", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/lists$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/posts");
  // The bare address moves to the team's own once the session is read: a click before that is overtaken by the move.
  await expect(page).toHaveURL("/t/acme22/posts");
  await page.getByRole("link", { name: "Lists", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/lists");
});

test("the set picked in the top bar filters the lists: its own and the team-wide ones", async ({ page }) => {
  await brain(page);
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s1"));
  await page.route(/\/v1\/lists$/, (route) =>
    route.fulfill({
      json: [
        list({ id: "a", number: 1, name: "Clients series", social_set_id: "s1" }),
        list({ id: "b", number: 2, name: "Default series", social_set_id: "d" }),
        list({ id: "c", number: 3, name: "Whole team series", social_set_id: null }),
      ],
    }),
  );
  await page.goto("/lists");
  const lists = page.getByRole("link", { name: /series$/ });
  await expect(lists).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Clients series" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Whole team series" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Default series" })).toHaveCount(0);
});

test("the default set (All sets) shows every list", async ({ page }) => {
  await brain(page);
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "d"));
  await page.route(/\/v1\/lists$/, (route) =>
    route.fulfill({
      json: [
        list({ id: "a", number: 1, name: "Clients series", social_set_id: "s1" }),
        list({ id: "b", number: 2, name: "Default series", social_set_id: "d" }),
        list({ id: "c", number: 3, name: "Whole team series", social_set_id: null }),
      ],
    }),
  );
  await page.goto("/lists");
  await expect(page.getByRole("link", { name: /series$/ })).toHaveCount(3);
  await expect(page.getByText("No lists in this set.")).toHaveCount(0);
});

test("a popup says which networks support lists: YouTube yes, Facebook read only, the rest no", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/lists$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/lists");
  await page.getByRole("button", { name: "Which networks support lists?" }).click();
  const dialog = page.getByRole("dialog", { name: "Which networks support lists?" });
  await expect(dialog).toBeVisible();
  const row = (name: string) => dialog.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
  await expect(row("YouTube")).toContainText("Supported");
  await expect(row("Facebook")).toContainText("Read only");
  await expect(row("Instagram")).toContainText("Not supported");
  await expect(row("Threads")).toContainText("Not supported");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Which networks support lists?" })).toBeFocused();
});

test("creates, renames and deletes a list", async ({ page }) => {
  await brain(page);
  let sent: unknown = null;
  await page.route(/\/v1\/lists$/, (route) => {
    if (route.request().method() === "POST") {
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { ...list({ social_set_id: "s1" }), items: [] } });
    }
    return route.fulfill({ json: [list({ id: "l0", name: "Alpha" })] });
  });
  await page.route(/\/v1\/lists\/l0$/, (route) => route.fulfill({ status: 204 }));
  await page.route(/\/v1\/lists\/l1$/, (route) =>
    route.request().method() === "DELETE"
      ? route.fulfill({ status: 204 })
      : route.fulfill({ json: { ...list({ social_set_id: "s1", name: "Tips" }), items: [] } }),
  );
  await page.goto("/lists");
  await expect(page.getByRole("link", { name: "Alpha" })).toBeVisible();
  await page.getByLabel("New list name").fill("Series");
  await page.getByRole("main").getByLabel("Set").selectOption("s1");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page.getByText("Created Series.")).toBeVisible();
  expect(sent).toEqual({ name: "Series", social_set_id: "s1" });
  await expect(page.getByRole("link", { name: "Series" })).toHaveAttribute("href", "/t/acme22/lists/l1");
  await expect(page.getByText("Clients", { exact: true }).last()).toBeVisible();

  await page.getByRole("button", { name: "Rename Series" }).click();
  await page.getByLabel("New name for Series").fill("Tips");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("link", { name: "Tips" })).toBeVisible();
  await expect(page.getByText("Renamed to Tips.")).toBeAttached();
  await expect(page.getByRole("button", { name: "Rename Tips" })).toBeFocused();

  // Deleting moves focus to the next list, or to the name field after the last one.
  await page.getByRole("button", { name: "Delete Alpha" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByRole("link", { name: "Alpha" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Tips" })).toBeFocused();

  await page.getByRole("button", { name: "Delete Tips" }).click();
  await expect(page.getByRole("button", { name: "Yes, delete" })).toBeFocused();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByText("Deleted Tips. Its posts stay.")).toBeAttached();
  await expect(page.getByRole("link", { name: "Tips" })).toBeHidden();
  await expect(page.getByLabel("New list name")).toBeFocused();
});

test("adds, reorders and removes posts in a list", async ({ page }) => {
  await brain(page);
  const all = [post("p1", { body: "First video" }), post("p2", { body: "Second video" }), post("p3", { body: "Third video", social_set_id: "s1" })];
  let ids = ["p1"];
  const detail = () => ({ ...list(), items: ids.map((id, i) => ({ post_id: id, position: i + 1, post: all.find((p) => p.id === id) })) });
  const orders: unknown[] = [];
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: all }));
  await page.route(/\/v1\/lists\/l1$/, (route) => route.fulfill({ json: detail() }));
  await page.route(/\/v1\/lists\/l1\/posts$/, (route) => {
    ids = [...ids, route.request().postDataJSON().post_id];
    return route.fulfill({ json: detail() });
  });
  await page.route(/\/v1\/lists\/l1\/order$/, (route) => {
    ids = route.request().postDataJSON().post_ids;
    orders.push(ids);
    return route.fulfill({ json: detail() });
  });
  await page.route(/\/v1\/lists\/l1\/posts\/p\d$/, (route) => {
    ids = ids.filter((id) => !route.request().url().endsWith(id));
    return route.fulfill({ status: 204 });
  });

  await page.goto("/lists/l1");
  await expect(page.getByRole("heading", { name: "Series" })).toBeVisible();
  await expect(page.locator("#main").getByText("Whole team")).toBeVisible();
  const items = page.getByRole("list", { name: "Posts in Series" }).getByRole("listitem");
  await expect(items).toHaveCount(1);

  // Team-wide: posts of any set that are not in the list yet.
  const add = page.getByLabel("Add post");
  await expect(add.getByRole("option")).toHaveText(["Pick a post", "Second video", "Third video"]);
  await add.selectOption({ label: "Second video" });
  await page.getByRole("button", { name: "Add to list" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added as Part 2." })).toBeVisible();
  await expect(items).toHaveCount(2);
  await expect(items.nth(1)).toContainText("Part 2");
  await expect(items.nth(1)).toContainText("Second video");

  await page.getByRole("button", { name: "Move Part 2 up" }).click();
  await expect(page.getByText("Moved to Part 1.")).toBeAttached();
  expect(orders).toEqual([["p2", "p1"]]);
  await expect(items.nth(0)).toContainText("Second video");
  await expect(items.nth(0)).toContainText("Part 1");
  // At the top Move up is off, so focus lands on Move down.
  await expect(page.getByRole("button", { name: "Move Part 1 down" })).toBeFocused();

  await page.getByRole("button", { name: "Remove Part 1 from the list" }).click();
  await expect(page.getByText("Removed from the list. The post stays.")).toBeAttached();
  await expect(items).toHaveCount(1);
  await expect(items.nth(0)).toContainText("Part 1");
  await expect(items.nth(0)).toContainText("First video");
  // Focus goes to the next post's Remove, then to Add post once the list is empty.
  await expect(page.getByRole("button", { name: "Remove Part 1 from the list" })).toBeFocused();
  await page.getByRole("button", { name: "Remove Part 1 from the list" }).click();
  await expect(page.getByText("No posts in this list yet")).toBeVisible();
  await expect(page.getByLabel("Add post")).toBeFocused();
});

test("the calendar and phone list show Part N of a list", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00+01:00"));
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).searchParams.get("status") === "draft"
          ? []
          : [post("p1", { body: "Launch day", lists: [{ id: "l1", name: "Series", position: 2 }] })],
    }),
  );
  await page.goto("/calendar");
  const table = page.getByRole("table", { name: "Posts in November 2026" });
  await expect(table.getByRole("link", { name: /Part 2 · Series ?Launch day$/ })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("list", { name: "Posts in November 2026" }).getByRole("link", { name: /^Part 2 · Series/ })).toBeVisible();
});

test("the post editor puts a new post in a list", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/lists$/, (route) => route.fulfill({ json: [list(), list({ id: "l2", name: "Other set", social_set_id: "s1" })] }));
  let sent: Record<string, unknown> = {};
  await page.route(/\/v1\/posts$/, (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p9", { status: "draft", scheduled_at: null, lists: [{ id: "l1", name: "Series", position: 1 }] }) });
  });
  await page.goto("/posts/new");
  await page.getByText("Advanced", { exact: true }).click();
  const select = page.getByLabel("List", { exact: true });
  // Only lists the Default set's posts can join.
  await expect(select.getByRole("option")).toHaveText(["No list", "Series"]);
  await select.selectOption({ label: "Series" });
  await page.getByLabel("Post", { exact: true }).fill("Part one");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toHaveText("Draft saved.");
  expect(sent.list_id).toBe("l1");
  await expect(page.getByText("Now Part 1 · Series.")).toBeAttached();
  await expect(select).toHaveValue("");
});

test("a move refused as stale reloads the list", async ({ page }) => {
  await brain(page);
  const a = post("p1", { body: "First video" });
  const b = post("p2", { body: "Second video" });
  let gets = 0;
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [a, b] }));
  await page.route(/\/v1\/lists\/l1$/, (route) => {
    gets += 1;
    const order = gets === 1 ? [a, b] : [b, a];
    return route.fulfill({ json: { ...list(), items: order.map((p, i) => ({ post_id: p.id, position: i + 1, post: p })) } });
  });
  await page.route(/\/v1\/lists\/l1\/order$/, (route) => route.fulfill({ status: 422, json: { error: "invalid_order" } }));
  await page.goto("/lists/l1");
  await page.getByRole("button", { name: "Move Part 2 up" }).click();
  await expect(page.getByText("The list changed elsewhere, so it was reloaded.", { exact: false })).toBeVisible();
  const items = page.getByRole("list", { name: "Posts in Series" }).getByRole("listitem");
  await expect(items.nth(0)).toContainText("Second video");
});

const pl = (id: string, platform: string, status: string, extra: Record<string, unknown> = {}) => ({
  social_account_id: id,
  platform,
  handle: id,
  display_name: `Acme ${id}`,
  status,
  url: null,
  error: null,
  videos: 0,
  ...extra,
});
const on = (id: string, platform: string, day: number, extra: Record<string, unknown> = {}) =>
  post(id, { platform, body: `${platform} part for day ${day}`, scheduled_at: `2026-12-${26 + day}T11:45:00Z`, ...extra });
const placed = (posts: ReturnType<typeof on>[]) => posts.map((p, n) => ({ post_id: p.id, position: n + 1, post: p }));

test("a list has a tab for each network with its own details and parts, and a YouTube tab keeps the playlist", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  const playlists = [pl("b1", "bluesky", "unsupported"), pl("y1", "youtube", "created", { url: "https://www.youtube.com/playlist?list=PL1", videos: 2 })];
  const items = placed([on("b1p", "bluesky", 0), on("y1p", "youtube", 0), on("b2p", "bluesky", 1), on("y2p", "youtube", 1)]);
  const detail = (extra: Record<string, unknown> = {}) => ({ ...list({ description: "", privacy: "public" }), items, playlists, ...extra });
  let saved: unknown = null;
  await page.route(/\/v1\/lists\/l1$/, (route) => {
    if (route.request().method() !== "PATCH") return route.fulfill({ json: detail() });
    saved = route.request().postDataJSON();
    return route.fulfill({ json: detail({ description: "All parts", privacy: "unlisted" }) });
  });
  await page.goto("/lists/l1");
  const tabs = page.getByRole("tablist", { name: "Networks of this list" }).getByRole("tab");
  await expect(tabs).toHaveCount(2);
  await expect(tabs.nth(0)).toContainText("Bluesky");
  await expect(tabs.nth(1)).toContainText("YouTube");
  // The first tab: Bluesky has no native list, and only its own parts show.
  const rows = page.getByRole("list", { name: "Posts in Series" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("bluesky part for day 0");
  // A network with no native list says nothing about it: no playlist section at all.
  await expect(page.getByText("no native list")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Bluesky list" })).toHaveCount(0);
  await expect(page.getByLabel("Playlist description")).toHaveCount(0);

  await tabs.nth(1).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("youtube part for day 0");
  const details = page.getByRole("complementary", { name: "Details of YouTube" });
  await expect(details).toContainText("2 parts");
  await expect(details).toContainText("2 videos in the playlist.");
  await expect(details.getByRole("link", { name: "Open the playlist of Acme y1" })).toHaveAttribute("href", "https://www.youtube.com/playlist?list=PL1");
  await page.getByLabel("Playlist description").fill("All parts");
  await page.getByLabel("Playlist privacy").selectOption("unlisted");
  await page.getByRole("button", { name: "Save playlist settings" }).click();
  await expect(page.getByText("Saved. Playlists that exist follow within a minute.")).toBeVisible();
  expect(saved).toEqual({ description: "All parts", privacy: "unlisted" });
});

test("each account of a network is its own tab, and a failed playlist is retried from it", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  const playlists = [pl("f1", "facebook", "unsupported"), pl("f2", "facebook", "unsupported"), pl("f3", "facebook", "unsupported"), pl("y3", "youtube", "failed", { error: "YouTube's daily quota for this app is used up." })];
  const items = placed([on("fa", "facebook", 0), on("ya", "youtube", 0)]);
  const detail = (extra: Record<string, unknown> = {}) => ({ ...list({ description: "", privacy: "public" }), items, playlists, ...extra });
  await page.route(/\/v1\/lists\/l1$/, (route) => route.fulfill({ json: detail() }));
  await page.route(/\/v1\/lists\/l1\/playlists\/y3\/retry$/, (route) =>
    route.fulfill({ json: detail({ playlists: [...playlists.slice(0, 3), pl("y3", "youtube", "created", { url: "https://www.youtube.com/playlist?list=PL3", videos: 1 })] }) }),
  );
  await page.goto("/lists/l1");
  const tabs = page.getByRole("tablist", { name: "Networks of this list" }).getByRole("tab");
  // Three Facebook accounts take the same post: three tabs, told apart by the account, then YouTube.
  await expect(tabs).toHaveCount(4);
  await expect(tabs.nth(0)).toContainText("Facebook");
  await expect(tabs.nth(0)).toContainText("Acme f1");
  await expect(tabs.nth(2)).toContainText("Acme f3");
  await tabs.nth(1).click();
  await expect(page.getByRole("complementary", { name: "Details of Facebook" })).toContainText("Acme f2");
  // Arrow keys move between tabs.
  await tabs.nth(1).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(2)).toBeFocused();
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await tabs.nth(3).click();
  const details = page.getByRole("complementary", { name: "Details of YouTube" });
  await expect(details).toContainText("Failed: YouTube's daily quota for this app is used up.");
  await page.getByRole("button", { name: "Retry the playlist of Acme y3" }).click();
  await expect(page.getByText("The playlist is up to date.")).toBeVisible();
  await expect(details).toContainText("1 video in the playlist.");
});

test("a list of posts for several networks counts its parts per network and says where each stands", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  const items = [
    on("f1", "facebook", 0),
    on("y1", "youtube", 0),
    on("f2", "facebook", 1, { status: "published", targets: [{ id: "t", status: "published", remote_id: "9", remote_url: "https://facebook.com/p/9", social_account_id: "a", error: null, published_at: null, parts: [] }] }),
    on("y2", "youtube", 1, { status: "failed", error: "Video too long." }),
  ].map((p, n) => ({ post_id: p.id, position: n + 1, part: Math.floor(n / 2) + 1, post: p }));
  await page.route(/\/v1\/lists\/l1$/, (route) => route.fulfill({ json: { ...list({ description: "", privacy: "public" }), items, playlists: [] } }));
  await page.goto("/lists/l1");
  await expect(page.getByText(/^2 parts on Facebook and YouTube\. 4 posts, /)).toBeVisible();
  const rows = page.getByRole("list", { name: "Posts in Series" }).getByRole("listitem");
  // Facebook's tab: two posts, Part 1 and Part 2, not Part 1 to 4.
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Part 1");
  await expect(rows.nth(1)).toContainText("Part 2");
  await expect(rows.nth(1).getByRole("link", { name: /View on Facebook/ })).toHaveAttribute("href", "https://facebook.com/p/9");
  await expect(page.getByRole("complementary", { name: "Details of Facebook" })).toContainText("1 scheduled, 1 published");
  await page.getByRole("tab", { name: /YouTube/ }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("Part 2");
  await expect(rows.nth(1)).toContainText("Failed: Video too long.");
  await expect(page.getByRole("button", { name: "Move Part 2 on YouTube up" })).toBeVisible();
});

test("moving a part in one network's tab leaves the other networks' order alone", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  let items = placed([on("f1", "facebook", 0), on("y1", "youtube", 0), on("f2", "facebook", 1), on("y2", "youtube", 1)]);
  const orders: string[][] = [];
  await page.route(/\/v1\/lists\/l1$/, (route) => route.fulfill({ json: { ...list({ description: "", privacy: "public" }), items, playlists: [] } }));
  await page.route(/\/v1\/lists\/l1\/order$/, (route) => {
    const ids = route.request().postDataJSON().post_ids as string[];
    orders.push(ids);
    items = placed(ids.map((id) => items.find((i) => i.post_id === id)!.post as ReturnType<typeof on>));
    return route.fulfill({ json: { ...list({ description: "", privacy: "public" }), items, playlists: [] } });
  });
  await page.goto("/lists/l1");
  await page.getByRole("tab", { name: /YouTube/ }).click();
  await page.getByRole("button", { name: "Move Part 2 on YouTube up" }).click();
  expect(orders).toEqual([["f1", "y2", "f2", "y1"]]);
  const rows = page.getByRole("list", { name: "Posts in Series" }).getByRole("listitem");
  await expect(rows.nth(0)).toContainText("youtube part for day 1");
  await page.getByRole("tab", { name: /Facebook/ }).click();
  await expect(rows.nth(0)).toContainText("facebook part for day 0");
});

test("a list from a brain without playlists shows no playlist section", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/lists\/l1$/, (route) => route.fulfill({ json: { ...list(), items: [] } }));
  await page.goto("/lists/l1");
  await expect(page.getByRole("heading", { name: "Series" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Playlists" })).toHaveCount(0);
});
