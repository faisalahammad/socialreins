import { expect, test, type Page } from "@playwright/test";
import { queueReplies } from "./reply-queue";
import { openGroup } from "./nav";

test.use({ timezoneId: "Europe/Berlin" });

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
const account = (id: string, provider: string, name: string, set_ids: string[]) => ({
  id,
  provider,
  external_id: id,
  handle: id,
  display_name: name,
  avatar_url: null,
  token_expires_at: null,
  set_ids,
  dm_access: true,
  created_at: "2026-10-20T10:00:00Z",
});
// Two Bluesky accounts, a Facebook Page and a YouTube channel, in two sets.
const accounts = [
  account("bsky1", "bluesky", "Alice", ["sA"]),
  account("bsky2", "bluesky", "Bob Brand", ["sB"]),
  account("fb1", "facebook", "Acme Page", ["sA", "sB"]),
  account("yt1", "youtube", "Acme Channel", ["sB"]),
];
const sets = [
  { id: "sA", name: "Acme", is_default: false, account_ids: ["bsky1", "fb1"], account_count: 2, created_at: "", deleted_at: null },
  { id: "sB", name: "Brand B", is_default: false, account_ids: ["bsky2", "fb1", "yt1"], account_count: 3, created_at: "", deleted_at: null },
];
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const item = (id: string, accountId: string, platform: string, kind: string, text: string, minutes: number, extra: Record<string, unknown> = {}) => ({
  id,
  // A number is the item's own in its team, whatever its kind: c1 and d1 must not both be 1, or an address with that number
  // names whichever the page finds first (a DM is then taken for the comment, and the Inbox and Comments pass it back and forth).
  number: (Number(id.replace(/\D/g, "")) || 1) + ({ d: 100, m: 200, f: 300 }[id[0]] ?? 0),
  social_account_id: accountId,
  platform,
  kind,
  remote_id: `r-${id}`,
  remote_url: kind === "dm" ? null : `https://example.test/${id}`,
  parent_remote_id: null,
  root_remote_id: null,
  convo_id: kind === "dm" ? "convo1" : null,
  post_id: null as string | null,
  author: { id: `a-${id}`, handle: `fan-${id}`, name: `Fan ${id}`, avatar_url: null },
  text,
  received_at: ago(minutes),
  state: "open",
  replied_at: null as string | null,
  replies: [] as unknown[],
  assigned_to: null as { id: string; name: string } | null,
  contact_tags: [] as string[],
  ai_draft: null as string | null,
  ...extra,
});
type Row = ReturnType<typeof item>;
type View = { id: string; scope: string; name: string; filters: Record<string, string>; is_default: boolean; created_at: string; updated_at: string };
const view = (id: string, name: string, filters: Record<string, string>, is_default = false): View => ({ id, scope: "comments", name, filters, is_default, created_at: "", updated_at: "" });

const ourPost = { id: "post-1", number: 42, remote_id: "root-1", text: "Our new summer range is here", media_url: "https://img.test/summer.jpg", posted_at: "2026-11-20T10:00:00Z", url: "https://bsky.app/profile/alice/post/root-1", reply_count: 2, repost_count: 1, like_count: 7 };
const items = (): Row[] => [
  item("c1", "bsky1", "bluesky", "comment", "Love this post", 5, { post_id: "post-1", post: ourPost, parent_remote_id: "root-1" }),
  item("c2", "bsky2", "bluesky", "comment", "Where is my refund?", 10),
  item("c3", "fb1", "facebook", "comment", "Great shop", 15, { post_id: "post-1", post: ourPost, parent_remote_id: "root-1", replied_at: ago(3), replies: [], moderation: { hidden: false, liked: false, deleted: false, can: ["hide", "delete", "like"] } }),
  item("c4", "yt1", "youtube", "comment", "Nice video", 20, { video: { id: "v1", title: "How we pack orders", thumbnail_url: null, url: "https://youtube.test/v1" }, moderation: { hidden: false, liked: false, deleted: false, can: ["hold", "reject", "ban"] } }),
  item("m1", "bsky1", "bluesky", "mention", "Thanks @alice for the tip", 25),
  item("d1", "bsky1", "bluesky", "dm", "Hi, can we talk?", 30),
  item("f1", "bsky1", "bluesky", "follow", "", 35, { state: "done" }),
];

// A small in-memory brain: the inbox list and count with the filters Comments sends, and saved views.
async function brain(page: Page, opts: { views?: View[]; accounts?: typeof accounts; role?: string; automations?: Record<string, unknown>[]; inboxes?: Record<string, unknown>[] } = {}) {
  // Post pictures come through brain's image proxy: a 1 pixel picture for every link but ones marked "gone".
  await page.route(/\/v1\/public\/image\?/, (r) =>
    r.request().url().includes("gone")
      ? r.fulfill({ status: 404, body: "" })
      : r.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") }),
  );
  const state = {
    rows: items(),
    views: opts.views ?? ([] as View[]),
    asked: [] as URLSearchParams[],
    // The inbox each list call went through.
    through: [] as string[],
    countsAsked: [] as URLSearchParams[],
    inboxBodies: [] as unknown[],
    viewCalls: [] as { method: string; body: unknown }[],
    automations: (opts.automations ?? []) as Record<string, unknown>[],
    switched: [] as string[],
    patches: [] as unknown[],
    // Every bulk change, and the ids a test asks brain to refuse.
    bulk: [] as { ids: string[]; state?: string; assigned_to?: string | null }[],
    // Every bulk hide or show, with what it answered.
    moderated: [] as { ids: string[]; action: string }[],
    refuse: [] as string[],
    // Every reply sent from the reader, by the item it answered.
    replies: [] as { id: string; text: string }[],
  };
  const quiet = (i: Row) => ["follow", "like", "repost"].includes(i.kind);
  const matching = (q: URLSearchParams) => {
    const kind = q.get("kind");
    const accountIds = q.get("account_ids")?.split(",");
    const platforms = q.get("platforms")?.split(",");
    const search = q.get("q")?.toLowerCase();
    return (i: Row) =>
      (kind === "activity" ? quiet(i) : kind === "comments" ? ["comment", "mention"].includes(i.kind) : kind ? i.kind === kind : !quiet(i)) &&
      (!accountIds || accountIds.includes(i.social_account_id)) &&
      (!platforms || platforms.includes(i.platform)) &&
      (!q.get("post_id") || i.post_id === q.get("post_id")) &&
      (q.get("unanswered") === null || (q.get("unanswered") === "true") === !i.replied_at) &&
      (!search || i.text.toLowerCase().includes(search)) &&
      (!q.get("from") || i.received_at >= q.get("from")!) &&
      (!q.get("to") || i.received_at < q.get("to")!);
  };
  await page.route("**/auth/me", (route) => route.fulfill({ json: { ...me, current_team: { ...me.current_team, role: opts.role ?? "owner" } } }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: opts.accounts ?? accounts }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: sets }));
  await page.route(/\/v1\/posts\/post-1$/, (route) => route.fulfill({ json: { id: "post-1", number: 42, body: "Our new summer range is here", platform: "bluesky" } }));
  await page.route(/\/v1\/inbox-items\/[^/]+\/automations$/, (route) => route.fulfill({ json: { automations: [] } }));
  await page.route("**/v1/inboxes", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      state.inboxBodies.push(req.postDataJSON());
      return route.fulfill({ status: 201, json: { id: "i9", number: 9, name: req.postDataJSON().name, is_all: false, account_ids: req.postDataJSON().account_ids, filters: req.postDataJSON().filters, created_at: "", updated_at: "" } });
    }
    const open = (f: (i: Row) => boolean) => state.rows.filter((i) => i.state === "open" && !quiet(i) && f(i)).length;
    return route.fulfill({
      json: [{ id: "all", number: 1, name: "All", is_all: true, account_ids: [], filters: { kinds: [], keywords: [], unanswered: false }, created_at: "", updated_at: "", open_count: open(() => true), open_dm_count: open((i) => i.kind === "dm"), open_comment_count: open((i) => i.kind !== "dm") }, ...(opts.inboxes ?? [])],
    });
  });
  await page.route(/\/v1\/inboxes\/[^/]+\/items/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    state.asked.push(q);
    state.through.push(new URL(route.request().url()).pathname.split("/")[3]!);
    const match = matching(q);
    const rows = state.rows.filter((i) => match(i) && (q.get("kind") === "activity" || i.state === q.get("state")));
    const items = rows.sort((a, b) => b.received_at.localeCompare(a.received_at)).map((i) => ({ ...i, conversation: null }));
    // brain counts each post over the whole post, not the page: the numbers here are deliberately
    // larger than the rows this mock returns, so a header using them is visible.
    const posts = [...new Set(items.map((i) => i.post_id).filter(Boolean))];
    const post_counts = Object.fromEntries(posts.map((id) => [id, id === "post-1" ? { comments: 40, unanswered: 7 } : { comments: 1, unanswered: 1 }]));
    return route.fulfill({ json: { items, next_cursor: null, ...(posts.length ? { post_counts } : {}) } });
  });
  await page.route(/\/v1\/inboxes\/[^/]+\/count/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    state.asked.push(q);
    const match = matching(q);
    return route.fulfill({ json: { count: state.rows.filter((i) => match(i) && (q.get("kind") === "activity" || i.state === q.get("state"))).length } });
  });
  // The Comments chips' numbers: one answer for every chip, from the filters the list shares.
  await page.route(/\/v1\/comments\/counts/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    state.countsAsked.push(q);
    const accounts = q.get("account_ids")?.split(",");
    const scope = state.rows.filter(
      (i) =>
        ["comment", "mention"].includes(i.kind) &&
        (!q.get("state") || i.state === q.get("state")) &&
        (!accounts || accounts.includes(i.social_account_id)) &&
        (!q.get("post_id") || i.post_id === q.get("post_id")) &&
        (!q.get("q") || i.text.toLowerCase().includes(q.get("q")!.toLowerCase())),
    );
    const by_network: Record<string, number> = {};
    for (const i of scope) by_network[i.platform] = (by_network[i.platform] ?? 0) + 1;
    const moderation = (i: Row) => (i as { moderation?: { hidden?: boolean; held?: boolean } }).moderation;
    return route.fulfill({
      json: {
        all: scope.length,
        unanswered: scope.filter((i) => !i.replied_at).length,
        assigned_to_me: scope.filter((i) => i.assigned_to?.id === "u-me").length,
        hidden: scope.filter((i) => moderation(i)?.hidden || moderation(i)?.held).length,
        by_network,
      },
    });
  });
  await page.route(/\/v1\/inbox-items\/[^/]+$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const found = state.rows.find((i) => i.id === id || String(i.number) === id);
    if (found && route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      state.patches.push(body);
      if (body.discard_draft) found.ai_draft = null;
      if (body.state === "open" || body.state === "done") found.state = body.state;
      // brain answers the assignee with a name, which the reader's line says.
      if ("assigned_to" in body) found.assigned_to = body.assigned_to ? { id: body.assigned_to, name: "Me" } : null;
    }
    return found ? route.fulfill({ json: found }) : route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  // The bulk change: one answer per id, all or nothing, and a refused id answering 404 with its
  // id, as brain does when an id is not the team's.
  await page.route("**/v1/inbox-items/bulk", (route) => {
    const body = route.request().postDataJSON() as { ids: string[]; state?: string; assigned_to?: string | null };
    state.bulk.push(body);
    if (state.refuse.length) return route.fulfill({ status: 404, json: { error: "not_found", ids: state.refuse } });
    const results = body.ids.map((id) => {
      const found = state.rows.find((i) => i.id === id);
      if (!found) return { id, changed: false, error: "unchanged" };
      const moved = (body.state ? found.state !== body.state : false) || ("assigned_to" in body ? (found.assigned_to?.id ?? null) !== body.assigned_to : false);
      if (body.state) found.state = body.state;
      if ("assigned_to" in body) found.assigned_to = body.assigned_to ? { id: body.assigned_to, name: "Me" } : null;
      return moved ? { id, changed: true } : { id, changed: false, error: "unchanged" };
    });
    return route.fulfill({ json: { changed: results.filter((r) => r.changed).length, results } });
  });
  await page.route("**/v1/team/members", (route) => route.fulfill({ json: [{ id: "u-me", email: "me@example.com", name: "Me", role: "owner" }] }));
  // Bulk moderation: Meta comments take hide, show and delete, YouTube ones hold and publish,
  // anything else is skipped as brain would.
  await page.route("**/v1/inbox-items/bulk-moderate", (route) => {
    const body = route.request().postDataJSON() as { ids: string[]; action: string };
    state.moderated.push(body);
    const meta = body.action === "hide" || body.action === "unhide" || body.action === "delete";
    const results = body.ids.map((id) => {
      const found = state.rows.find((i) => i.id === id);
      if (!found) return { id, state: "skipped", error: "not_supported" };
      const row = found as typeof found & { moderation?: { hidden: boolean; deleted?: boolean; can: string[] } };
      if (meta && found.platform === "facebook") {
        if (body.action === "delete") {
          row.moderation = { ...row.moderation!, deleted: true, can: [] };
          return { id, state: "deleted" };
        }
        // `can` flips with the state, as brain sends it: hidden offers unhide, visible offers hide.
        row.moderation = {
          ...row.moderation!,
          hidden: body.action === "hide",
          can: body.action === "hide" ? ["unhide", "delete", "like"] : ["hide", "delete", "like"],
        };
        return { id, state: body.action === "hide" ? "hid" : "shown" };
      }
      if (!meta && found.platform === "youtube") {
        // Brain's `can` flips: a held comment offers publish, a published one offers hold.
        row.moderation = {
          ...row.moderation!,
          can: body.action === "hold" ? ["publish", "reject", "ban"] : ["hold", "reject", "ban"],
        };
        return { id, state: body.action === "hold" ? "held" : "published" };
      }
      return { id, state: "skipped", error: "not_supported" };
    });
    return route.fulfill({ json: { action: body.action, results } });
  });  await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const found = state.rows.find((i) => i.id === id)!;
    const body = route.request().postDataJSON();
    state.replies.push({ id, text: body.text });
    found.replied_at = new Date().toISOString();
    found.replies = [...found.replies, { id: `r${state.replies.length}`, kind: "public", text: body.text, remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: found.replied_at }];
    return route.fulfill({ status: 201, json: found });
  });
  await page.route("**/v1/automations", (route) => route.fulfill({ json: state.automations }));
  await page.route(/\/v1\/automations\/[^/]+\/(enable|disable)$/, (route) => {
    const [id, verb] = route.request().url().split("/").slice(-2) as [string, string];
    state.switched.push(`${id}:${verb}`);
    const at = state.automations.find((a) => a.id === id)!;
    at.active = verb === "enable";
    return route.fulfill({ json: at });
  });
  await page.route(/\/v1\/inbox-items\/[^/]+\/(thread|actions)$/, (route) => route.fulfill({ status: 422, json: { error: "not_a_thread" } }));
  // The replies under a comment that are items of their own: the rows whose parent chain leads to it, same account.
  await page.route(/\/v1\/inbox-items\/[^/]+\/replies$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const top = state.rows.find((i) => i.id === id);
    if (!top) return route.fulfill({ status: 404, json: { error: "not_found" } });
    const parents = new Set([top.remote_id]);
    const out: typeof state.rows = [];
    for (let grew = true; grew; ) {
      grew = false;
      for (const i of state.rows)
        if (i.id !== top.id && !out.includes(i) && i.social_account_id === top.social_account_id && i.parent_remote_id && parents.has(i.parent_remote_id)) {
          out.push(i);
          parents.add(i.remote_id);
          grew = true;
        }
    }
    return route.fulfill({ json: { items: out } });
  });
  await page.route("**/v1/views?*", (route) => {
    const scope = new URL(route.request().url()).searchParams.get("scope");
    route.fulfill({ json: state.views.filter((v) => v.scope === scope).sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name)) });
  });
  await page.route("**/v1/views", (route) => {
    const body = route.request().postDataJSON();
    state.viewCalls.push({ method: "POST", body });
    if (state.views.some((v) => v.name.toLowerCase() === String(body.name).toLowerCase())) return route.fulfill({ status: 409, json: { error: "name_taken" } });
    if (body.is_default) state.views = state.views.map((v) => ({ ...v, is_default: false }));
    const made = view(`v${state.views.length + 1}`, body.name, body.filters, body.is_default);
    state.views.push(made);
    return route.fulfill({ status: 201, json: made });
  });
  await page.route(/\/v1\/views\/[^/]+$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const found = state.views.find((v) => v.id === id)!;
    const body = route.request().postDataJSON();
    state.viewCalls.push({ method: route.request().method(), body });
    if (route.request().method() === "DELETE") {
      state.views = state.views.filter((v) => v.id !== id);
      return route.fulfill({ status: 204 });
    }
    if (body.is_default) state.views = state.views.map((v) => ({ ...v, is_default: false }));
    Object.assign(found, body);
    return route.fulfill({ json: found });
  });
  return state;
}

