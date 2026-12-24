import { expect, test, type Page } from "@playwright/test";

test.use({ timezoneId: "Europe/Berlin" });

type Role = "owner" | "admin" | "member";
const me = (role: Role) => ({ id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role } });
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
type Label = { id: string; name: string; color: string };
const spring: Label = { id: "l1", name: "Spring sale", color: "red" };
const evergreen: Label = { id: "l2", name: "Evergreen", color: "green" };
const post = (id: string, body: string, day: number, labels: Label[]) => ({
  id,
  number: Number(id.slice(1)),
  social_set_id: "d",
  platform: "bluesky",
  body,
  media: [],
  thread: [],
  status: "scheduled",
  scheduled_at: `2026-11-${day}T09:00:00Z`,
  published_at: null,
  error: null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [],
  lists: [],
  group_id: null,
  labels,
});
const posts = () => [post("p1", "Spring teaser", 12, [spring]), post("p2", "Tips thread", 13, [evergreen]), post("p3", "Plain post", 14, [])];

// A small in-memory brain: the label list, and the posts a label filter reads.
async function brain(page: Page, role: Role, labels: Label[]) {
  const state = { labels, calls: [] as { method: string; url: string; body: unknown }[] };
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me(role) }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route("**/v1/connections", (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.get("status") === "draft" ? [] : posts() }));
  await page.route(/\/v1\/labels(\/.*)?$/, (r) => {
    const req = r.request();
    const id = /labels\/([^/?]+)/.exec(req.url())?.[1];
    if (req.method() !== "GET") state.calls.push({ method: req.method(), url: req.url(), body: req.postDataJSON() });
    if (req.method() === "DELETE") {
      state.labels = state.labels.filter((l) => l.id !== id);
      return r.fulfill({ status: 204 });
    }
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { name: string; color: string };
      if (state.labels.some((l) => l.name.toLowerCase() === body.name.toLowerCase())) return r.fulfill({ status: 409, json: { error: "label_name_taken" } });
      const made = { id: `l${state.labels.length + 10}`, ...body };
      state.labels = [...state.labels, made];
      return r.fulfill({ status: 201, json: made });
    }
    if (req.method() === "PUT") {
      const body = req.postDataJSON() as { name: string; color: string };
      state.labels = state.labels.map((l) => (l.id === id ? { ...l, ...body } : l));
      return r.fulfill({ json: state.labels.find((l) => l.id === id) });
    }
    return r.fulfill({ json: state.labels });
  });
  return state;
}

