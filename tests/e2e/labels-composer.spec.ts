import { expect, test, type Page } from "@playwright/test";

// Post labels in the composer, the analytics filter and across teams. Labels belong to a whole group.
test.use({ timezoneId: "Europe/Berlin" });

type Label = { id: string; name: string; color: string };
const spring: Label = { id: "l1", name: "Spring sale", color: "red" };
const evergreen: Label = { id: "l2", name: "Evergreen", color: "green" };
const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "member" } };
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
const account = (id: string, provider: string) => ({ id, provider, external_id: id, handle: null, display_name: id, avatar_url: null, token_expires_at: null, set_ids: ["d"], created_at: "2026-10-20T10:00:00Z" });
const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  social_set_id: "d",
  platform: "bluesky",
  body: `Body of ${id}`,
  media: [] as string[],
  thread: [],
  status: "scheduled" as string,
  scheduled_at: "2026-11-20T08:30:00Z",
  published_at: null as string | null,
  error: null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [],
  lists: [],
  group_id: null as string | null,
  labels: [] as Label[],
  ...extra,
});
type Call = { method: string; path: string; body: Record<string, unknown> };

// A mock brain. `labels` answers GET /v1/labels (a status number makes it fail); every write to a post is recorded.
async function brain(page: Page, labels: Label[] | number, posts: ReturnType<typeof post>[] = [], accounts = [account("c1", "bluesky")], failing = new Set<string>()) {
  const calls: Call[] = [];
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route("**/v1/connections", (r) => r.fulfill({ json: accounts }));
  await page.route(/\/v1\/labels$/, (r) => r.fulfill(typeof labels === "number" ? { status: labels, json: { error: "internal" } } : { json: labels }));
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => {
    const req = r.request();
    if (req.method() === "POST") {
      calls.push({ method: "POST", path: "/v1/posts", body: req.postDataJSON() });
      return r.fulfill({ status: 201, json: post("p-new", { labels: [] }) });
    }
    const group = new URL(req.url()).searchParams.get("group_id");
    return r.fulfill({ json: posts.filter((p) => !group || p.group_id === group) });
  });
  await page.route(/\/v1\/posts\/[\w-]+$/, (r) => {
    const req = r.request();
    const id = req.url().split("/").at(-1)!;
    const found = posts.find((p) => p.id === id)!;
    if (req.method() === "GET") return r.fulfill({ json: found });
    const body = req.postDataJSON() as Record<string, unknown>;
    calls.push({ method: req.method(), path: `/v1/posts/${id}`, body });
    const ids = body.label_ids as string[] | undefined;
    return r.fulfill({ json: { ...found, ...body, labels: ids ? [spring, evergreen].filter((l) => ids.includes(l.id)) : found.labels } });
  });
  await page.route(/\/v1\/posts\/[\w-]+\/labels$/, (r) => {
    const req = r.request();
    const id = req.url().split("/").at(-2)!;
    const body = req.postDataJSON() as { label_ids: string[] };
    calls.push({ method: req.method(), path: `/v1/posts/${id}/labels`, body });
    if (failing.has(id)) return r.fulfill({ status: 500, json: { error: "internal" } });
    return r.fulfill({ json: { ...posts.find((p) => p.id === id)!, labels: [spring, evergreen].filter((l) => body.label_ids.includes(l.id)) } });
  });
  return calls;
}
const fieldset = (page: Page) => page.getByRole("group", { name: "Labels" });

test("a new post sends the labels picked, and none picked sends an empty list", async ({ page }) => {
  const calls = await brain(page, [spring, evergreen]);
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Tip");
  await page.getByLabel("Publish at").fill("2026-11-20T09:30");
  await fieldset(page).locator("label", { hasText: "Evergreen" }).click();
  await page.getByRole("button", { name: "Schedule" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Scheduled/ })).toBeVisible();
  expect(calls.map((c) => [c.path, c.body.label_ids])).toEqual([["/v1/posts", ["l2"]]]);
});

test("editing a post shows its labels ticked and saves exactly the ones left", async ({ page }) => {
  const calls = await brain(page, [spring, evergreen], [post("p1", { labels: [spring, evergreen] })]);
  await page.goto("/posts/p1");
  await expect(fieldset(page).getByLabel("Spring sale")).toBeChecked();
  await expect(fieldset(page).getByLabel("Evergreen")).toBeChecked();
  await fieldset(page).locator("label", { hasText: "Spring sale" }).click();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Scheduled/ })).toBeVisible();
  expect(calls.map((c) => [c.method, c.path, c.body.label_ids])).toEqual([["PUT", "/v1/posts/p1", ["l2"]]]);
});