const list = (page: Page) => page.locator('ul[aria-label="Items"] > li:visible, ul[aria-label="Comments"] > li:visible');
const panel = (page: Page) => page.getByRole("complementary", { name: "Views and filters" });
// Opens one pill of the filter bar (a <details>), leaving it open when it already is.
const open = async (page: Page, title: string) => {
  const pill = panel(page).locator("details > summary").filter({ hasText: title }).first();
  if (!(await pill.locator("xpath=..").evaluate((e) => (e as HTMLDetailsElement).open))) await pill.click();
};
// Assigned, Dates and Moderation live inside More filters.
const more = (page: Page) => open(page, "More filters");
const texts = async (page: Page) => (await list(page).allInnerTexts()).map((t) => t.replace(/\s+/g, " "));

test("the sidebar lists Inbox, Automations, then Comments", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await openGroup(page, "Engage");
  await openGroup(page, "Workspace");
  await openGroup(page, "More");
  const links = page.getByRole("navigation", { name: "App" }).getByRole("link");
  const names = await links.allInnerTexts();
  expect(names.indexOf("Automations")).toBe(names.indexOf("Inbox") + 1);
  expect(names.indexOf("Comments")).toBe(names.indexOf("Automations") + 1);
});

test("lists the comments and mentions of every network, newest first, with the network, the account and the post", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  await expect(page.locator("#items-heading")).toContainText("Comments");
  // The flat list, newest first: grouping off, which is remembered.
  await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Group by post" })).not.toBeChecked();
  // Four comments and a mention: no DM, no follow.
  await expect(list(page)).toHaveCount(5);
  const rows = await texts(page);
  expect(rows[0]).toContain("Love this post");
  expect(rows[0]).toContain("Bluesky: Alice");
  expect(rows[0]).toContain("On: Our new summer range is here");
  expect(rows.some((r) => r.includes("Facebook: Acme Page") && r.includes("Great shop"))).toBe(true);
  expect(rows.some((r) => r.includes("YouTube: Acme Channel") && r.includes("On: How we pack orders"))).toBe(true);
  expect(rows.some((r) => r.includes("Mention") && r.includes("Thanks @alice"))).toBe(true);
  expect(rows.join(" ")).not.toContain("Hi, can we talk");
  // The badge is the count under the filters, the same number as the list.
  await expect(page.getByTestId("comments-count")).toContainText("5");
});

test("the filters carry the list's numbers, from one call, and marking one done moves them", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  await expect(list(page)).toHaveCount(5);
  // Each number is the length of the list its chip opens; Answered is the rest of Any.
  await open(page, "Replies");
  const radio = (name: RegExp) => page.getByRole("radio", { name });
  await expect(radio(/^Any/)).toHaveAccessibleName(/^Any\s+5$/);
  await expect(radio(/^Unanswered/)).toHaveAccessibleName(/^Unanswered\s+4$/);
  await expect(radio(/^Answered/)).toHaveAccessibleName(/^Answered\s+1$/);
  // The networks, the assignee and the hidden ones, each from the same answer.
  await open(page, "Networks");
  await expect(page.getByRole("checkbox", { name: /^Bluesky\s+3/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Facebook\s+1/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^YouTube\s+1/ })).toBeVisible();
  await more(page);
  await expect(page.getByRole("option", { name: "Me (0)" })).toBeAttached();
  await more(page);
  await expect(page.getByRole("checkbox", { name: /^Hidden or held for review\s+0/ })).toBeVisible();
  // One call for every chip, and every number came from that one answer.
  expect(new Set(b.countsAsked.map((q) => q.toString())).size).toBe(1);
  const asked = b.countsAsked[0]!;
  expect(asked.get("state")).toBe("open");
  expect(asked.get("tz")).toBe("Europe/Berlin");
  for (const k of ["answer", "assigned", "hidden", "platforms", "kind"]) expect(asked.has(k), k).toBe(false);

  // One marked done leaves the open list and moves the numbers without another visit.
  await page.goto("/comments?item=c1");
  const before = b.countsAsked.length;
  await open(page, "Replies");
  await page.getByRole("region", { name: "Item" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked done." })).toBeVisible();
  await open(page, "Replies");
  await expect(radio(/^Any/)).toHaveAccessibleName(/^Any\s+4$/);
  await expect(radio(/^Unanswered/)).toHaveAccessibleName(/^Unanswered\s+3$/);
  await expect(radio(/^Answered/)).toHaveAccessibleName(/^Answered\s+1$/);
  await expect(page.getByTestId("comments-count")).toContainText("4");
  expect(b.countsAsked.length).toBeGreaterThan(before);
});

test("a wide screen opens the first comment without naming it in the address; a phone keeps the list", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/comments");
  const reader = page.getByRole("region", { name: "Item" });
  await expect(reader.getByRole("button", { name: "Mark done" })).toBeVisible();
  await expect(page.getByText("Pick an item to read it and reply.")).toHaveCount(0);
  await expect(page).toHaveURL(/\/comments$/);
  // It is the top row of the list, so the highlighted row is in view.
  await expect(page.locator('li[id^="row-"] > a').first()).toHaveAttribute("aria-current", "true");
  // The row ticks hide until a pointer is over the row.
  const tick = page.getByRole("checkbox", { name: /^Select the / }).first();
  await expect(tick).toHaveCSS("opacity", "0");
  await tick.hover();
  await expect(tick).toHaveCSS("opacity", "1");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/comments");
  await expect(list(page).first()).toBeVisible();
  await expect(reader).toBeHidden();
});

test("bulk: space ticks a row, Escape drops the ticks, and Mark done moves the list and the numbers", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  // The flat list, so every row stands on its own.
  await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
  await page.reload();
  await expect(list(page)).toHaveCount(5);

  // Space ticks the row in focus, and Escape clears the selection before any filter.
  await page.locator('ul[aria-label="Items"] a').first().focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("picked-count")).toHaveText("1 selected");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("picked-count")).toHaveCount(0);
  // Escape in the list would otherwise clear the filters: they are still here.
  await expect(page).toHaveURL(/\/comments$/);

  // Three ticks, one request, and the row checkboxes carry the names.
  const comment = (who: string) => page.getByRole("checkbox", { name: `Select the comment from ${who}` });
  await comment("Fan c1").check();
  await comment("Fan c2").check();
  await comment("Fan c3").check();
  await expect(page.getByTestId("picked-count")).toHaveText("3 selected");
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByTestId("bulk-said")).toContainText("Marked 3 items done.");
  expect(b.bulk).toHaveLength(1);
  expect(b.bulk[0]!.state).toBe("done");
  expect([...b.bulk[0]!.ids].sort()).toEqual(["c1", "c2", "c3"]);
  // The same filters, the rest of the list, and the count read again.
  await expect(list(page)).toHaveCount(2);
  await expect(page.getByTestId("comments-count")).toContainText("2");
  await expect(page.getByTestId("picked-count")).toHaveCount(0);

  // One id that is not the team's refuses them all: nothing changes and the line names it.
  b.refuse = ["c4"];
  await comment("Fan c4").check();
  await page.getByRole("checkbox", { name: "Select the mention from Fan m1" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByTestId("bulk-said")).toContainText("Nothing changed: Fan c4 is no longer in this inbox.");
  await expect(list(page)).toHaveCount(2);
  await expect(page.getByTestId("bulk-said")).toBeVisible();
  // Clear puts the ticks away.
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByTestId("picked-count")).toHaveCount(0);
});