test("an owner adds, recolours and deletes a label under Publishing rules, Labels; a member sees no controls", async ({ page }) => {
  const state = await brain(page, "owner", [spring]);
  await page.goto("/t/acme22/team/labels");
  const list = page.getByRole("list", { name: "Labels" });
  await expect(list).toContainText("Spring sale");
  await page.getByRole("button", { name: "Add label" }).first().click();
  const add = page.getByRole("dialog", { name: "Add label" });
  await add.getByLabel("Name").fill("spring SALE");
  await add.getByRole("button", { name: "Save" }).click();
  await expect(add.getByRole("alert")).toContainText("already has a label with that name");
  await add.getByLabel("Name").fill("Evergreen");
  await add.locator("label", { hasText: "Green" }).click();
  await add.getByRole("button", { name: "Save" }).click();
  await expect(add).toHaveCount(0);
  await expect(list).toContainText("Evergreen");
  expect(state.calls.at(-1)?.body).toEqual({ name: "Evergreen", color: "green" });

  await list.getByRole("listitem").filter({ hasText: "Evergreen" }).getByRole("button", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit label" });
  await edit.locator("label", { hasText: "Purple" }).click();
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(list.getByRole("listitem").filter({ hasText: "Evergreen" })).toContainText("Purple");

  await list.getByRole("listitem").filter({ hasText: "Spring sale" }).getByRole("button", { name: "Delete" }).click();
  const sure = page.getByRole("dialog", { name: "Delete label" });
  await expect(sure).toContainText("The posts keep their text, time and status.");
  await sure.getByRole("button", { name: "Yes, delete" }).click();
  await expect(list).not.toContainText("Spring sale");

  await page.route("**/auth/me", (r) => r.fulfill({ json: me("member") }));
  await page.reload();
  await expect(page.getByText("Only team owners and admins can manage labels.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add label" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Publishing rules" }).getByRole("link", { name: "Labels" })).toHaveCount(0);
});

test("the post list shows labels and filters by one, kept in the address", async ({ page }) => {
  await brain(page, "member", [spring, evergreen]);
  await page.goto("/t/acme22/posts");
  const list = page.getByRole("list", { name: "Posts in November 2026" });
  const row = (text: string) => list.getByRole("listitem").filter({ hasText: text }).last();
  await expect(row("Plain post")).toBeVisible();
  await expect(row("Spring teaser")).toContainText("Spring sale");
  const filter = page.getByRole("list", { name: "Label" });
  await expect(filter).toContainText("Evergreen");
  await filter.getByRole("button", { name: /Evergreen/ }).click();
  await expect(list).toContainText("Tips thread");
  await expect(list).not.toContainText("Spring teaser");
  await expect(list).not.toContainText("Plain post");
  expect(page.url()).toContain("label=l2");
  await filter.getByRole("button", { name: /All labels/ }).click();
  await expect(list).toContainText("Plain post");
  await expect(list).toContainText("Spring teaser");
});

test("the calendar filters by label too, and names a post's labels for screen readers", async ({ page }) => {
  await brain(page, "member", [spring, evergreen]);
  await page.goto("/t/acme22/calendar");
  await expect(page.getByRole("link", { name: /Spring teaser/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Plain post/ }).first()).toBeVisible();
  await expect(page.getByText("Labels: Spring sale.").first()).toBeAttached();
  await page.getByRole("list", { name: "Label" }).getByRole("button", { name: /Spring sale/ }).click();
  await expect(page.getByRole("link", { name: /Spring teaser/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Plain post/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Tips thread/ })).toHaveCount(0);
});

test("with no labels the lists show no label filter", async ({ page }) => {
  await brain(page, "member", []);
  await page.goto("/t/acme22/posts");
  await expect(page.getByRole("list", { name: "Posts in November 2026" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Label" })).toHaveCount(0);
});

test("a post's page sets its labels without editing the post", async ({ page }) => {
  await brain(page, "member", [spring, evergreen]);
  const sent: unknown[] = [];
  const done = { ...post("p9", "Sent already", 9, [spring]), status: "published", published_at: "2026-11-09T09:00:00Z" };
  await page.route(/\/v1\/posts\/p9$/, (r) => r.fulfill({ json: done }));
  await page.route(/\/v1\/posts\/p9\/events/, (r) => r.fulfill({ json: { events: [], next_cursor: null } }));
  await page.route(/\/v1\/posts\/p9\/labels$/, (r) => {
    const body = r.request().postDataJSON() as { label_ids: string[] };
    sent.push(r.request().method(), body);
    return r.fulfill({ json: { ...done, labels: [spring, evergreen].filter((l) => body.label_ids.includes(l.id)) } });
  });
  await page.goto("/t/acme22/posts/p9");
  const block = page.getByRole("region", { name: "Labels" });
  await expect(block.getByLabel("Spring sale")).toBeChecked();
  const save = block.getByRole("button", { name: "Save labels" });
  await expect(save).toBeDisabled();
  await block.locator("label", { hasText: "Evergreen" }).click();
  await save.click();
  await expect(block.getByText("Labels saved. The post itself is unchanged.")).toBeVisible();
  expect(sent).toEqual(["PUT", { label_ids: ["l1", "l2"] }]);
});

test("several posts are picked in the list and labelled at once, and a full post is left as it was", async ({ page }) => {
  await brain(page, "member", [spring, evergreen]);
  const full = Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, name: `F${i}`, color: "gray" }));
  const month = [...posts(), post("p4", "Full post", 15, full)];
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.get("status") === "draft" ? [] : month }));
  const sent: [string, string[]][] = [];
  await page.route(/\/v1\/posts\/p\d\/labels$/, (r) => {
    const id = /posts\/(p\d)/.exec(r.request().url())![1]!;
    const { label_ids } = r.request().postDataJSON() as { label_ids: string[] };
    sent.push([id, label_ids]);
    return r.fulfill({ json: { ...month.find((p) => p.id === id)!, labels: [spring, evergreen].filter((l) => label_ids.includes(l.id)) } });
  });
  await page.goto("/t/acme22/posts");
  const list = page.getByRole("list", { name: "Posts in November 2026" });
  await expect(list).toContainText("Plain post");
  await expect(list.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Label posts" }).click();
  const bar = page.getByRole("region", { name: "Label posts" });
  await expect(bar.getByRole("button", { name: "Add" })).toBeDisabled();
  await list.getByRole("checkbox", { name: /Plain post/ }).check();
  await expect(bar).toContainText("1 post picked");
  await bar.getByRole("button", { name: "Pick all 4" }).click();
  await expect(bar).toContainText("4 posts picked");
  await bar.getByLabel("Label to add or remove").selectOption({ label: "Evergreen" });
  await bar.getByRole("button", { name: "Add" }).click();
  // The one that has it already is not written to.
  await expect(bar.getByRole("status")).toContainText('Put "Evergreen" on 2 posts.');
  await expect(bar).toContainText("1 post already had 10 labels");
  expect(sent).toEqual([["p1", ["l1", "l2"]], ["p3", ["l2"]]]);
  await expect(list.getByRole("listitem").filter({ hasText: "Plain post" }).last()).toContainText("Evergreen");
  await bar.getByRole("button", { name: "Remove" }).click();
  await expect(bar.getByRole("status")).toContainText('Took "Evergreen" off 3 posts.');
  await bar.getByRole("button", { name: "Done" }).click();
  await expect(list.getByRole("checkbox")).toHaveCount(0);
});
