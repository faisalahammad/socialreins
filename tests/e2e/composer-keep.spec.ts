import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

// What the composer must not lose: a schedule, the set of a post, and text that is not saved yet.
// "Publish at" is a local time: pin the zone so it converts to a known UTC time.
test.use({ timezoneId: "Europe/Berlin" });

const team = { id: "t1", name: "Acme", code: "acme22", role: "owner" };
const at = "2026-10-01T10:00:00Z";
const set = (id: string, name: string) => ({ id, name, is_default: id === "d", account_ids: ["c1", "c2"], account_count: 2, created_at: at, deleted_at: null });
const account = (id: string, provider: string) => ({ id, provider, external_id: id, handle: `acme.${provider}`, display_name: "Acme", avatar_url: null, token_expires_at: null, set_ids: ["d", "s1"], created_at: at });
type Post = Record<string, unknown> & { id: string; group_id: string | null };
const post = (id: string, extra: Record<string, unknown> = {}): Post => ({
  id, social_set_id: "d", platform: "bluesky", body: `Body of ${id}`, media: [], thread: [], status: "draft", scheduled_at: null, published_at: null, error: null,
  created_by: "u-me", created_at: at, updated_at: at, targets: [], lists: [], group_id: null, ...extra,
});

// A small in-memory brain on Tuesday 10 November 2026, 13:00 in Berlin. `writes` is every call on posts that is not a read, in order.
async function brain(page: Page, { posts = [], providers = ["bluesky"], session = {} }: { posts?: Post[]; providers?: string[]; session?: Record<string, unknown> } = {}) {
  const state = { posts: [...posts], writes: [] as { call: string; body: Record<string, unknown> | null }[], reads: 0 };
  const scheduled = (b: Record<string, unknown>) => ({ status: b.scheduled_at ? "scheduled" : "draft" });
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("**/auth/me", (r) => r.fulfill({ json: { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { ...team, ...session } } }));
  await page.route("**/auth/passkeys", (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\//, (r) => {
    const { pathname, searchParams } = new URL(r.request().url());
    const method = r.request().method();
    if (/\/v1\/social-sets$/.test(pathname)) return r.fulfill({ json: [set("d", "All sets"), set("s1", "Clients")] });
    if (/\/v1\/connections$/.test(pathname)) return r.fulfill({ json: providers.map((p, i) => account(`c${i + 1}`, p)) });
    if (/\/v1\/teams$/.test(pathname)) return r.fulfill({ json: [team] });
    if (/\/queue$/.test(pathname)) return r.fulfill({ json: { time_zone: "Europe/Berlin", slots: [], next: [] } });
    const [, id, action] = /\/v1\/posts(?:\/([\w-]+))?(?:\/([\w-]+))?$/.exec(pathname) ?? [];
    if (!/\/v1\/posts(\/|$)/.test(pathname)) return r.fulfill({ json: [] });
    if (method !== "GET") state.writes.push({ call: `${method} ${pathname}`, body: r.request().postDataJSON() });
    if (!id && method === "POST") {
      const body = r.request().postDataJSON();
      const made = post(`p${state.posts.length + 1}`, { ...body, ...scheduled(body) });
      state.posts.push(made);
      return r.fulfill({ status: 201, json: made });
    }
    if (!id) return r.fulfill({ json: state.posts.filter((p) => !searchParams.get("group_id") || p.group_id === searchParams.get("group_id")) });
    if (action === "publish") return r.fulfill({ status: 429, json: { error: "publish_quota" } });
    const found = state.posts.find((p) => p.id === id);
    if (!found) return r.fulfill({ status: 404, json: { error: "not_found" } });
    if (method === "GET") state.reads += 1;
    if (method === "PUT") {
      const body = r.request().postDataJSON();
      Object.assign(found, body, scheduled(body));
    }
    return r.fulfill({ json: found });
  });
  return state;
}

// By role: Next keeps pages that were left in the document, hidden, and a label would find their fields too.
// The kept page's label names the same id, so the field may read as "Post Post".
const text = (page: Page) => page.getByRole("textbox", { name: /^Post( Post)*$/ });
const warns = (page: Page) =>
  page.evaluate(() => {
    const e = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });
async function pickSet(page: Page, from: string, to: string) {
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: from }).click();
  await page.locator("#set-menu").getByRole("button", { name: to }).click();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: to })).toBeVisible();
}
const planned = { status: "scheduled", scheduled_at: "2026-11-20T08:30:00Z" };

test("a refused Publish now leaves a scheduled post scheduled, and saves only what changed", async ({ page }) => {
  const b = await brain(page, { posts: [post("p1", planned)] });
  await page.goto("/posts/p1");
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-11-20T09:30");
  await page.getByRole("button", { name: "Publish now" }).click();
  const refused = page.getByRole("alert").filter({ hasText: "limit of 100 published posts today" });
  await expect(refused).toBeVisible();
  expect(b.writes.map((w) => w.call)).toEqual(["POST /v1/posts/p1/publish"]);
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-11-20T09:30");

  await text(page).fill("New words");
  await page.getByRole("button", { name: "Publish now" }).click();
  await expect.poll(() => b.writes.map((w) => w.call)).toEqual(["POST /v1/posts/p1/publish", "PUT /v1/posts/p1", "POST /v1/posts/p1/publish"]);
  expect(b.writes[1]!.body).toMatchObject({ body: "New words", scheduled_at: planned.scheduled_at });
  await expect(refused).toBeVisible();
  await expect(page.getByLabel("Publish at")).toHaveValue("2026-11-20T09:30");
});

test("a member's approved post cannot be published once it is changed", async ({ page }) => {
  await brain(page, { posts: [post("p1", { ...planned, approval: "approved" })], session: { role: "member", require_approval: true } });
  await page.goto("/posts/p1");
  const publish = page.getByRole("button", { name: "Publish now" });
  await expect(publish).toBeEnabled();
  await text(page).fill("New words");
  await expect(publish).toBeDisabled();
});

test("Enter in Publish at saves nothing and keeps the time", async ({ page }) => {
  const b = await brain(page);
  await page.goto("/posts/new");
  await text(page).fill("Launch day");
  const time = page.getByLabel("Publish at");
  await time.fill("2026-11-20T09:30");
  await time.press("Enter");
  await expect(time).toHaveValue("2026-11-20T09:30");
  await text(page).press("ControlOrMeta+Enter");
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  // Only the schedule went out, no draft before it.
  expect(b.writes).toEqual([{ call: "POST /v1/posts", body: expect.objectContaining({ body: "Launch day", scheduled_at: "2026-11-20T08:30:00.000Z" }) }]);
});

test("a new post follows the set while it is empty; once written or saved it stays in its set", async ({ page }) => {
  const b = await brain(page);
  await page.goto("/posts/new");
  await expect(text(page)).toBeVisible();
  await pickSet(page, "All sets", "Clients");
  await text(page).fill("For a client");
  await expect(page.getByText("This post is still in")).toHaveCount(0);
  await pickSet(page, "Clients", "All sets");
  await expect(page.getByText("This post is still in Clients.")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  await expect(page.getByText("This post is still in").filter({ visible: true })).toHaveCount(0);
  expect(b.writes[0]!.body).toMatchObject({ social_set_id: "s1" });
  await pickSet(page, "All sets", "Clients");
  await pickSet(page, "Clients", "All sets");
  await text(page).fill("For the same client");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => b.writes.length).toBe(2);
  expect(b.writes[1]).toMatchObject({ call: "PUT /v1/posts/p1", body: { social_set_id: "s1", body: "For the same client" } });
});

test("a started post moves to the set now picked when asked, with its text", async ({ page }) => {
  const b = await brain(page);
  await page.goto("/posts/new");
  await text(page).fill("For a client");
  await pickSet(page, "All sets", "Clients");
  await page.getByRole("button", { name: "Move it to Clients" }).click();
  await expect(page.getByText("This post is still in")).toHaveCount(0);
  await expect(text(page)).toHaveValue("For a client");
  await expect(text(page)).toBeFocused();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(b.writes[0]!.body).toMatchObject({ social_set_id: "s1", body: "For a client" });
});