test("bulk: Hide asks first, names what it cannot touch, and reports each comment", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
  await page.reload();
  await expect(list(page)).toHaveCount(5);

  // A Facebook comment can be hidden, a Bluesky one cannot: ticking both names the gap first.
  await page.getByRole("checkbox", { name: "Select the comment from Fan c3" }).check();
  await page.getByRole("checkbox", { name: "Select the comment from Fan c1" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Hide", exact: true }).click();
  const ask = page.getByRole("dialog");
  await expect(ask).toContainText("Hide these comments?");
  await expect(ask).toContainText("1 comment will be hidden, up to 60 a minute.");
  await expect(ask).toContainText("Bluesky has no such moderation here");
  await ask.getByTestId("bulk-moderate-confirm").click();

  await expect(page.getByTestId("bulk-said")).toContainText("Hid 1 comment.");
  await expect(page.getByTestId("bulk-said")).toContainText("1 comment could not be hidden (Bluesky).");
  // Both ticked rows went; brain answers what it could not do.
  expect(b.moderated).toHaveLength(1);
  expect(b.moderated[0]!.action).toBe("hide");
  expect([...b.moderated[0]!.ids].sort()).toEqual(["c1", "c3"]);
  await expect(page.getByTestId("picked-count")).toHaveCount(0);

  // Cancelling sends nothing and keeps the line from before. c3 is hidden now, so Show is the one
  // that is offered.
  await page.getByRole("checkbox", { name: "Select the comment from Fan c3" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Show", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("bulk-said")).toContainText("Hid 1 comment.");
  expect(b.moderated).toHaveLength(1);
});

test("bulk: Hold and Publish work on YouTube comments and skip the rest", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
  await page.reload();

  // A YouTube comment can be held, a Facebook one cannot: the dialog says so first.
  await page.getByRole("checkbox", { name: "Select the comment from Fan c4" }).check();
  await page.getByRole("checkbox", { name: "Select the comment from Fan c3" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Hold", exact: true }).click();
  const ask = page.getByRole("dialog");
  await expect(ask).toContainText("Hold these comments for review?");
  await expect(ask).toContainText("1 comment will be held");
  await expect(ask).toContainText("Facebook has no such moderation here");
  await ask.getByTestId("bulk-moderate-confirm").click();
  await expect(page.getByTestId("bulk-said")).toContainText("Held 1 comment.");
  await expect(page.getByTestId("bulk-said")).toContainText("1 comment could not be held (Facebook).");
  expect(b.moderated).toHaveLength(1);
  expect(b.moderated[0]!.action).toBe("hold");
  expect([...b.moderated[0]!.ids].sort()).toEqual(["c3", "c4"]);

  // Held now, so the same comment offers Publish instead of Hold.
  await page.getByRole("checkbox", { name: "Select the comment from Fan c4" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Publish these comments?");
  await page.getByTestId("bulk-moderate-confirm").click();
  await expect(page.getByTestId("bulk-said")).toContainText("Published 1 comment.");
  expect(b.moderated[1]!.action).toBe("publish");
});

test("bulk: Delete asks first, warns it cannot be undone, and sends the selection", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
  await page.reload();

  await page.getByRole("checkbox", { name: "Select the comment from Fan c3" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Delete", exact: true }).click();
  const ask = page.getByRole("dialog");
  await expect(ask).toContainText("Delete these comments?");
  await expect(ask).toContainText("cannot be undone");
  await expect(ask).toContainText("1 comment will be deleted");
  await ask.getByTestId("bulk-moderate-confirm").click();
  await expect(page.getByTestId("bulk-said")).toContainText("Deleted 1 comment.");
  expect(b.moderated).toHaveLength(1);
  expect(b.moderated[0]).toEqual({ ids: ["c3"], action: "delete" });
});

test("follows the set picked in the header: the list, the counts and the address", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  await expect(list(page)).toHaveCount(5);
  // Nothing to clear yet, so Clear filters says so instead of doing nothing.
  await open(page, "Saved filters");
  await expect(panel(page).getByRole("button", { name: /Clear filters/ })).toBeDisabled();
  // The page's own Sets filter is gone: the header's set is the one set.
  await expect(panel(page).getByText("Sets", { exact: true })).toHaveCount(0);
  // Set A is Alice and the Page.
  await page.getByRole("button", { name: /^Set: / }).click();
  await page.locator("#set-menu").getByRole("button", { name: "Acme" }).click();
  await expect(page.getByRole("button", { name: "Set: Acme" })).toBeVisible();
  await expect(list(page)).toHaveCount(3);
  await expect(page.getByTestId("comments-count")).toContainText("3");
  await expect(page).toHaveURL(/\/comments$/);
  expect(b.asked.filter((q) => q.get("kind") === "comments").at(-1)!.get("account_ids")).toBe("bsky1,fb1");
  await expect.poll(() => b.countsAsked.at(-1)?.get("account_ids")).toBe("bsky1,fb1");
  // Only the set's networks and accounts are offered as filters.
  await open(page, "Accounts");
  await expect(panel(page).getByRole("checkbox", { name: /Bob Brand/ })).toHaveCount(0);
  // Another set refreshes the list, and a reload keeps it.
  await page.getByRole("button", { name: "Set: Acme" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "Brand B" }).click();
  await expect(list(page)).toHaveCount(3);
  expect((await texts(page)).join(" ")).toContain("Where is my refund?");
  // The reader follows the new list: it shows the list's first comment.
  const reader = page.getByRole("region", { name: "Item" });
  const firstAuthor = async () => (await list(page).first().locator("strong").first().innerText()).trim();
  await expect(reader).toContainText(await firstAuthor());
  await page.reload();
  await expect(page.getByRole("button", { name: "Set: Brand B" })).toBeVisible();
  await expect(list(page)).toHaveCount(3);
  // A comment opened by hand stays in the address, until another set is picked: then the address drops it and the
  // reader moves to the first comment of that set instead of staying on one that may not be in it.
  await list(page).nth(1).getByRole("link").first().click();
  await expect(page).toHaveURL(/item=/);
  await page.getByRole("button", { name: "Set: Brand B" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "Acme" }).click();
  await expect(list(page)).toHaveCount(3);
  await expect(page).not.toHaveURL(/item=/);
  await expect(reader).toContainText(await firstAuthor());
});

test("a Facebook comment Meta no longer has is said to be gone, and OK keeps it as deleted and done", async ({ page }) => {
  const b = await brain(page);
  const asked: string[] = [];
  await page.route(/\/v1\/inbox-items\/[^/]+\/check$/, (route) => {
    asked.push(new URL(route.request().url()).pathname.split("/")[3]!);
    return route.fulfill({ json: { exists: false } });
  });
  await page.route(/\/v1\/inbox-items\/[^/]+\/gone$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const row = b.rows.find((i) => i.id === id)!;
    row.state = "done";
    return route.fulfill({ json: row });
  });
  // Not answered yet: a comment with no reply is the one worth asking about.
  b.rows.find((i) => i.id === "c3")!.replied_at = null;
  await page.goto("/comments?item=c3");
  const dialog = page.getByRole("dialog", { name: "This comment is gone" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Fan c3");
  expect(asked).toEqual(["c3"]);
  await dialog.getByRole("button", { name: "OK" }).click();
  await expect(dialog).toBeHidden();
  // The comment is done, so the reader moves on to another one.
  await expect(page).not.toHaveURL(/item=c3/);
  expect(b.rows.find((i) => i.id === "c3")!.state).toBe("done");
});

test("a reload opens the list's first comment, while a link keeps the comment it names", async ({ page }) => {
  const b = await brain(page);
  // A done comment beside the open list.
  b.rows.find((i) => i.id === "c4")!.state = "done";
  await page.setViewportSize({ width: 1280, height: 800 });
  const reader = page.getByRole("region", { name: "Item" });
  await page.goto("/comments?item=c4");
  await expect(reader).toContainText("Nice video");
  await expect(page).toHaveURL(/item=4$/);
  // The same address after a reload: the open list's first comment, not the done one.
  await page.reload();
  await expect(page).not.toHaveURL(/item=/);
  await expect(reader).not.toContainText("Nice video");
  await expect(reader).toContainText(await list(page).first().locator("strong").first().innerText());
});

test("Only this post shows on a post with more than one comment", async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  await expect(list(page).first()).toBeVisible();
  // Two comments under the post of Alice and Acme Page: the chip is there. One comment: it is not.
  await expect(page.getByRole("button", { name: "Only this post" })).toHaveCount(1);
  await page.goto("/comments?account=bsky1");
  await expect(list(page).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Only this post" })).toHaveCount(0);
});

test("an old address or view with its own set moves that set to the header", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments?set=sB&answer=unanswered");
  await expect(page.getByRole("button", { name: "Set: Brand B" })).toBeVisible();
  await expect(page).toHaveURL(/\/comments\?answer=unanswered$/);
  // Brand B's unanswered: the refund and the video (the Page's comment is answered).
  await expect(list(page)).toHaveCount(2);
  // Nothing was listed before the header had the set.
  expect(b.asked.filter((q) => q.get("kind") === "comments").every((q) => q.get("account_ids") === "bsky2,fb1,yt1")).toBe(true);
});

test("filters by network, account and replies inside the header's set, all in the address", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments");
  await expect(list(page)).toHaveCount(5);
  // Bluesky has two accounts.
  await open(page, "Networks");
  await page.getByRole("checkbox", { name: "Bluesky" }).click();
  await expect(list(page)).toHaveCount(3);
  await open(page, "Accounts");
  await page.getByRole("checkbox", { name: /Bob Brand/ }).click();
  await expect(list(page)).toHaveCount(1);
  expect((await texts(page))[0]).toContain("Where is my refund?");
  const last = b.asked.filter((q) => q.get("kind") === "comments").at(-1)!;
  expect(last.get("account_ids")).toBe("bsky2");
  // Unanswered only.
  await open(page, "Replies");
  await page.getByRole("radio", { name: /^Answered/ }).click();
  await expect(page).toHaveURL(/answer=answered/);
  await expect(list(page)).toHaveCount(0);
  await expect(page.getByText("No comments match these filters.")).toBeVisible();
});

test("a view applies by click and by the number keys, Clear and 0 and Esc clear it, and none is deleted", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { views: [view("v1", "Bluesky", { network: "bluesky" }), view("v2", "Unanswered", { answer: "unanswered" })] });
  await page.goto("/comments?q=%20");
  await open(page, "Saved filters");
  const views = page.getByRole("list", { name: "Saved filters" });
  await expect(views.getByRole("button")).toHaveCount(2);
  // Choosing one applies it at once, and the bar names it.
  await views.getByRole("button", { name: /Bluesky/ }).click();
  await expect(page).toHaveURL(/network=bluesky/);
  await expect(views.getByRole("button", { name: /Bluesky/ })).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page).locator("summary", { hasText: /^Saved filters/ })).toContainText("Saved filters: Bluesky");
  await expect(list(page)).toHaveCount(3);
  // Key 2 swaps to the second view, 0 clears, Esc clears too (the first Esc shuts the dropdown).
  await page.keyboard.press("Escape");
  await expect(views).toBeHidden();
  await page.keyboard.press("2");
  await expect(page).toHaveURL(/answer=unanswered/);
  await expect(page).not.toHaveURL(/network=/);
  await expect(panel(page).locator("summary", { hasText: /^Saved filters/ })).toContainText("Saved filters: Unanswered");
  await page.keyboard.press("0");
  await expect(page).toHaveURL(/view=none/);
  await expect(list(page)).toHaveCount(5);
  await page.keyboard.press("1");
  await expect(list(page)).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/view=none/);
  await expect(list(page)).toHaveCount(5);
  // Clear is a button too, and the views are all still there.
  await open(page, "Saved filters");
  await views.getByRole("button", { name: /Bluesky/ }).click();
  await page.getByRole("button", { name: /Clear filters/ }).click();
  await expect(list(page)).toHaveCount(5);
  await expect(views.getByRole("button")).toHaveCount(2);
  // The keys do nothing while typing in the search box.
  await page.getByRole("searchbox", { name: "Search comments" }).fill("1");
  await expect(page).not.toHaveURL(/network=bluesky/);
});

test("the default view applies when Comments opens with no filters, shows, and Clear does not delete it", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page, { views: [view("v1", "Bluesky", { network: "bluesky" }, true), view("v2", "Unanswered", { answer: "unanswered" })] });
  await page.goto("/comments");
  await expect(page).toHaveURL(/network=bluesky/);
  await expect(list(page)).toHaveCount(3);
  await expect(page.getByTestId("default-view")).toContainText("Default: Bluesky");
  await open(page, "Saved filters");
  await page.getByRole("button", { name: /Clear filters/ }).click();
  await expect(page).toHaveURL(/view=none/);
  await expect(list(page)).toHaveCount(5);
  await expect(page.getByTestId("default-view")).toContainText("Default: Bluesky");
  expect(b.views).toHaveLength(2);
  // A link with its own filters keeps them, and a deep link to an item keeps the list as it is.
  await page.goto("/comments?answer=unanswered");
  await expect(page).not.toHaveURL(/network=/);
  await page.goto("/comments?item=c2");
  await expect(page).not.toHaveURL(/network=/);
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Where is my refund?");
});

test("saves the filters as a view, as the default, renames it and deletes it", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments?network=facebook&answer=answered");
  await expect(list(page)).toHaveCount(1);
  await open(page, "Saved filters");
  await page.getByLabel("Name these filters").fill("Answered on Facebook");
  await page.getByLabel("Open Comments with this filter").click();
  await page.getByRole("button", { name: "Save filter" }).click();
  await expect(page.getByRole("status").filter({ hasText: 'Saved the filter "Answered on Facebook", now your default' })).toBeVisible();
  expect(b.views[0]).toMatchObject({ name: "Answered on Facebook", is_default: true, filters: { network: "facebook", answer: "answered" } });
  const views = page.getByRole("list", { name: "Saved filters" });
  await expect(views.getByRole("button", { name: /Answered on Facebook/ })).toHaveAttribute("aria-pressed", "true");
  // The same name again is refused with words.
  await page.getByLabel("Name these filters").fill("answered on facebook");
  await page.getByRole("button", { name: "Save filter" }).click();
  await expect(page.getByText("You already have a view with that name")).toBeVisible();
  // Rename, stop using it by default, delete.
  await page.getByLabel("Manage the filter Answered on Facebook").click();
  await page.getByRole("button", { name: "Stop using by default" }).click();
  await expect(page.getByTestId("default-view")).toContainText("No default filter");
  await page.getByLabel("Manage the filter Answered on Facebook").click();
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("New name of the filter Answered on Facebook").fill("FB answered");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(views.getByRole("button", { name: /FB answered/ })).toBeVisible();
  await page.getByLabel("Manage the filter FB answered").click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(views).toHaveCount(0);
  expect(b.views).toHaveLength(0);
});