test("a group saved from the composer keeps every version's labels and gives them all the same", async ({ page }) => {
  // One version was labelled alone through the API: the form shows the union and a save makes them match.
  const group = [post("g-b", { group_id: "g1", labels: [spring] }), post("g-t", { group_id: "g1", platform: "threads", labels: [evergreen] })];
  const calls = await brain(page, [spring, evergreen], group, [account("c1", "bluesky"), account("c2", "threads")]);
  await page.goto("/posts/g-b");
  await page.getByRole("button", { name: "Change all 2 versions together" }).click();
  await expect(fieldset(page).getByLabel("Spring sale")).toBeChecked();
  await expect(fieldset(page).getByLabel("Evergreen")).toBeChecked();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Scheduled 2 posts/ })).toBeVisible();
  expect(calls.map((c) => [c.method, c.path, c.body.label_ids])).toEqual([
    ["PUT", "/v1/posts/g-b", ["l2", "l1"]],
    ["PUT", "/v1/posts/g-t", ["l2", "l1"]],
  ]);
});

test("saving one version of a group leaves the labels alone unless they were changed, and then labels the whole group", async ({ page }) => {
  const group = [post("g-b", { group_id: "g1", labels: [spring] }), post("g-t", { group_id: "g1", platform: "threads", labels: [spring] })];
  const calls = await brain(page, [spring, evergreen], group, [account("c1", "bluesky"), account("c2", "threads")]);
  await page.goto("/posts/g-b");
  await expect(fieldset(page).getByLabel("Spring sale")).toBeChecked();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Scheduled/ })).toBeVisible();
  expect(calls.map((c) => [c.path, "label_ids" in c.body])).toEqual([["/v1/posts/g-b", false]]);
  calls.length = 0;
  await fieldset(page).locator("label", { hasText: "Evergreen" }).click();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls.map((c) => [c.path, c.body.label_ids])).toEqual([
    ["/v1/posts/g-b", ["l1", "l2"]],
    ["/v1/posts/g-t/labels", ["l1", "l2"]],
  ]);
});

test("when the labels can't be loaded the composer shows no picker and never sends label_ids", async ({ page }) => {
  const calls = await brain(page, 500, [post("p1", { labels: [spring] })]);
  await page.goto("/posts/p1");
  await expect(page.getByLabel("Post", { exact: true })).toHaveValue("Body of p1");
  await expect(fieldset(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /Scheduled/ })).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0]!.body).not.toHaveProperty("label_ids");
});

test("a label that is gone is said in words, not as a code", async ({ page }) => {
  await brain(page, [spring]);
  await page.route(/\/v1\/posts$/, (r) => (r.request().method() === "POST" ? r.fulfill({ status: 422, json: { error: "invalid_labels", field: "label_ids" } }) : r.fallback()));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Tip");
  await page.getByLabel("Publish at").fill("2026-11-20T09:30");
  await fieldset(page).locator("label", { hasText: "Spring sale" }).click();
  await page.getByRole("button", { name: "Schedule" }).click();
  await expect(page.getByText("A label on this post is gone or is not the team's.")).toBeVisible();
  await expect(page.getByText("invalid_labels")).toHaveCount(0);
});

test("the post page labels every version of a group and shows the union", async ({ page }) => {
  const group = [
    { ...post("g-b", { group_id: "g1", labels: [spring] }), status: "published", published_at: "2026-11-09T09:00:00Z" },
    { ...post("g-t", { group_id: "g1", platform: "threads", labels: [] }), status: "published", published_at: "2026-11-09T09:00:00Z" },
  ];
  const calls = await brain(page, [spring, evergreen], group, [account("c1", "bluesky"), account("c2", "threads")]);
  await page.route(/\/v1\/posts\/[\w-]+\/events/, (r) => r.fulfill({ json: { events: [], next_cursor: null } }));
  await page.goto("/posts/g-b");
  const block = page.getByRole("region", { name: "Labels" });
  await expect(block.getByLabel("Spring sale")).toBeChecked();
  await block.locator("label", { hasText: "Evergreen" }).click();
  await block.getByRole("button", { name: "Save labels" }).click();
  await expect(block.getByText("Labels saved on all 2 versions.")).toBeVisible();
  expect(calls.map((c) => [c.path, c.body.label_ids])).toEqual([
    ["/v1/posts/g-b/labels", ["l1", "l2"]],
    ["/v1/posts/g-t/labels", ["l1", "l2"]],
  ]);
});

test("the analytics page filters by label and keeps it across ranges", async ({ page }) => {
  await brain(page, [spring, evergreen]);
  const asked: (string | null)[] = [];
  await page.route(/\/v1\/analytics(\?.*)?$/, (r) => {
    asked.push(new URL(r.request().url()).searchParams.get("label_id"));
    return r.fulfill({ json: { supported: ["bluesky"], totals: { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 }, by_platform: [], by_day: [], top_posts: [] } });
  });
  await page.goto("/analytics");
  const filter = page.getByRole("list", { name: "Label" });
  await filter.getByRole("link", { name: /Evergreen/ }).click();
  await expect(page).toHaveURL(/label=l2/);
  await expect.poll(() => asked.at(-1)).toBe("l2");
  await page.getByRole("list", { name: "Range" }).getByRole("link", { name: "90 days" }).click();
  await expect(page).toHaveURL(/range=90.*label=l2|label=l2.*range=90/);
  await expect.poll(() => asked.at(-1)).toBe("l2");
  await filter.getByRole("link", { name: "All labels" }).click();
  await expect.poll(() => asked.at(-1)).toBe(null);
});