test("New post is empty after a save, Back shows the saved post, and unsaved text waits", async ({ page }) => {
  const b = await brain(page);
  await page.goto("/posts/new");
  await text(page).fill("First");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  await expect(page.getByRole("status").filter({ hasText: "saved" })).toBeVisible();
  await page.keyboard.press("n");
  await expect(page).toHaveURL("/t/acme22/posts/new");
  await expect(text(page)).toHaveValue("");
  await page.goBack();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  await expect(text(page)).toHaveValue("First");
  await page.goForward();
  await expect(page).toHaveURL("/t/acme22/posts/new");
  await expect(text(page)).toHaveValue("");

  // Left without a save: still there on the way back.
  await text(page).fill("Half a thought");
  await openGroup(page, "Publish");
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Posts", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/posts");
  await page.keyboard.press("n");
  await expect(page).toHaveURL("/t/acme22/posts/new");
  await expect(text(page)).toHaveValue("Half a thought");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p2");
  expect(b.writes.map((w) => w.call)).toEqual(["POST /v1/posts", "POST /v1/posts"]);
});

test("unsaved changes ask before a reload, and Back does not read the post over them", async ({ page }) => {
  const b = await brain(page, { posts: [post("p1")] });
  await page.goto("/posts/p1");
  await expect(text(page)).toHaveValue("Body of p1");
  expect(await warns(page)).toBe(false);
  await text(page).fill("Not saved yet");
  expect(await warns(page)).toBe(true);
  await openGroup(page, "Publish");
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Posts", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/posts");
  const reads = b.reads;
  await page.goBack();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  await expect.poll(() => b.reads).toBeGreaterThan(reads);
  await expect(text(page)).toHaveValue("Not saved yet");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => b.writes.map((w) => w.call)).toEqual(["PUT /v1/posts/p1"]);
  await expect.poll(() => warns(page)).toBe(false);
});

test("Add a platform makes a version on one more network, at the same time and beside the first", async ({ page }) => {
  const b = await brain(page, { posts: [post("p1", planned)], providers: ["bluesky", "threads"] });
  await page.goto("/posts/p1");
  await expect(text(page)).toHaveValue("Body of p1");
  await page.locator("summary", { hasText: "Add a platform" }).click();
  await page.getByRole("link", { name: "Threads", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/posts/new?from=p1&add=threads");
  await expect(page.getByText(/The Threads version of/)).toBeVisible();
  await expect(text(page)).toHaveValue("Body of p1");
  await text(page).fill("For Threads");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => b.writes.map((w) => w.call)).toEqual(["POST /v1/posts"]);
  expect(b.writes[0]!.body).toMatchObject({ platform: "threads", body: "For Threads", with_post: "p1", social_set_id: "d" });
  await expect(page).toHaveURL("/t/acme22/posts/p2");
});

test("opening another version asks before it drops unsaved changes", async ({ page }) => {
  await brain(page, { posts: [post("g-b", { group_id: "g1", body: "Hello" }), post("g-t", { group_id: "g1", platform: "threads", body: "Hello Threads" })], providers: ["bluesky", "threads"] });
  await page.goto("/posts/g-b");
  const threads = page.getByRole("navigation", { name: "Versions of this post" }).getByRole("link", { name: /Threads/ });
  await expect(threads).toBeVisible();
  await text(page).fill("Hello edited");
  await threads.click();
  const ask = page.getByRole("dialog", { name: "Discard changes" });
  await expect(ask).toContainText("Your unsaved changes will be lost.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/g-b");
  await expect(text(page)).toHaveValue("Hello edited");

  // The switch to all versions fills the form again, so it asks too.
  await page.getByRole("button", { name: "Change all 2 versions together" }).click();
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(text(page)).toHaveValue("Hello edited");

  await threads.click();
  await ask.getByRole("button", { name: "Yes, discard" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/g-t");
  await expect(text(page)).toHaveValue("Hello Threads");
  await page.getByRole("navigation", { name: "Versions of this post" }).getByRole("link", { name: /Bluesky/ }).click();
  await expect(text(page)).toHaveValue("Hello");
});