test("groups comments by post, on by default: the post's author, words, picture, network, date, link and counts, replies nested, a group folds", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  // A reply under Alice's comment, already answered: nested under it.
  b.rows.push(item("c5", "bsky1", "bluesky", "comment", "Agreed!", 4, { post_id: "post-1", post: ourPost, parent_remote_id: "r-c1", replied_at: ago(1) }));
  await page.goto("/comments");
  await expect(page.getByRole("checkbox", { name: "Group by post" })).toBeChecked();
  const groups = page.getByRole("region", { name: /^Comments on / });
  // The group with the newest unanswered comment first; mentions on no known post last.
  await expect(groups).toHaveCount(4);
  await expect(groups.first()).toHaveAccessibleName("Comments on Our new summer range is here");
  await expect(groups.last()).toHaveAccessibleName("Comments on Mentions elsewhere");
  const card = groups.first();
  // The post is the group's anchor, drawn in its network's own shape: its author, the account, the time.
  const post = card.locator("article");
  await expect(post).toContainText("Alice");
  await expect(post).toContainText("@bsky1");
  await expect(post).toContainText("Bluesky");
  await expect(post).toContainText("Our new summer range is here");
  // The post's own counts, not the three rows this page holds.
  await expect(card).toContainText("40 comments, 7 unanswered");
  await expect(post.locator("time")).toHaveAttribute("datetime", "2026-11-20T10:00:00Z");
  await expect(post.locator("img[data-media]")).toHaveAttribute("src", /\/v1\/public\/image\?url=https%3A%2F%2Fimg\.test%2Fsummer\.jpg/);
  await expect(card.getByRole("link", { name: /Open on Bluesky/ })).toHaveAttribute("href", "https://bsky.app/profile/alice/post/root-1");
  // One link to the post, not two.
  await expect(card.getByRole("link", { name: "Open the post" })).toHaveCount(0);
  // The reply sits right under the comment it answers, indented, under the post's own rail.
  const rows = card.locator("ul > li");
  await expect(rows.nth(0)).toContainText("Love this post");
  await expect(rows.nth(1)).toContainText("Agreed!");
  await expect(rows.nth(1)).toHaveClass(/ml-6/);
  await expect(rows.nth(2)).toContainText("Great shop");
  await expect(card.locator("ul")).toHaveClass(/border-l-2/);
  await expect(page.getByRole("region", { name: "Comments on How we pack orders" })).toContainText("1 comment, 1 unanswered");
  // A group folds, and J skips what is folded.
  await card.getByRole("button", { name: /^Hide the comments on/ }).click();
  await expect(card.locator("ul")).toHaveCount(0);
  await expect(post).toBeVisible();
  await card.getByRole("button", { name: /^Show the comments on/ }).click();
  await expect(rows).toHaveCount(3);
  // One post's comments only: a chip that seeds the Post chip under the filters.
  await card.getByRole("button", { name: "Only this post" }).click();
  await expect(page).toHaveURL(/post=post-1/);
  await expect(panel(page).getByText(/^Post:/)).toBeVisible();
  await expect(list(page)).toHaveCount(3);
});

test("a long caption keeps one line and the rest folds open behind Show more", async ({ page }) => {
  const b = await brain(page);
  const long = "A long caption. ".repeat(20);
  for (const r of b.rows) if (r.post_id === "post-1") (r as unknown as { post: typeof ourPost }).post = { ...ourPost, text: long };
  await page.goto("/comments");
  const card = page.getByRole("region", { name: /^Comments on A long caption/ });
  await card.getByRole("button", { name: "Show more" }).click();
  await expect(card.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
});

test("Activity shows follows, likes and reposts", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  await more(page);
  await page.getByRole("checkbox", { name: /Activity instead of comments/ }).click();
  await expect(page).toHaveURL(/show=activity/);
  await expect(list(page)).toHaveCount(1);
  await expect(list(page).first()).toContainText("Followed you");
});

test("More filters holds Assigned, Dates and Moderation, counts them, and a set one is a chip to clear", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  const summaries = panel(page).locator("summary");
  for (const name of ["Saved filters", "Networks", "Accounts", "Replies", "More filters", "Use these comments"]) await expect(summaries.filter({ hasText: name })).toHaveCount(1);
  for (const name of ["Assigned", "Dates", "Moderation"]) await expect(summaries.filter({ hasText: name })).toHaveCount(0);
  await more(page);
  const menu = panel(page).locator("details[open]");
  for (const name of ["Assigned", "Dates", "Moderation"]) await expect(menu.getByRole("heading", { name, exact: true })).toBeVisible();
  // The pill's badge is how many of the three are set.
  const pill = summaries.filter({ hasText: "More filters" });
  await page.getByRole("checkbox", { name: /Activity instead of comments/ }).click();
  await expect(pill).toHaveAccessibleName(/More filters\s+1/);
  const chips = panel(page).getByRole("list", { name: "Active filters" });
  await expect(chips.getByRole("listitem")).toHaveText(["Moderation: Activity"]);
  // Its own chip clears it, and Clear filters clears the rest.
  await chips.getByRole("button", { name: "Clear the moderation filter" }).click();
  await expect(page).not.toHaveURL(/show=activity/);
  await expect(chips).toHaveCount(0);
  await more(page);
  await page.getByLabel("Assigned to").selectOption({ label: "Me" });
  await expect(page).toHaveURL(/assigned=/);
  await expect(chips.getByRole("listitem")).toHaveText(["Assigned: Me"]);
  await open(page, "Saved filters");
  await panel(page).getByRole("button", { name: /Clear filters/ }).click();
  await expect(page).not.toHaveURL(/assigned=/);
  await expect(chips).toHaveCount(0);
});

test("Save as inbox makes a comments-only inbox in one click", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments?network=bluesky&q=refund&answer=unanswered&post=post-1");
  await open(page, "Use these comments");
  await page.getByRole("button", { name: "Save as inbox" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Made the inbox" })).toContainText('"Comments: Bluesky, "refund""');
  await expect(page.getByRole("status").filter({ hasText: "An inbox does not hold one post" })).toBeVisible();
  expect(b.inboxBodies[0]).toEqual({
    name: 'Comments: Bluesky, "refund"',
    account_ids: ["bsky1", "bsky2"],
    filters: { kinds: ["comment", "mention"], keywords: ["refund"], unanswered: true },
  });
  await expect(page.getByRole("link", { name: "Open it" })).toHaveAttribute("href", /\/inbox\/9$/);
});

test("Automate comments like this opens the rule builder with the set and the keyword, on the AI draft rule", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments?set=sA&q=price");
  await expect(page).not.toHaveURL(/set=/);
  await open(page, "Use these comments");
  await page.getByRole("link", { name: "Automate comments like this" }).click();
  await expect(page).toHaveURL(/\/automations\/new\?template=comment-ai-draft&set=sA&keywords=price/);
});

test("a member cannot make inboxes or automations from comments, and the page says why", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { role: "member" });
  await page.goto("/comments");
  await open(page, "Use these comments");
  await expect(page.getByRole("button", { name: "Save as inbox" })).toHaveCount(0);
  await expect(page.getByText("Team owners and admins can make an inbox or an automation")).toBeVisible();
});

test("says what to do with no account, and what LinkedIn and X need", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { accounts: [] });
  await page.goto("/comments");
  await expect(page.getByText("No accounts connected")).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect an account" })).toBeVisible();
  await expect(page.getByText("LinkedIn comments need LinkedIn's approval")).toBeVisible();
});

test("an item opens in the same page, J and K move, and a DM address moves to the Inbox", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  await list(page).first().getByRole("link").click();
  await expect(page).toHaveURL(/\/comments\?item=1$/);
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Love this post");
  // J follows the drawn order: Alice's comment, then the same post's next comment.
  await page.keyboard.press("j");
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Great shop");
  await page.keyboard.press("j");
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Where is my refund?");
  await page.keyboard.press("k");
  await page.keyboard.press("k");
  await page.keyboard.press("k");
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Love this post");
  await page.goto("/comments?item=d1");
  await expect(page).toHaveURL(/\/inbox\?item=101$/);
});

test("the post is drawn first like Bluesky, with its author, words, picture and read-only actions", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  // A Facebook comment on a Page post that is not ours: the same card, in Facebook's own shape.
  b.rows.push(
    item("c9", "fb1", "facebook", "comment", "Is this vegan?", 2, {
      parent_remote_id: "fb-post-7",
      root_remote_id: "fb-post-7",
      post: { id: null, number: null, remote_id: "fb-post-7", text: "Our autumn menu is here", media_url: "https://img.test/autumn.jpg", posted_at: "2026-11-22T09:00:00Z", url: "https://facebook.test/7" },
    }),
  );
  await page.goto("/comments?item=c1");
  const reader = page.getByRole("region", { name: "Item" });
  const post = reader.getByRole("article", { name: "Bluesky post" });
  // The post leads the reader, small: who posted it, the first lines and the picture as a thumbnail. The person
  // and the conversation follow, with nothing between, and the comment being answered is on screen.
  await expect(post).toBeVisible();
  await expect(post).toContainText("Alice");
  await expect(post).toContainText("Our new summer range is here");
  await expect(post.locator("img[data-media]")).toHaveAttribute("src", /\/v1\/public\/image\?url=https%3A%2F%2Fimg\.test%2Fsummer\.jpg/);
  await expect(post.getByRole("group", { name: "Bluesky actions, read only" })).toHaveCount(0);
  const postAt = await post.boundingBox();
  const threadAt = await reader.getByRole("list", { name: "Thread" }).boundingBox();
  const tabsAt = await reader.getByRole("tablist", { name: "Sections" }).boundingBox();
  // No large header for the commenter: the comment names its person itself, in the thread right under the post.
  expect(postAt!.y).toBeLessThan(threadAt!.y);
  await expect(reader.getByRole("list", { name: "Thread" }).locator('[data-row="them"]').first()).toContainText("Fan c1");
  expect(threadAt!.y - (postAt!.y + postAt!.height)).toBeLessThan(80);
  // One scrollbar: the thread is not a scroll box of its own.
  expect(await reader.getByRole("list", { name: "Thread" }).evaluate((el) => getComputedStyle(el).overflowY)).toBe("visible");
  // The sections sit at the foot, not between the post and the conversation.
  expect(threadAt!.y).toBeLessThan(tabsAt!.y);
  expect(postAt!.height).toBeLessThan(140);
  await expect(reader.getByRole("list", { name: "Thread" }).locator("li").first()).toBeInViewport();
  // And the thread has room, not a sliver: the panel's own row used to allow zero.
  expect(threadAt!.height).toBeGreaterThan(100);
  // Opened, the post is drawn like its network at full size, and the choice is remembered for the next item.
  await reader.getByRole("button", { name: "Show the whole post" }).click();
  await expect(reader.getByRole("button", { name: "Show less of the post" })).toHaveAttribute("aria-expanded", "true");
  // The comment is ours, so the account that received it is the post's author.
  await expect(post).toBeVisible();
  await expect(post).toContainText("Alice");
  await expect(post).toContainText("@bsky1");
  await expect(post).toContainText("Our new summer range is here");
  await expect(post.locator("img")).toHaveAttribute("src", /\/v1\/public\/image\?url=https%3A%2F%2Fimg\.test%2Fsummer\.jpg/);
  await expect(post.locator("time")).toHaveAttribute("datetime", "2026-11-20T10:00:00Z");
  await expect(post.getByRole("link", { name: /Open on Bluesky/ })).toHaveAttribute("href", "https://bsky.app/profile/alice/post/root-1");
  // The network's row is read only, with the counts brain read and no buttons.
  const actions = post.getByRole("group", { name: "Bluesky actions, read only" });
  await expect(actions).toBeVisible();
  await expect(actions).toContainText("7");
  await expect(actions.getByRole("button")).toHaveCount(0);
  await expect(actions.getByRole("link")).toHaveCount(0);

  // A post brain only read from the network keeps its caption and its own Facebook shape.
  await page.goto("/comments?item=9");
  const fb = reader.getByRole("article", { name: "Facebook post" });
  await expect(fb).toBeVisible();
  await expect(fb).toContainText("Acme Page");
  await expect(fb).toContainText("Our autumn menu is here");
  await expect(fb.locator("img")).toHaveAttribute("src", /\/v1\/public\/image\?url=https%3A%2F%2Fimg\.test%2Fautumn\.jpg/);
  await expect(fb.getByRole("link", { name: /Open on Facebook/ })).toHaveAttribute("href", "https://facebook.test/7");
  await expect(fb.getByRole("group", { name: "Facebook actions, read only" })).toContainText("Like");
  // A comment whose post the network gave no caption for shows no post block.
  await page.goto("/comments?item=2");
  const plain = page.getByRole("region", { name: "Item" });
  await expect(plain).toContainText("Where is my refund?");
  await expect(plain.locator('[data-row="context"]')).toHaveCount(0);
});