test("switching to a team with other labels shows that team's labels, not the old ones", async ({ page }) => {
  const labelsOf: Record<string, Label[]> = { acme22: [spring], beta33: [{ id: "b1", name: "Beta launch", color: "blue" }] };
  await brain(page, []);
  await page.route(/\/v1\/labels$/, (r) => r.fulfill({ json: labelsOf[r.request().headers()["x-team"] ?? ""] ?? [] }));
  await page.route("**/auth/me", (r) => {
    const beta = r.request().headers()["x-team"] === "beta33";
    return r.fulfill({ json: { ...me, current_team: beta ? { id: "t2", name: "Beta", code: "beta33", role: "member" } : me.current_team } });
  });
  await page.route("**/v1/teams", (r) => r.fulfill({ json: [me.current_team, { id: "t2", name: "Beta", code: "beta33", role: "member" }] }));
  await page.route("**/v1/current-team", (r) => r.fulfill({ json: { id: "t2", name: "Beta", code: "beta33", role: "member" } }));
  await page.route(/\/v1\/team\/billing$/, (r) => r.fulfill({ json: { enabled: true, plan: null, limits: {}, usage: { accounts: 0, members: 1 } } }));
  await page.goto("/t/acme22/posts");
  const filter = page.getByRole("list", { name: "Label" });
  await expect(filter).toContainText("Spring sale");
  await page.locator("header button[popovertarget=team-menu]").click();
  await page.locator("#team-menu").getByRole("button", { name: /Beta/ }).click();
  await expect(page.getByText("Switched to Beta.")).toBeVisible();
  await expect(filter).toContainText("Beta launch");
  await expect(filter).not.toContainText("Spring sale");
});

test("the calendar's label filter keeps a group whole and shows the labels of all its versions", async ({ page }) => {
  const group = [post("g-b", { group_id: "g1", labels: [spring] }), post("g-t", { group_id: "g1", platform: "threads", labels: [evergreen] })];
  await brain(page, [spring, evergreen], group, [account("c1", "bluesky"), account("c2", "threads")]);
  await page.goto("/calendar");
  const chip = page.getByRole("link", { name: /Body of g-b/ }).first();
  await expect(chip).toContainText("Threads");
  await expect(page.getByText("Labels: Evergreen, Spring sale.").first()).toBeAttached();
  await page.getByRole("list", { name: "Label" }).getByRole("button", { name: /Evergreen/ }).click();
  await expect(chip).toContainText("Bluesky");
  await expect(chip).toContainText("Threads");
});

const published = { status: "published", published_at: "2026-11-09T09:00:00Z" };

test("a labelling that fails on one version says so, stays savable and finishes on the next Save", async ({ page }) => {
  const group = [post("g-b", { group_id: "g1", labels: [], ...published }), post("g-t", { group_id: "g1", platform: "threads", labels: [], ...published })];
  const failing = new Set(["g-t"]);
  const calls = await brain(page, [spring, evergreen], group, [account("c1", "bluesky"), account("c2", "threads")], failing);
  await page.route(/\/v1\/posts\/[\w-]+\/events/, (r) => r.fulfill({ json: { events: [], next_cursor: null } }));
  await page.goto("/posts/g-b");
  const block = page.getByRole("region", { name: "Labels" });
  await block.locator("label", { hasText: "Spring sale" }).click();
  const save = block.getByRole("button", { name: "Save labels" });
  await save.click();
  await expect(block.getByText("1 of 2 versions are labelled; Threads is not.")).toBeVisible();
  await expect(save).toBeEnabled();
  failing.clear();
  calls.length = 0;
  await save.click();
  await expect(block.getByText("Labels saved on all 2 versions.")).toBeVisible();
  // Only the version still missing the labels is sent again.
  expect(calls.map((c) => c.path)).toEqual(["/v1/posts/g-t/labels"]);
  await expect(save).toBeDisabled();
});

test("a sibling's labels that fail to save after the post itself did say which version, and Save again retries it", async ({ page }) => {
  const group = [post("g-b", { group_id: "g1", labels: [spring] }), post("g-t", { group_id: "g1", platform: "threads", labels: [spring] })];
  const failing = new Set(["g-t"]);
  const calls = await brain(page, [spring, evergreen], group, [account("c1", "bluesky"), account("c2", "threads")], failing);
  await page.goto("/posts/g-b");
  await fieldset(page).locator("label", { hasText: "Evergreen" }).click();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByText("This post is saved, but the labels of the Threads version could not be set.")).toBeVisible();
  await expect(fieldset(page).getByLabel("Evergreen")).toBeChecked();
  failing.clear();
  calls.length = 0;
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect.poll(() => calls.map((c) => c.path)).toEqual(["/v1/posts/g-b", "/v1/posts/g-t/labels"]);
});