test("a post picture that no longer loads leaves a plain tile, in the list and in the reader", async ({ page }) => {
  const b = await brain(page);
  for (const r of b.rows as { post?: { media_url: string } | null }[]) if (r.post) r.post = { ...r.post, media_url: "https://img.test/gone.jpg" };
  await page.goto("/comments?item=c1");
  const reader = page.getByRole("region", { name: "Item" });
  await expect(reader.getByRole("article", { name: "Bluesky post" }).locator('[data-media="none"]')).toBeVisible();
  await expect(reader.getByRole("article", { name: "Bluesky post" }).locator("img")).toHaveCount(0);
});

test("the shortcut help lists the view keys, and not the inbox stepping keys", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  await expect(list(page)).toHaveCount(5);
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog.getByRole("heading", { name: "Moving" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Filters" })).toBeVisible();
  await expect(dialog).toContainText("Apply the saved view with that number");
  await expect(dialog).toContainText("Clear every filter");
  await expect(dialog).not.toContainText("Next inbox");
  // The keys that work on every page follow the page's own.
  await expect(dialog.getByRole("heading", { name: "Go to" })).toBeVisible();
  // Escape closes it; the top bar's Keyboard button opens it again and gets the focus back.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  const keyboard = page.getByRole("button", { name: "Keyboard shortcuts" });
  await keyboard.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(keyboard).toBeFocused();
});

test("Clear and a view also reset the keyword box, and keep the Done tab and the open item", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { views: [view("v1", "Unanswered", { answer: "unanswered" })] });
  await page.goto("/comments?view=none");
  const box = page.getByRole("searchbox", { name: "Search comments" });
  await box.fill("refund");
  await expect(page).toHaveURL(/q=refund/);
  await expect(list(page)).toHaveCount(1);
  await open(page, "Saved filters");
  await page.getByRole("button", { name: /Clear filters/ }).click();
  await expect(box).toHaveValue("");
  await page.waitForTimeout(600);
  await expect(page).not.toHaveURL(/q=/);
  await expect(list(page)).toHaveCount(5);
  // Applying a view that has no keyword empties the box too.
  await box.fill("shop");
  await expect(list(page)).toHaveCount(1);
  await open(page, "Saved filters");
  await panel(page).getByRole("button", { name: /Unanswered/ }).click();
  await expect(box).toHaveValue("");
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/answer=unanswered/);
  await expect(page).not.toHaveURL(/q=/);
});

test("the Done tab and the open item survive a filter, Clear and a view", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page, { views: [view("v1", "Bluesky", { network: "bluesky" })] });
  b.rows.find((i) => i.id === "c2")!.state = "done";
  await page.goto("/comments?state=done&item=c2&view=none");
  await expect(list(page)).toHaveCount(1);
  await open(page, "Networks");
  await page.getByRole("checkbox", { name: "Bluesky" }).click();
  await expect(page).toHaveURL(/state=done/);
  // The address says the item by its number once it has loaded.
  await expect(page).toHaveURL(/item=(c2|2)/);
  await page.keyboard.press("0");
  await expect(page).toHaveURL(/view=none/);
  await expect(page).toHaveURL(/state=done/);
  await expect(page).toHaveURL(/item=(c2|2)/);
  await open(page, "Saved filters");
  await panel(page).getByRole("button", { name: /Bluesky/ }).click();
  await expect(page).toHaveURL(/state=done/);
  // The tabs keep Clear's "no default" too.
  await page.getByRole("button", { name: /Clear filters/ }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(/view=none/);
});

test("the default view does not come back when its last filter is unticked, or after Clear and a tab", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { views: [view("v1", "Facebook", { network: "facebook" }, true)] });
  await page.goto("/comments");
  await expect(page).toHaveURL(/network=facebook/);
  await open(page, "Networks");
  await page.getByRole("checkbox", { name: "Facebook" }).click();
  await expect(page).not.toHaveURL(/network=/);
  await expect(list(page)).toHaveCount(5);
  await page.waitForTimeout(500);
  await expect(page).not.toHaveURL(/network=/);
  // A visit from the sidebar is a new visit: the default applies again.
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Comments" }).click();
  await expect(page).toHaveURL(/network=facebook/);
  // Making a view the default while unfiltered does not jump to it.
  await open(page, "Saved filters");
  await page.getByRole("button", { name: /Clear filters/ }).click();
  await expect(page).toHaveURL(/view=none/);
  await expect(list(page)).toHaveCount(5);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Done", exact: true }).click();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/view=none/);
  await expect(page).not.toHaveURL(/network=/);
});

test("Esc closes a view's menu first and leaves the filters alone", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { views: [view("v1", "Bluesky", { network: "bluesky" })] });
  await page.goto("/comments?network=bluesky");
  await open(page, "Saved filters");
  await page.getByLabel("Manage the filter Bluesky").click();
  await expect(page.getByRole("button", { name: "Rename" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Rename" })).toBeHidden();
  await expect(page).toHaveURL(/network=bluesky/);
});

test("a long view name and a long account name never widen the panel past its pane", { tag: "@cross-browser" }, async ({ page }) => {
  const long = "A view with a name that goes on and on to sixty characters or so";
  const wide = [...accounts.slice(0, 3), account("fb2", "facebook", "Alex R. Rivera - Solutions Architect (DevOps and AI) - a very long Page name", ["sA"])];
  await brain(page, { views: [view("v1", long, { network: "bluesky" }, true)], accounts: wide });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/comments?view=none");
  await expect(list(page).first()).toBeVisible();
  await open(page, "Accounts");
  const sizes = await panel(page).evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(sizes.scroll).toBeLessThanOrEqual(sizes.client);
  // The view's menu is reachable without scrolling the panel sideways.
  await open(page, "Saved filters");
  await page.getByLabel(`Manage the filter ${long}`).click();
  await expect(page.getByRole("button", { name: "Rename" })).toBeVisible();
});

const rule = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  number: Number(id.replace(/\D/g, "")) || 1,
  name,
  active: true,
  activated_at: "",
  trigger: "comment_received",
  conditions: { social_set_id: null, account_ids: [], post_remote_ids: [], keywords: ["price"], first_per_author: false },
  actions: [{ type: "ai_draft_reply", prompt: "Be kind" }],
  fallback_public_reply: null,
  created_by: "u-me",
  created_at: "",
  updated_at: "",
  runs: { sent: 7, skipped: 2, failed: 0, running: 0, total: 9, count: 9, last_at: new Date(Date.now() - 3 * 3_600_000).toISOString() },
  ...extra,
});
const dmRule = rule("a2", "Welcome DM", { trigger: "dm_received", actions: [{ type: "send_dm", text: "Hi" }] });

test("the Rules panel lists the rules on comments and mentions with their run counts, and a switch turns one off", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page, { automations: [rule("a1", "Price drafts"), rule("a3", "Mention thanks", { trigger: "mention_received", active: false, runs: undefined }), dmRule] });
  await page.goto("/comments");
  await open(page, "Use these comments");
  const rules = page.getByRole("region", { name: "Comment rules" });
  await expect(rules.getByRole("listitem")).toHaveCount(2);
  await expect(rules).not.toContainText("Welcome DM");
  await expect(rules.getByRole("listitem").filter({ hasText: "Price drafts" })).toContainText("7 done, 2 skipped, 0 failed. Last run 3 hours ago.");
  await expect(rules.getByRole("listitem").filter({ hasText: "Mention thanks" })).toContainText("No runs yet.");
  await expect(rules.getByRole("link", { name: "Price drafts" })).toHaveAttribute("href", /\/automations\/1$/);
  await rules.getByRole("switch", { name: "Price drafts" }).click();
  await expect(rules.getByRole("switch", { name: "Price drafts" })).toHaveAttribute("aria-checked", "false");
  expect(b.switched).toEqual(["a1:disable"]);
});

test("the Rules panel says there are none, and a member sees the state but no switch", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { automations: [] });
  await page.goto("/comments");
  await open(page, "Use these comments");
  await expect(page.getByRole("region", { name: "Comment rules" })).toContainText("No rules yet");
  const m = await page.context().newPage();
  await brain(m, { role: "member", automations: [rule("a1", "Price drafts")] });
  await m.goto("/comments");
  await open(m, "Use these comments");
  const rules = m.getByRole("region", { name: "Comment rules" });
  await expect(rules.getByRole("listitem")).toContainText("On");
  await expect(rules.getByRole("switch")).toHaveCount(0);
});

test("Automate comments like this is not offered for filters that reach no account", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  // TikTok has no comments here, so a TikTok-only pick reaches nothing: a rule with no scope would answer every account.
  await page.goto("/comments?network=tiktok");
  await open(page, "Use these comments");
  await expect(page.getByRole("link", { name: "Automate comments like this" })).toHaveCount(0);
  await expect(page.getByText("These filters reach no account, so there is nothing to automate.")).toBeVisible();
});

test("an AI draft is shown as not sent: use it to fill the reply box, or throw it away", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  b.rows[1]!.ai_draft = "So sorry about the wait! Your refund is on its way.";
  await page.goto("/comments?item=c2");
  const draft = page.getByText("AI draft, not sent.");
  await expect(draft).toBeVisible();
  await expect(page.getByLabel("Reply publicly")).toHaveValue("");
  await page.getByRole("button", { name: "Use this draft" }).click();
  await expect(page.getByLabel("Reply publicly")).toHaveValue("So sorry about the wait! Your refund is on its way.");
  await page.getByRole("button", { name: "Throw it away" }).click();
  await expect(draft).toHaveCount(0);
  expect(b.patches).toEqual([{ discard_draft: true }]);
  // Nothing was sent by any of it.
  await expect(page.getByText("Reply sent.")).toHaveCount(0);
});

test("Generate replies shows compact rows: Use fills the box, Reply sends that one at once, Regenerate asks for new ones", async ({ page }) => {
  const b = await brain(page);
  const asked: unknown[] = [];
  await page.route(/\/v1\/team\/ai$/, (route) =>
    route.fulfill({ json: { source: "ours", tone: null, features: { comment_replies: { mode: "suggest", skip_handled: true } }, ours_available: true, metered: false, usage: null, key: null, auto_automation: null } }),
  );
  await page.route(/\/v1\/inbox-items\/[^/]+\/suggestions$/, (route) => {
    asked.push(route.request().postDataJSON());
    const fresh = asked.length === 1 ? ["Thanks so much!", "Glad you like it", "It ships Friday"] : ["New one here", "Another fresh one", "A third take"];
    return route.fulfill({ json: { suggestions: fresh, model: "m", set_id: `set-${asked.length}` } });
  });
  // What each reply says about the suggestion it came from.
  const picked: unknown[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/v1\/inbox-items\/[^/]+\/reply-jobs$/.test(r.url())) picked.push(r.postDataJSON().suggestion ?? null);
  });
  await page.goto("/comments?item=c2");
  const detail = page.getByRole("region", { name: "Item" });
  // Nothing is written until it is asked for.
  await expect(detail.getByRole("region", { name: "Reply suggestions" })).toHaveCount(0);
  await detail.getByRole("button", { name: "Generate replies" }).click();
  const rows = detail.getByRole("region", { name: "Reply suggestions" });
  await expect(rows.getByText("It ships Friday")).toBeVisible();
  // Use fills the box for editing and sends nothing.
  await rows.getByRole("button", { name: "Use: Glad you like it" }).click();
  await expect(detail.getByLabel("Reply publicly")).toHaveValue("Glad you like it");
  await expect(detail.getByLabel("Reply publicly")).toBeFocused();
  expect(b.replies).toEqual([]);
  // Regenerate opens a note first; Esc closes it, asks nothing and gives the focus back.
  expect(asked).toEqual([{ previous: [] }]);
  const again = rows.getByRole("button", { name: "Regenerate" }).first();
  await again.click();
  const panel = page.getByRole("dialog", { name: "Regenerate replies" });
  await expect(panel.getByLabel(/What should change/)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(again).toBeFocused();
  expect(asked).toHaveLength(1);
  // With no note it asks for new ones, leaving out the ones on screen, and sends no reply.
  await again.click();
  await panel.getByRole("button", { name: "Regenerate" }).click();
  await expect(rows.getByText("New one here")).toBeVisible();
  await expect(rows.getByText("It ships Friday")).toHaveCount(0);
  expect(asked.at(-1)).toEqual({ previous: ["Thanks so much!", "Glad you like it", "It ships Friday"] });
  expect(b.replies).toHaveLength(0);
  // A note goes with it as what should change; Enter in the note asks too.
  await again.click();
  await panel.getByLabel(/What should change/).fill("Shorter, mention the free plan");
  await page.keyboard.press("Enter");
  await expect.poll(() => asked.length).toBe(3);
  expect(asked.at(-1)).toEqual({ previous: ["New one here", "Another fresh one", "A third take"], feedback: "Shorter, mention the free plan" });
  expect(b.replies).toHaveLength(0);
  await expect(panel).toHaveCount(0);
  // Quick picks write the note: the first as it is, the next after a comma. Cancel keeps it for the next time.
  await again.click();
  await expect(panel.getByLabel(/What should change/)).toHaveValue("");
  await panel.getByRole("button", { name: "More casual" }).click();
  await panel.getByRole("button", { name: "Ask a question" }).click();
  await expect(panel.getByLabel(/What should change/)).toHaveValue("More casual, ask a question");
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel).toHaveCount(0);
  expect(asked).toHaveLength(3);
  await again.click();
  await panel.getByRole("button", { name: "Regenerate" }).click();
  await expect.poll(() => asked.length).toBe(4);
  expect(asked.at(-1)).toMatchObject({ feedback: "More casual, ask a question" });
  // Use, then a change, then the box's own button: the reply still says which suggestion it started from.
  await rows.getByRole("button", { name: "Use: Another fresh one" }).click();
  await detail.getByLabel("Reply publicly").fill("Another fresh one, see you Friday");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => picked.length).toBe(1);
  expect(picked[0]).toEqual({ index: 1, set_id: "set-4" });
  // The reader moved on to the next comment at once; a reply typed by hand there names no suggestion.
  await expect(detail).not.toContainText("Where is my refund?");
  await detail.getByLabel("Reply publicly").fill("Typed by hand");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => picked.length).toBe(2);
  expect(picked[1]).toBeNull();
  // The answered comment stays in the list once brain has it, marked, with what was said under it.
  await expect(page.getByRole("link", { name: /Where is my refund\? Replied: Another fresh one, see you Friday/ })).toHaveCount(1);
});

test("Reply with a suggestion sends that one at once, and the next comment opens while it goes out", async ({ page }) => {
  const b = await brain(page);
  await page.route(/\/v1\/team\/ai$/, (route) =>
    route.fulfill({ json: { source: "ours", tone: null, features: { comment_replies: { mode: "suggest", skip_handled: true } }, ours_available: true, metered: false, usage: null, key: null, auto_automation: null } }),
  );
  await page.route(/\/v1\/inbox-items\/[^/]+\/suggestions$/, (route) => route.fulfill({ json: { suggestions: ["Thanks so much!", "Glad you like it", "It ships Friday"], model: "m", set_id: "set-1" } }));
  const picked: unknown[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/v1\/inbox-items\/[^/]+\/reply-jobs$/.test(r.url())) picked.push(r.postDataJSON().suggestion ?? null);
  });
  await page.goto("/comments?item=c2");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: "Generate replies" }).click();
  const rows = detail.getByRole("region", { name: "Reply suggestions" });
  await rows.getByRole("button", { name: "Reply with: It ships Friday" }).click();
  await expect.poll(() => b.replies).toEqual([{ id: "c2", text: "It ships Friday" }]);
  // The reply names the suggestion it is: the third of the set brain kept.
  expect(picked).toEqual([{ index: 2, set_id: "set-1" }]);
  await expect(detail).not.toContainText("Where is my refund?");
  await expect(page.getByTestId("reply-status")).toContainText(/Sending a reply|Reply to .* sent\./);
});

const aiOn = { source: "ours", tone: null, features: { comment_replies: { mode: "suggest", skip_handled: true } }, ours_available: true, metered: false, usage: null, key: null, auto_automation: null, reply_setup: false };

test("Generate replies before the setup is saved sends an owner to the team's setup, or to the set's", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/team\/ai$/, (route) => route.fulfill({ json: aiOn }));
  let answer: Record<string, unknown> = { error: "setup_needed", level: "team", set_id: null };
  await page.route(/\/v1\/inbox-items\/[^/]+\/suggestions$/, (route) => route.fulfill({ status: 409, json: answer }));
  await page.goto("/comments?item=c2");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: "Generate replies" }).click();
  const rows = detail.getByRole("region", { name: "Reply suggestions" });
  await expect(rows.getByRole("status")).toHaveText("AI replies need a setup first. Set up AI replies");
  await expect(rows.getByRole("link", { name: "Set up AI replies" })).toHaveAttribute("href", "/t/acme22/ai#reply-instructions");
  // Not an error, and nothing else of the suggestions shows.
  await expect(rows.getByRole("alert")).toHaveCount(0);
  await expect(rows.getByText("AI writes them.")).toHaveCount(0);
  // A set that switched replies on for itself has its own setup, in its row on the Sets page.
  answer = { error: "setup_needed", level: "set", set_id: "sB" };
  await detail.getByRole("button", { name: "Generate replies" }).click();
  await expect(rows.getByRole("link", { name: "Set up AI replies" })).toHaveAttribute("href", "/t/acme22/sets?replies=sB");
});

test("Generate replies before the setup is saved tells a member whom to ask", async ({ page }) => {
  await brain(page, { role: "member" });
  await page.route(/\/v1\/team\/ai$/, (route) => route.fulfill({ json: aiOn }));
  await page.route(/\/v1\/inbox-items\/[^/]+\/suggestions$/, (route) => route.fulfill({ status: 409, json: { error: "setup_needed", level: "team", set_id: null } }));
  await page.goto("/comments?item=c2");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: "Generate replies" }).click();
  const rows = detail.getByRole("region", { name: "Reply suggestions" });
  await expect(rows.getByRole("status")).toHaveText("Ask an owner or admin to set up AI replies.");
  await expect(rows.getByRole("link")).toHaveCount(0);
});

test("Generate replies is offered when only a set switched Comment replies on", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/team\/ai$/, (route) => route.fulfill({ json: { ...aiOn, features: { comment_replies: { mode: "off", skip_handled: true } }, reply_setup: true } }));
  await page.route(/\/v1\/team\/ai\/reply-setup$/, (route) =>
    route.fulfill({ json: { level: "team", set_id: null, setup: true, setup_at: null, mode: null, instructions: null, instructions_from: null, rules: [], rules_off: [], language: "en", extra_languages: [], sets: [{ set_id: "sB", name: "Brand B", mode: "suggest", setup: true }], limits: { instructions_chars: 2000, rules: 30, rule_chars: 200, languages: [{ code: "en", name: "English" }], extra_languages: 5 } } }),
  );
  await page.goto("/comments?item=c2");
  await expect(page.getByRole("button", { name: "Generate replies" })).toBeVisible();
});

test("Generate replies is not offered while the team's Comment replies are off", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/team\/ai$/, (route) =>
    route.fulfill({ json: { source: "ours", tone: null, features: { comment_replies: { mode: "off", skip_handled: true } }, ours_available: true, metered: false, usage: null, key: null, auto_automation: null } }),
  );
  await page.goto("/comments?item=c2");
  await expect(page.getByLabel("Reply publicly")).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate replies" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Reply suggestions" })).toHaveCount(0);
});

test("the reader's tabs hold the reply, the item's own details and its automations, and the Actions menu keeps the network's", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  const tabs = detail.getByRole("tablist", { name: "Sections" });
  // Reply is the one that opens: the box and the thread are the main path.
  await expect(tabs.getByRole("tab", { name: "Reply" })).toHaveAttribute("aria-selected", "true");
  await expect(detail.getByLabel("Reply publicly")).toBeVisible();
  // Assignment, tags, the contact, a testimonial and a task are not part of replying: they are in Details.
  await expect(detail.getByLabel("Assign to")).toBeHidden();
  await tabs.getByRole("tab", { name: "Details" }).click();
  await expect(detail.getByLabel("Assign to")).toBeVisible();
  await expect(detail.getByLabel("Reply publicly")).toBeHidden();
  await expect(detail.getByRole("button", { name: "Add as testimonial" })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Create task" })).toBeVisible();
  // Assign from it; the line is read over the tabs wherever it was made.
  await detail.getByRole("button", { name: "Assign to me" }).click();
  await expect(detail.getByRole("status").filter({ hasText: "Assigned to Me." })).toBeVisible();
  expect(b.patches).toEqual([{ assigned_to: "u-me" }]);
  // The Actions menu keeps the network's own actions, closed until it is asked for.
  // It sits on the comment itself, so in the Reply section.
  await detail.getByRole("tab", { name: "Reply" }).click();
  const opener = detail.getByRole("button", { name: "Actions for Fan c1" });
  await opener.click();
  await expect(detail.getByRole("group", { name: "Actions for Fan c1" })).toBeVisible();
  // Escape closes it and hands the focus back to the button that opened it, without clearing a filter.
  await page.keyboard.press("Escape");
  await expect(detail.getByRole("group", { name: "Actions for Fan c1" })).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("a comment row opens that comment, and the post opens the first unanswered comment of its group", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  // A newer comment on the same post, already answered: the group's first drawn comment, but not the one to answer.
  b.rows.push(item("c6", "bsky1", "bluesky", "comment", "Already answered here", 2, { post_id: "post-1", post: ourPost, parent_remote_id: "root-1", replied_at: ago(1) }));
  await page.goto("/comments");
  const card = page.getByRole("region", { name: /^Comments on Our new summer range/ });
  await expect(card.locator("ul > li").first()).toContainText("Already answered here");
  // The post's own line is a link to that comment, so a middle click opens it in a new tab like any link.
  await expect(card.getByRole("link", { name: /open the first comment/ })).toHaveAttribute("href", /\/comments\?item=1$/);
  await card.getByRole("link", { name: /open the first comment/ }).click();
  await expect(page).toHaveURL(/item=1$/);
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Love this post");
  // A comment row opens that comment.
  await page.goto("/comments");
  const again = page.getByRole("region", { name: /^Comments on Our new summer range/ });
  await again.getByRole("link", { name: /Great shop/ }).click();
  await expect(page).toHaveURL(/item=3$/);
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Great shop");
  // With nothing left unanswered, the post opens the first comment drawn.
  for (const r of b.rows) if (r.post_id === "post-1") r.replied_at = ago(1);
  await page.goto("/comments");
  await page.getByRole("region", { name: /^Comments on Our new summer range/ }).getByRole("link", { name: /open the first comment/ }).click();
  await expect(page).toHaveURL(/item=6$/);
});

test("the tabs switch with the keyboard, keep the choice for the person, and say what each holds", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  const tabs = detail.getByRole("tablist", { name: "Sections" });
  const reply = tabs.getByRole("tab", { name: "Reply" });
  const details = tabs.getByRole("tab", { name: "Details" });
  const automations = tabs.getByRole("tab", { name: /^Automations/ });
  // The tablist is one stop: arrows, Home and End move the choice and the focus with it.
  await reply.focus();
  await page.keyboard.press("ArrowRight");
  await expect(details).toHaveAttribute("aria-selected", "true");
  await expect(details).toBeFocused();
  await expect(detail.getByRole("tabpanel", { name: /^Details/ })).toBeVisible();
  await page.keyboard.press("End");
  await expect(automations).toHaveAttribute("aria-selected", "true");
  await expect(detail.getByRole("tabpanel", { name: /^Automations/ })).toBeVisible();
  await page.keyboard.press("Home");
  await expect(reply).toHaveAttribute("aria-selected", "true");
  // The last tab is remembered per person, on the next item too.
  await page.keyboard.press("ArrowLeft");
  await expect(automations).toHaveAttribute("aria-selected", "true");
  await page.goto("/comments?item=c2");
  const next = page.getByRole("region", { name: "Item" });
  await expect(next.getByRole("tablist", { name: "Sections" }).getByRole("tab", { name: /^Automations/ })).toHaveAttribute("aria-selected", "true");
  // R brings the box back from any tab.
  await page.keyboard.press("r");
  await expect(next.getByRole("tab", { name: "Reply" })).toHaveAttribute("aria-selected", "true");
  await expect(next.getByLabel("Reply publicly")).toBeFocused();
  // It comes back at its full height, not the 2px a panel hidden while it measured would leave.
  expect((await next.getByLabel("Reply publicly").boundingBox())?.height).toBeGreaterThan(40);
});


test("the Automations tab says what ran and, for the rest, why, and links the rule builder", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/inbox-items\/c1\/automations$/, (route) =>
    route.fulfill({
      json: {
        automations: [
          { automation_id: "a1", automation_number: 7, name: "Price to DM", outcome: "ran", reasons: [] },
          { automation_id: "a2", automation_number: 8, name: "Welcome", outcome: "not_matched", reasons: ["wrong_trigger"] },
        ],
      },
    }),
  );
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  const tab = detail.getByRole("tab", { name: /^Automations/ });
  // The tab carries a count, and the reasons are no longer a fold under the thread.
  await expect(tab).toContainText("2");
  await expect(detail.getByText("1 of 2 automations ran")).toBeVisible();
  await expect(detail.getByRole("region", { name: "Automations" })).toHaveCount(0);
  await tab.click();
  const panel = detail.getByRole("region", { name: "Automations" });
  await expect(panel.getByText("Price to DM")).toBeVisible();
  await expect(panel).toContainText("ran.");
  await expect(panel.getByRole("link", { name: "Welcome" })).toHaveAttribute("href", /\/automations\/8$/);
  await expect(panel).toContainText("It is for a different kind of item");
  // The rule builder starts from this item's account.
  await expect(detail.getByRole("link", { name: "Open the rule builder" })).toHaveAttribute("href", /\/automations\/new\?template=comment-ai-draft&accounts=bsky1/);
});

test("the reply box sends from its own toolbar, the count beside Send", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments?item=c2");
  const detail = page.getByRole("region", { name: "Item" });
  const box = detail.getByLabel("Reply publicly");
  await expect(detail.getByRole("button", { name: "Saved reply into the reply" })).toBeVisible();
  await box.fill("A new pair is on its way.");
  await expect(detail.getByText("25 of 300 characters")).toBeVisible();
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => b.replies).toEqual([{ id: "c2", text: "A new pair is on its way." }]);
  await expect(page.getByTestId("reply-status")).toContainText(/Sending a reply|Reply to .* sent\./);
});

// The states a real person runs into: the account behind an item is gone, its sign-in expired, a search finds
// nothing, and another tab moved the item while this one had it open.

test("an item whose account was removed folds its notice open, takes no reply, and can still be marked done", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { accounts: accounts.filter((a) => a.id !== "bsky1") });
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  // It blocks the reply, so it is the one line that starts open.
  const line = detail.getByRole("button", { name: "Account removed" });
  await expect(line).toBeVisible();
  await expect(line).toHaveAttribute("aria-expanded", "true");
  await expect(detail.getByRole("note")).toContainText("This account was removed.");
  await expect(detail.getByRole("note").getByRole("link", { name: "Open Accounts" })).toHaveAttribute("href", "/t/acme22/connections");
  await expect(detail.getByText("an account no longer connected")).toBeVisible();
  // Nothing can go out from an account that is not there, so the box is not offered.
  await expect(detail.getByLabel("Reply publicly")).toBeHidden();
  await detail.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked done." })).toBeVisible();
});

test("an account that needs reconnecting is one banner above the filters, a short hint in its comments, and Reconnect opens a popup", { tag: "@cross-browser" }, async ({ page, context, baseURL }) => {
  let fixed = false;
  await brain(page);
  await page.route("**/v1/connections", (route) => route.fulfill({ json: accounts.map((a) => (a.id === "yt1" && !fixed ? { ...a, status: "reconnect" } : a)) }));
  // brain's connect flow, ending back on this site as its callback does.
  await context.route("**/connections/youtube/redirect*", (route) => {
    fixed = true;
    // A page that moves on, as WebKit takes no fulfilled redirect.
    return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(new URL("/connections?connected=youtube", baseURL).href)})</script>` });
  });
  await page.goto("/comments?item=c4");
  const detail = page.getByRole("region", { name: "Item" });
  const banner = page.getByRole("status").filter({ hasText: "YouTube Acme Channel: Reconnect to reply" });
  // Once on the page, between the filters and the list; the comment says it in the same short words and nothing longer.
  await expect(banner).toHaveCount(1);
  // The network is a highlighted chip with its mark (hidden from screen readers) and its name in words.
  const chip = banner.locator("[data-network-chip]");
  await expect(chip).toHaveText("YouTube");
  await expect(chip.locator("svg")).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByText("Reconnect to reply")).toHaveCount(2);
  await expect(detail.getByRole("button", { name: "YouTube Acme Channel: Reconnect to reply" })).toBeVisible();
  await expect(page.getByText(/sign-in expired|connected before SocialReins/)).toHaveCount(0);
  const above = await banner.evaluate((el) => {
    const filters = document.querySelector('[aria-label="Views and filters"]')!;
    const rows = document.querySelector("li[data-row-id]")!;
    // A notice, not a row of the list: it leads the page, above the filters.
    return Boolean(el.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING) && Boolean(filters.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(above).toBe(true);
  // The reply box stays: a send that fails says why, and the hint says what to do first.
  await expect(detail.getByLabel("Reply publicly")).toBeVisible();
  // The button opens the connect flow in a popup; when it comes back the page asks again and the banner is gone.
  const popup = page.waitForEvent("popup");
  await banner.getByRole("button", { name: "Reconnect Acme Channel" }).click();
  await popup;
  await expect(banner).toHaveCount(0);
  await expect(page.getByText("Reconnect to reply")).toHaveCount(0);
});

test("reconnecting X from the reply banner asks for the inbox scopes", { tag: "@cross-browser" }, async ({ page, context, baseURL }) => {
  const x = { ...account("x1", "x", "Harun R.", ["sA", "sB"]), status: "reconnect" };
  await brain(page, { accounts: [...accounts, x] as unknown as typeof accounts });
  let asked = "";
  await context.route("**/connections/x/redirect*", (route) => {
    asked = route.request().url();
    // A page that moves on, as WebKit takes no fulfilled redirect.
    return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(new URL("/connections?connected=x", baseURL).href)})</script>` });
  });
  await page.goto("/comments");
  const banner = page.getByRole("status").filter({ hasText: "Harun R." });
  await expect(banner).toContainText("Reconnect to reply");
  const popup = page.waitForEvent("popup");
  await banner.getByRole("button", { name: "Reconnect Harun R." }).click();
  await popup;
  await expect.poll(() => asked).toContain("/connections/x/redirect");
  expect(asked).toContain("inbox=1");
});

test("a member sees the reconnect banner without a button, and says who can", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, { role: "member", accounts: accounts.map((a) => (a.id === "bsky1" ? { ...a, status: "reconnect" } : a)) as unknown as typeof accounts });
  await page.goto("/comments");
  const banner = page.getByRole("status").filter({ hasText: "Bluesky Alice: Reconnect to reply" });
  await expect(banner).toContainText("Ask a team owner or admin.");
  await expect(banner.getByRole("button")).toHaveCount(0);
});

test("a sent reply makes the comment done and opens the next one, like Mark done", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  // Brain marks an answered comment done (brain #301).
  await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const found = b.rows.find((i) => i.id === id)!;
    Object.assign(found, { state: "done", replied_at: new Date().toISOString() });
    return route.fulfill({ status: 201, json: found });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByRole("heading", { name: "Fan c1" })).toBeVisible();
  await detail.getByLabel("Reply publicly").fill("Thanks!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  // The answered comment leaves the Open list and the next one in it is open and highlighted, with its reply box in focus.
  await expect(detail.getByRole("heading", { name: "Fan c3" })).toBeVisible();
  await expect(page).not.toHaveURL(/item=c1/);
  await expect(page.locator('li[data-row-id] > a[aria-current="true"]')).toContainText("Fan c3");
  await expect(detail.getByLabel("Reply publicly")).toBeFocused();
  await expect(page.locator("li[data-row-id]").filter({ hasText: "Love this post" })).toHaveCount(0);
});

test("the last open comment, answered and opened again under Done, has an empty reply box", async ({ page }) => {
  const b = await brain(page);
  await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const found = b.rows.find((i) => i.id === id)!;
    Object.assign(found, { state: "done", replied_at: new Date().toISOString() });
    return route.fulfill({ status: 201, json: found });
  });
  b.rows = [item("c1", "bsky1", "bluesky", "comment", "The only comment", 5)];
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/comments");
  const detail = page.getByRole("region", { name: "Item" });
  const box = detail.getByLabel("Reply publicly");
  await box.fill("Thanks!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator("li[data-row-id]")).toHaveCount(0);
  await page.getByRole("link", { name: "Done", exact: true }).click();
  await expect(page.locator("li[data-row-id]")).toContainText("The only comment");
  await expect(box).toHaveValue("");
});

test("answering a post's newest comment keeps the posts in their order and the next comment in view", async ({ page }) => {
  const b = await brain(page);
  await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const found = b.rows.find((i) => i.id === id)!;
    Object.assign(found, { state: "done", replied_at: new Date().toISOString() });
    return route.fulfill({ status: 201, json: found });
  });
  // Three posts. The first leads only by its newest comment: without that one its next comment is the oldest of all.
  const post = (n: number, text: string) => ({ post_id: `post-${n}`, post: { ...ourPost, id: `post-${n}`, number: n, remote_id: `root-${n}`, text }, parent_remote_id: `root-${n}` });
  b.rows = [
    item("c1", "bsky1", "bluesky", "comment", "Newest on the bank post", 5, post(1, "The bank post")),
    item("c2", "bsky1", "bluesky", "comment", "On the login post", 10, post(2, "The login post")),
    item("c3", "bsky1", "bluesky", "comment", "On the third post", 20, post(3, "The third post")),
    ...[4, 5, 6, 7, 8].map((n) => item(`c${n}`, "bsky1", "bluesky", "comment", `More on the third post ${n}`, 20 + n, post(3, "The third post"))),
    item("c9", "bsky1", "bluesky", "comment", "Older on the bank post", 90, post(1, "The bank post")),
  ];
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.goto("/comments?item=c1");
  const groups = page.getByRole("region", { name: /^Comments on / });
  const names = ["Comments on The bank post", "Comments on The login post", "Comments on The third post"];
  for (const [at, name] of names.entries()) await expect(groups.nth(at)).toHaveAccessibleName(name);
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByLabel("Reply publicly").fill("Thanks!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  // The next comment of the same post opens, and its post has not sunk under the others.
  await expect(detail.getByRole("heading", { name: "Fan c9" })).toBeVisible();
  await expect(page.locator("#row-c1")).toHaveCount(0);
  for (const [at, name] of names.entries()) await expect(groups.nth(at)).toHaveAccessibleName(name);
  const current = page.locator('li[data-row-id] > a[aria-current="true"]');
  await expect(current).toContainText("Fan c9");
  await expect(current).toBeInViewport({ ratio: 1 });
  // A reload takes the order again: the bank post's open comment is now the oldest.
  await page.reload();
  await expect(groups.first()).toHaveAccessibleName("Comments on The login post");
  await expect(groups.last()).toHaveAccessibleName("Comments on The bank post");
});

test("a Bluesky comment has Like right on it: one press, no menu, and the heart follows Bluesky's own state", async ({ page }) => {
  await brain(page);
  const asked: string[] = [];
  let liked = false;
  await page.route(/\/v1\/inbox-items\/c1\/actions$/, (route) => {
    if (route.request().method() === "POST") {
      const { action, confirm } = route.request().postDataJSON();
      asked.push(`${action}:${confirm}`);
      liked = action === "like";
      return route.fulfill({ json: { remote_id: null } });
    }
    return route.fulfill({ json: { viewer: { liked, reposted: false, following: false, blocking: false, muted: false, thread_muted: false }, viewer_error: null, convo: null, hidden: false, log: [] } });
  });
  await page.goto("/comments?item=c1");
  const thread = page.getByRole("region", { name: "Item" }).getByRole("list", { name: "Thread" });
  const like = thread.getByRole("button", { name: "Like", exact: true });
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click();
  const on = thread.getByRole("button", { name: "Liked", exact: true });
  await expect(on).toHaveAttribute("aria-pressed", "true");
  await on.click();
  await expect(thread.getByRole("button", { name: "Like", exact: true })).toHaveAttribute("aria-pressed", "false");
  expect(asked).toEqual(["like:true", "unlike:true"]);
});

test("a Facebook comment has Like right on it: one press likes it as the account, another takes it back", async ({ page }) => {
  const b = await brain(page);
  const asked: string[] = [];
  await page.route(/\/v1\/inbox-items\/c3\/moderate$/, (route) => {
    const { action } = route.request().postDataJSON();
    asked.push(action);
    const found = b.rows.find((i) => i.id === "c3")! as Row & { moderation: { liked: boolean; can: string[] } };
    found.moderation = { ...found.moderation, liked: action === "like", can: ["hide", "delete", action === "like" ? "unlike" : "like"] };
    return route.fulfill({ json: found });
  });
  await page.goto("/comments?item=c3&replies=all");
  const detail = page.getByRole("region", { name: "Item" });
  const like = detail.getByRole("button", { name: "Like", exact: true });
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click();
  const liked = detail.getByRole("button", { name: "Liked", exact: true });
  await expect(liked).toHaveAttribute("aria-pressed", "true");
  await liked.click();
  await expect(detail.getByRole("button", { name: "Like", exact: true })).toHaveAttribute("aria-pressed", "false");
  expect(asked).toEqual(["like", "unlike"]);
  // A network that takes no like on a comment offers none.
  await page.goto("/comments?item=c4");
  await expect(detail.getByRole("heading", { name: "Fan c4" })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Like", exact: true })).toHaveCount(0);
});

test("Like shows at once, before Meta has answered, and goes back with the reason when Meta refuses", async ({ page }) => {
  const b = await brain(page);
  let answer: (() => void) | null = null;
  let refuse = false;
  await page.route(/\/v1\/inbox-items\/c3\/moderate$/, async (route) => {
    const { action } = route.request().postDataJSON();
    // Meta answers only when the test says so, so what shows before that is the page's own doing.
    await new Promise<void>((resolve) => (answer = resolve));
    if (refuse) return route.fulfill({ status: 422, json: { error: "meta_reconnect_required", message: "Meta refused the Page's token." } });
    const found = b.rows.find((i) => i.id === "c3")! as Row & { moderation: { liked: boolean; can: string[] } };
    found.moderation = { ...found.moderation, liked: action === "like", can: ["hide", "delete", action === "like" ? "unlike" : "like"] };
    return route.fulfill({ json: found });
  });
  await page.goto("/comments?item=c3&replies=all");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: "Like", exact: true }).click();
  const liked = detail.getByRole("button", { name: "Liked", exact: true });
  await expect(liked).toHaveAttribute("aria-pressed", "true");
  await expect(liked).toBeEnabled();
  await expect.poll(() => answer !== null).toBe(true);
  (answer as (() => void) | null)?.();
  await expect(liked).toHaveAttribute("aria-pressed", "true");

  // The second press is refused: it comes back to Liked, and the reason shows beside it.
  refuse = true;
  answer = null;
  await liked.click();
  await expect(detail.getByRole("button", { name: "Like", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => answer !== null).toBe(true);
  (answer as (() => void) | null)?.();
  await expect(detail.getByRole("button", { name: "Liked", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(detail.getByRole("alert")).toBeVisible();
});

test("Mark done works with a reply box open and a draft in it, by button, by Esc then E, and keeps the draft", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  await page.goto("/comments?item=c1");
  await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByLabel("Reply publicly").fill("Thanks, glad you like it");
  // The button is not behind the box and not disabled by it.
  await detail.getByRole("button", { name: "Mark done" }).click();
  await expect.poll(() => b.patches.at(-1)).toMatchObject({ state: "done" });
  await expect(page.locator("#row-c1")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Your draft is kept." })).toBeVisible();
  // Nothing was sent, and the draft is still on its comment when it comes back (Undo puts the row back and opens it).
  expect(b.replies).toHaveLength(0);
  await page.getByRole("button", { name: /^Undo marking/ }).click();
  await expect(detail.getByLabel("Reply publicly")).toHaveValue("Thanks, glad you like it");
  // Typing keeps the E key, so Esc leaves the box first; then E marks it done from the keyboard.
  await detail.getByLabel("Reply publicly").press("e");
  // The letter went into the box (wherever the caret was) and marked nothing.
  await expect(detail.getByLabel("Reply publicly")).toHaveValue(/^.*Thanks, glad you like it.*$/);
  expect((await detail.getByLabel("Reply publicly").inputValue()).length).toBe("Thanks, glad you like it".length + 1);
  await detail.getByLabel("Reply publicly").press("Escape");
  await expect(detail.getByRole("heading").first()).toBeFocused();
  await page.keyboard.press("e");
  await expect(page.locator("#row-c1")).toHaveCount(0);
  await expect.poll(() => b.patches.filter((p) => (p as { state?: string }).state === "done")).toHaveLength(2);
  // The reader's Mark done is in reach however tall the reply area is.
  await expect(detail.getByRole("button", { name: "Mark done" })).toBeInViewport();
});

test("an empty search names the words and Clear brings every comment back", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/comments");
  const box = page.getByRole("searchbox", { name: "Search comments" });
  await box.fill("nothing like this");
  await expect(page.getByText('No comments match "nothing like this".')).toBeVisible();
  await page.getByRole("region", { name: /^Comments/ }).getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(list(page)).toHaveCount(5);
  await expect(box).toHaveValue("");
});

test("a reply whose comment is not in the list names that comment, and says it was answered and liked; one under its comment does not", async ({ page }) => {
  const b = await brain(page);
  // c5 answers c1, which is listed: it nests under it. c7 answers a comment that is done and not listed.
  b.rows.push(item("c5", "bsky1", "bluesky", "comment", "Agreed!", 4, { post_id: "post-1", post: ourPost, parent_remote_id: "r-c1" }));
  b.rows.push(
    item("c7", "fb1", "facebook", "comment", "Still waiting on the size", 3, {
      post_id: "post-1",
      post: ourPost,
      parent_remote_id: "r-gone",
      reply_to: { id: "gone", author_name: "Dana", text: "Does it come in blue?", replied_at: ago(20), liked: true },
    }),
  );
  await page.goto("/comments");
  const orphan = page.locator("#row-c7");
  // Grouped by post, the comment it answers is drawn right above it, as the top of the thread, with the two words.
  const parent = page.getByTestId("thread-parent");
  await expect(parent).toHaveCount(1);
  await expect(parent).toContainText("Dana");
  await expect(parent).toContainText("Does it come in blue?");
  await expect(parent.getByText("Replied", { exact: true })).toBeVisible();
  await expect(parent.getByText("Liked", { exact: true })).toBeVisible();
  await expect(orphan.getByTestId("reply-line")).toHaveCount(0);
  await expect(page.locator("#row-c5").getByTestId("reply-line")).toHaveCount(0);
  const [p, r] = [(await parent.boundingBox())!, (await orphan.boundingBox())!];
  expect(r.y).toBeGreaterThanOrEqual(p.y + p.height - 1);
  expect(r.x).toBeGreaterThan(p.x);
  // The reader opens it on the comment it answers, with the same two words, and the reply itself is the open one.
  await orphan.getByRole("link").click();
  const reader = page.getByRole("region", { name: "Item" });
  const context = reader.locator('li[data-row="context"]');
  await expect(context).toContainText("In reply to Dana");
  await expect(context).toContainText("Does it come in blue?");
  await expect(context.getByText("Replied", { exact: true })).toBeVisible();
  await expect(context.getByText("Liked", { exact: true })).toBeVisible();
  await expect(reader.getByText("Still waiting on the size")).toBeVisible();
});

test("with no comments at all there is no reader, no shortcut hints and no Group by post; a search brings the tools back", async ({ page }) => {
  const b = await brain(page);
  b.rows.length = 0;
  await page.goto("/comments");
  await expect(page.getByText("No comments yet.")).toBeVisible();
  await expect(page.getByText("Pick an item to read it and reply.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Item" })).toHaveCount(0);
  // The page itself carries no keyboard button; the top bar has the app-wide one.
  await expect(page.getByRole("main").getByRole("button", { name: "Keyboard shortcuts" })).toHaveCount(0);
  await expect(page.getByLabel("Group by post")).toHaveCount(0);
  // The shortcut key still opens the help.
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Searching is narrowing, not emptiness: the usual view is back.
  await page.getByRole("searchbox", { name: "Search comments" }).fill("zzz");
  await expect(page.getByText('No comments match "zzz".')).toBeVisible();
  await expect(page.getByText("Pick an item to read it and reply.")).toBeVisible();
});

test("an item marked done in another tab turns into Done with Reopen, never a second Mark done", { tag: "@cross-browser" }, async ({ page }) => {
  await page.clock.install();
  const b = await brain(page);
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByRole("button", { name: "Mark done" })).toBeVisible();
  // The other tab did it: the item is done and gone from the open list this tab polls.
  b.rows.find((i) => i.id === "c1")!.state = "done";
  await page.clock.runFor(31_000);
  await expect(detail.getByRole("button", { name: "Reopen" })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Mark done" })).toHaveCount(0);
  await expect(detail.getByText("Done.")).toBeVisible();
});

test("filters by one custom inbox: the list goes through it, the address and a saved filter keep it, a deleted one says so", { tag: "@cross-browser" }, async ({ page }) => {
  const vip = { id: "i5", number: 5, name: "VIP", is_all: false, account_ids: ["fb1"], filters: { kinds: ["comment", "mention"], keywords: [], unanswered: false }, created_at: "", updated_at: "", open_count: 1 };
  const b = await brain(page, { inboxes: [vip] });
  await page.goto("/comments");
  await expect(list(page)).toHaveCount(5);
  // Comments have no inbox of their own: there is no Inbox pill until an address carries one.
  await expect(panel(page).locator("summary").filter({ hasText: "Inbox" })).toHaveCount(0);
  await page.goto("/comments?inbox=5");
  await expect.poll(() => b.through.at(-1)).toBe("i5");
  await expect(page.getByTestId("inbox-summary")).toContainText('In the inbox "VIP"');
  await expect(panel(page).locator("summary").filter({ hasText: "Inbox: VIP" })).toBeVisible();
  // A saved filter keeps the inbox.
  await open(page, "Saved filters");
  await page.getByLabel("Name these filters").fill("VIP comments");
  await page.getByRole("button", { name: "Save filter" }).click();
  await expect.poll(() => b.views[0]?.filters).toEqual({ inbox: "5" });
  // Any inbox goes back to every comment.
  await open(page, "Inbox");
  await page.getByRole("radio", { name: "Any inbox" }).click();
  await expect(page).not.toHaveURL(/inbox=/);
  await expect.poll(() => b.through.at(-1)).toBe("all");
  // An inbox that is gone says so and lists everything.
  await page.goto("/comments?inbox=99");
  await expect(page.getByText("The inbox in this filter was deleted, so every comment is listed.")).toBeVisible();
  await expect(list(page)).toHaveCount(5);
});

test("on a phone the filter bar wraps inside the screen and a filter opens as a sheet", { tag: "@cross-browser" }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.goto("/comments");
  await expect(list(page).first()).toBeVisible();
  for (const name of ["Saved filters", "Networks", "Accounts", "Replies", "More filters", "Use these comments"]) await expect(panel(page).locator("summary").filter({ hasText: name })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await more(page);
  // The same three, in the one sheet the phone shows.
  for (const name of ["Assigned", "Dates", "Moderation"]) await expect(panel(page).getByRole("heading", { name, exact: true })).toBeInViewport();
  // Closing it by its own pill, so the Escape below belongs to Networks alone.
  await panel(page).locator("summary").filter({ hasText: "More filters" }).click();
  await open(page, "Networks");
  await expect(page.getByRole("checkbox", { name: /^Bluesky/ })).toBeInViewport();
  await page.getByRole("checkbox", { name: /^Bluesky/ }).click();
  await expect(page).toHaveURL(/network=bluesky/);
  await page.getByRole("checkbox", { name: /^Bluesky/ }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("checkbox", { name: /^Bluesky/ })).toBeHidden();
  await expect(page).toHaveURL(/network=bluesky/);
});

test("a reply written on the network itself shows under the comment as answered there", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page);
  const c3 = b.rows.find((i) => i.id === "c3")!;
  (c3 as unknown as { replies: unknown[] }).replies = [{ id: "rp1", kind: "public", text: "Thank you!", remote_id: "101_9_9", remote_url: null, sent_by: null, automation_id: null, created_at: ago(3), elsewhere: true }];
  await page.goto("/comments?item=c3");
  const reader = page.getByRole("region", { name: "Item" });
  await expect(reader).toContainText("Thank you!");
  await expect(reader).toContainText("Answered on Facebook, public reply");
});

// Mark done on the first, a middle and the last row, with the answer filter off and on: the reader and the list agree afterwards.
// The next row in the order drawn (the one before it for the last) is highlighted, scrolled to, focused and open.
for (const grouped of [false, true]) for (const answer of ["off", "on"] as const) {
  for (const place of ["first", "middle", "last"] as const) {
    test(`Mark done on the ${place} row, ${grouped ? "grouped by post" : "flat"}, with the answer filter ${answer} moves to the next one, highlighted and open`, { tag: "@cross-browser" }, async ({ page }) => {
      const b = await brain(page);
      // The mock numbers an item by the digits of its id, so m1 would share c1's address.
      b.rows.find((i) => i.id === "m1")!.number = 5;
      await page.goto(answer === "on" ? "/comments?answer=unanswered" : "/comments");
      if (!grouped) await page.getByRole("checkbox", { name: "Group by post" }).uncheck();
      await expect(list(page).first()).toBeVisible();
      const rows = page.locator("li[data-row-id]");
      const ids = await rows.evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.rowId!));
      expect(ids.length).toBeGreaterThanOrEqual(3);
      const at = place === "first" ? 0 : place === "last" ? ids.length - 1 : 1;
      const link = (id: string) => page.locator(`#row-${id} a`).first();
      await link(ids[at]!).click();
      const detail = page.getByRole("region", { name: "Item" });
      await expect(link(ids[at]!)).toHaveAttribute("aria-current", "true");
      await detail.getByRole("button", { name: "Mark done" }).click();
      const next = ids[at + 1] ?? ids[at - 1]!;
      await expect.poll(() => b.patches.at(-1)).toMatchObject({ state: "done" });
      await expect(page.locator(`#row-${ids[at]}`)).toHaveCount(0);
      // One highlighted row, the next one, and it holds the focus; the reader shows the same comment.
      await expect(page.locator('li[data-row-id] a[aria-current="true"]')).toHaveCount(1);
      await expect(link(next)).toHaveAttribute("aria-current", "true");
      await expect(link(next)).toBeFocused();
      await expect(link(next)).toBeInViewport();
      await expect(page).toHaveURL(new RegExp(`item=${next.replace(/\D/g, "")}$`));
      await expect(detail.getByRole("heading").first()).toContainText(`Fan ${next}`);
      // The key does the same from the new row.
      await page.keyboard.press("e");
      await expect(page.locator(`#row-${next}`)).toHaveCount(0);
      await expect(page.locator('li[data-row-id] a[aria-current="true"]')).toHaveCount(1);
    });
  }
}
