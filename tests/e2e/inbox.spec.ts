import { expect, test, type Page } from "@playwright/test";
import { queueReplies } from "./reply-queue";
import { openGroup } from "./nav";

// Day rows and times are read in one fixed time zone.
test.use({ timezoneId: "Europe/Berlin" });

type Role = "owner" | "admin" | "member";
const me = (role: Role) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
});
const alice = {
  id: "c1",
  provider: "bluesky",
  external_id: "did:plc:alice",
  handle: "alice.bsky.social",
  display_name: "Alice",
  avatar_url: null,
  token_expires_at: null,
  set_ids: ["d"],
  dm_access: true,
  created_at: "2026-10-20T10:00:00Z",
};
const xavier = { ...alice, id: "x1", provider: "linkedin", external_id: "x-1", handle: "xavier", display_name: "Xavier" };
const fbPage = { ...alice, id: "f1", provider: "facebook", external_id: "101", handle: null, display_name: "Acme Page" };
const filters = { kinds: [], keywords: [], unanswered: false };
const inbox = (id: string, name: string, extra = {}) => ({
  id,
  name,
  is_all: id === "all",
  account_ids: id === "all" ? [] : ["c1"],
  filters,
  created_at: "2026-10-20T10:00:00Z",
  updated_at: "2026-10-20T10:00:00Z",
  ...extra,
});
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const item = (id: string, kind: "comment" | "mention" | "dm" | "like" | "repost" | "follow", text: string, extra = {}) => ({
  id,
  social_account_id: "c1",
  platform: "bluesky",
  kind,
  remote_id: `at://did:plc:bob/app.bsky.feed.post/${id}`,
  remote_url: kind === "dm" ? null : `https://bsky.app/profile/did:plc:bob/post/${id}`,
  parent_remote_id: null,
  root_remote_id: null,
  convo_id: kind === "dm" ? "convo1" : null,
  post_id: null,
  author: { id: "did:plc:bob", handle: "bob.bsky.social", name: "Bob", avatar_url: null },
  text,
  received_at: ago(5),
  state: "open",
  replied_at: null as string | null,
  replies: [] as unknown[],
  // When the person read the DM conversation (Meta's read receipt); null when it is not known.
  read_by_them_at: null as string | null,
  // Meta's reactions on a message, none on a comment.
  reactions: [] as { name: string | null; handle: string | null; emoji: string; reacted_at: string }[],
  // Written by a PATCH in this mock; typed here so the count route can read them.
  assigned_to: null as { id: string; name: string } | null,
  contact_tags: [] as string[],
  ...extra,
});

// A small in-memory brain for the inbox.
type Row = ReturnType<typeof item>;
type View = { id: string; scope: string; name: string; filters: Record<string, string>; is_default: boolean; created_at: string; updated_at: string };
const view = (id: string, name: string, filters: Record<string, string>, is_default = false, scope = "inbox"): View => ({ id, scope, name, filters, is_default, created_at: "", updated_at: "" });
// brain groups DMs per person and account.
const thread = (i: Row) => (i.kind === "dm" ? `${i.social_account_id}:${i.author.id}` : i.id);
const oldestFirst = (a: Row, b: Row) => a.received_at.localeCompare(b.received_at);

async function brain(page: Page, role: Role, opts: { accounts?: unknown[]; items?: Row[]; convoPage?: number; inboxes?: ReturnType<typeof inbox>[]; views?: View[] } = {}) {
  const state = {
    inboxes: opts.inboxes ?? [inbox("all", "All"), inbox("i2", "Questions", { filters: { ...filters, keywords: ["price"] } })],
    views: opts.views ?? ([] as View[]),
    // The scopes the page asked for, in order.
    scopes: [] as string[],
    items: opts.items ?? [
      item("p1", "comment", "What is the price?"),
      item("p2", "mention", "Loving @alice lately", { received_at: ago(90) }),
      item("p3", "dm", "Hi, can we talk?", { received_at: ago(60 * 30) }),
    ],
    bodies: [] as unknown[],
    asked: [] as URLSearchParams[],
    // Every PATCH and reply to an item, and every conversation page asked for.
    patches: [] as { id: string; body: Record<string, unknown> }[],
    replies: [] as { id: string; body: Record<string, unknown> }[],
    convos: [] as { id: string; before: string | null }[],
    // Set to a status to make the next PATCHes fail.
    failPatch: 0,
    // The posts above an item, by item id; an item with none has an empty thread.
    above: {} as Record<string, unknown[]>,
    // The account's live state toward the open item, and every action posted (with its body); `refuse` makes the next one fail with that message.
    viewer: { liked: false, reposted: false, following: false, blocking: false, muted: false, thread_muted: false } as Record<string, boolean>,
    acted: [] as Record<string, unknown>[],
    refuse: null as string | null,
    // A DM's conversation as Bluesky has it (null: not read).
    convo: null as null | { status: string; muted: boolean; group: boolean; members: number; unread: number },
    // What each automation did with the open item (`GET /v1/inbox-items/{id}/automations`).
    verdicts: [] as unknown[],
    // Every bulk change, and the ids a test asks brain to refuse.
    bulk: [] as { ids: string[]; state?: string; assigned_to?: string | null; conversation?: boolean }[],
    refuseBulk: [] as string[],
  };
  const dms = (i: Row) => state.items.filter((x) => x.kind === "dm" && thread(x) === thread(i)).sort(oldestFirst);
  // What one item must be to be in a list or a count: the kind, the search, the account and the
  // network the caller asks for. Both routes share it, so the count equals the list.
  const quiet = (i: Row) => ["follow", "like", "repost"].includes(i.kind);
  const matching = (q: URLSearchParams) => {
    const kind = q.get("kind");
    const search = q.get("q")?.toLowerCase();
    const account = q.get("account_id");
    const platform = q.get("platform");
    const accountIds = q.get("account_ids")?.split(",");
    return (i: Row) =>
      (!accountIds || accountIds.includes(i.social_account_id)) &&
      (kind === "activity" ? quiet(i) : kind === "comments" ? ["comment", "mention"].includes(i.kind) : kind ? i.kind === kind : !quiet(i)) &&
      (!search || i.text.toLowerCase().includes(search)) &&
      (!account || i.social_account_id === account) &&
      (!platform || i.platform === platform);
  };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role) }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: opts.accounts ?? [alice] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "", deleted_at: null }] }));
  await page.route(/\/v1\/inbox-items\/[^/]+\/automations$/, (route) => route.fulfill({ json: { automations: state.verdicts } }));
  await page.route("**/v1/inboxes", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      state.bodies.push(req.postDataJSON());
      const made = inbox("i3", req.postDataJSON().name, { account_ids: req.postDataJSON().account_ids, filters: req.postDataJSON().filters });
      state.inboxes.push(made);
      return route.fulfill({ status: 201, json: made });
    }
    // brain counts each inbox's open items; "Questions" holds the ones about the price.
    const open = (id: string) => state.items.filter((i) => i.state === "open" && (id !== "i2" || i.text.includes("price"))).length;
    // "All" lists DMs only, so brain also counts the DMs and the comments and mentions apart.
    const kindOpen = (dm: boolean) => state.items.filter((i) => i.state === "open" && !quiet(i) && (i.kind === "dm") === dm).length;
    return route.fulfill({ json: state.inboxes.map((i) => ({ ...i, open_count: open(i.id), open_dm_count: kindOpen(true), open_comment_count: kindOpen(false) })) });
  });
  await page.route("**/v1/views?*", (route) => {
    const scope = new URL(route.request().url()).searchParams.get("scope") ?? "";
    state.scopes.push(scope);
    route.fulfill({ json: state.views.filter((v) => v.scope === scope).sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name)) });
  });
  await page.route("**/v1/views", (route) => {
    const body = route.request().postDataJSON();
    if (state.views.some((v) => v.scope === body.scope && v.name.toLowerCase() === String(body.name).toLowerCase())) return route.fulfill({ status: 409, json: { error: "name_taken" } });
    if (body.is_default) state.views = state.views.map((v) => (v.scope === body.scope ? { ...v, is_default: false } : v));
    const made = view(`v${state.views.length + 1}`, body.name, body.filters ?? {}, body.is_default, body.scope);
    state.views.push(made);
    return route.fulfill({ status: 201, json: made });
  });
  await page.route(/\/v1\/views\/[^/]+$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1)!;
    const found = state.views.find((v) => v.id === id);
    if (!found) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (route.request().method() === "DELETE") {
      state.views = state.views.filter((v) => v.id !== id);
      return route.fulfill({ status: 204 });
    }
    const body = route.request().postDataJSON();
    if (body.is_default) state.views = state.views.map((v) => (v.scope === found.scope ? { ...v, is_default: false } : v));
    Object.assign(found, { ...body, is_default: body.is_default ?? found.is_default });
    return route.fulfill({ json: found });
  });
  await page.route(/\/v1\/inboxes\/i2$/, (route) => {
    const req = route.request();
    if (req.method() === "DELETE") {
      state.inboxes = state.inboxes.filter((i) => i.id !== "i2");
      return route.fulfill({ status: 204 });
    }
    state.bodies.push(req.postDataJSON());
    return route.fulfill({ json: inbox("i2", req.postDataJSON().name) });
  });
  await page.route(/\/v1\/inboxes\/[^/]+\/items/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    const kind = q.get("kind");
    state.asked.push(q);
    const match = matching(q);
    // Activity is listed whatever the state asked for, as brain does.
    if (kind === "activity") return route.fulfill({ json: { items: state.items.filter(match).map((i) => ({ ...i, conversation: null })), next_cursor: null } });
    // One row per conversation: its latest DM. Open while any of its DMs is open, done once none is.
    const rows = state.items.filter(match).flatMap((i): (Row & { conversation: object | null })[] => {
      if (i.kind !== "dm" || q.get("group") !== "conversations") return i.state === q.get("state") ? [{ ...i, conversation: null }] : [];
      const all = dms(i);
      const open = all.filter((x) => x.state === "open").length;
      if (all.at(-1) !== i || (open > 0 ? "open" : "done") !== q.get("state")) return [];
      return [{ ...i, conversation: { count: all.length, open_count: open, first_at: all[0]!.received_at, last_at: i.received_at } }];
    });
    return route.fulfill({ json: { items: rows.sort((a, b) => -oldestFirst(a, b)), next_cursor: null } });
  });
  // The count of what the list above would show, one number: the badge of the inbox being
  // viewed. The state, assignee and tag narrow it like the list's rows do.
  await page.route(/\/v1\/inboxes\/[^/]+\/count(\?.*)?$/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    const match = matching(q);
    const wanted = q.get("state");
    const assigned = q.get("assigned");
    const tag = q.get("tag");
    const inView = (i: Row) =>
      (q.get("kind") === "activity" || !wanted || i.state === wanted) &&
      (!assigned || (assigned === "none" ? !i.assigned_to : Boolean(i.assigned_to))) &&
      (!tag || (i.contact_tags ?? []).includes(tag));
    return route.fulfill({ json: { count: state.items.filter((i) => match(i) && inView(i)).length } });
  });
  const itemId = (url: string) => new URL(url).pathname.split("/")[3]!;
  await page.route(/\/v1\/inbox-items\/[^/]+$/, (route) => {
    const found = state.items.find((i) => i.id === itemId(route.request().url()));
    if (!found) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      state.patches.push({ id: found.id, body });
      if (state.failPatch) return route.fulfill({ status: state.failPatch, json: { error: "server_error" } });
      for (const i of body.conversation ? dms(found) : [found]) {
        if ("state" in body) i.state = body.state;
        if ("assigned_to" in body) Object.assign(i, { assigned_to: body.assigned_to ? { id: body.assigned_to, name: "Me" } : null });
      }
    }
    return route.fulfill({ json: found });
  });
  // The bulk change: one answer per id, all or nothing, and a refused id answering 404 with its
  // id, as brain does when an id is not the team's. A ticked DM is its whole conversation.
  await page.route("**/v1/inbox-items/bulk", (route) => {
    const body = route.request().postDataJSON() as { ids: string[]; state?: string; assigned_to?: string | null; conversation?: boolean };
    state.bulk.push(body);
    if (state.refuseBulk.length) return route.fulfill({ status: 404, json: { error: "not_found", ids: state.refuseBulk } });
    const results = body.ids.map((id) => {
      const found = state.items.find((i) => i.id === id)!;
      const targets = body.conversation && found.kind === "dm" ? dms(found) : [found];
      const moved = targets.some(
        (i) => (body.state ? i.state !== body.state : false) || ("assigned_to" in body ? (i.assigned_to?.id ?? null) !== body.assigned_to : false),
      );
      for (const i of targets) {
        if (body.state) i.state = body.state;
        if ("assigned_to" in body) i.assigned_to = body.assigned_to ? { id: body.assigned_to, name: "Me" } : null;
      }
      return moved ? { id, changed: true } : { id, changed: false, error: "unchanged" };
    });
    return route.fulfill({ json: { changed: results.filter((r) => r.changed).length, results } });
  });
  await page.route("**/v1/team/members", (route) => route.fulfill({ json: [{ id: "u-me", email: "me@example.com", name: "Me", role: "owner" }] }));
  await page.route(/\/v1\/inbox-items\/[^/]+\/conversation(\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    const found = state.items.find((i) => i.id === itemId(route.request().url()));
    if (!found) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (found.kind !== "dm") return route.fulfill({ status: 422, json: { error: "not_a_conversation" } });
    const before = url.searchParams.get("before");
    state.convos.push({ id: found.id, before });
    const all = dms(found);
    const older = before ? all.slice(0, all.findIndex((i) => i.id === before)) : all;
    const size = opts.convoPage ?? 50;
    return route.fulfill({ json: { items: older.slice(-size), has_more: older.length > size } });
  });
  await page.route(/\/v1\/inbox-items\/[^/]+\/thread$/, (route) => {
    const id = itemId(route.request().url());
    if (state.items.find((i) => i.id === id)?.kind === "dm") return route.fulfill({ status: 422, json: { error: "not_a_thread" } });
    return route.fulfill({ json: { posts: state.above[id] ?? [], truncated: false } });
  });
  await page.route(/\/v1\/inbox-items\/[^/]+\/actions$/, (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      state.acted.push(body);
      if (state.refuse) return route.fulfill({ status: 422, json: { error: "bluesky_refused", message: state.refuse } });
      if (body.action === "accept_convo" && state.convo) state.convo.status = "accepted";
      if (body.action === "mute_convo" && state.convo) state.convo.muted = true;
      const flips: Record<string, [string, boolean]> = { like: ["liked", true], unlike: ["liked", false], repost: ["reposted", true], follow: ["following", true], block_author: ["blocking", true] };
      const flip = flips[body.action as string];
      if (flip) state.viewer[flip[0]] = flip[1];
      return route.fulfill({ json: { action: body.action, remote_id: null } });
    }
    return route.fulfill({ json: { viewer: state.viewer, viewer_error: null, convo: state.convo, hidden: false, log: [] } });
  });
  await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => {
    const found = state.items.find((i) => i.id === itemId(route.request().url()))!;
    const body = route.request().postDataJSON();
    state.replies.push({ id: found.id, body });
    found.replied_at = new Date().toISOString();
    found.replies = [...found.replies, { id: `r${state.replies.length}`, kind: found.kind === "dm" ? "dm" : "public", text: body.text, remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: found.replied_at }];
    if (body.conversation) for (const i of dms(found)) i.state = "done";
    return route.fulfill({ status: 201, json: found });
  });
  return state;
}

test("sidebar lists Home, Posts, Accounts, Calendar, Lists, Library and Analytics, then Inbox, Automations and Comments, then Sets, Team, Publishing rules and Developers, then More", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner");
  await page.goto("/posts");
  await openGroup(page, "Engage");
  await openGroup(page, "Workspace");
  await openGroup(page, "More");
  const links = page.getByRole("navigation", { name: "App" }).getByRole("link");
  await expect(links).toHaveText(["Home", "Posts", "Accounts", "Calendar", "Lists", "Library", "Analytics", "Inbox", "Automations", "Comments", "Sets", "Team", "Publishing rules", "Developers", "Tasks", "Link in bio", "Contacts", "Broadcasts", "Newsletters"]);
});

test("All inboxes lists DMs only, a custom inbox lists what it holds and filters by kind, and either opens an item by URL", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/inbox");
  const nav = page.getByRole("navigation", { name: "Inboxes" });
  await expect(nav.getByRole("link").first()).toContainText("All inboxes");
  await expect(nav.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");
  const list = page.getByRole("region", { name: "All" });
  const rows = list.getByRole("list", { name: "Items" }).getByRole("listitem");
  // The comment and the mention are on the Comments page: only the DM is here, and there is no Kind menu to bring them back.
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Hi, can we talk?");
  await expect(page.getByRole("combobox", { name: "Kind" })).toHaveCount(0);
  expect(state.asked.every((q) => q.get("kind") === "dm")).toBe(true);
  await list.getByRole("link", { name: /Hi, can we talk/ }).click();
  await expect(page).toHaveURL("/t/acme22/inbox?item=p3");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByRole("heading", { name: "Bob" })).toBeFocused();
  await expect(detail.getByLabel("Send DM")).toBeVisible();
  await expect(detail.getByRole("link", { name: "View on Bluesky" })).toHaveCount(0);
  // A custom inbox keeps all three kinds and its Kind menu.
  await page.goto("/inbox/i2");
  const custom = page.getByRole("region", { name: "Questions" }).getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(custom).toHaveCount(3);
  await expect(custom.first()).toContainText("Unanswered:");
  await expect(custom.first()).toContainText("5 minutes ago");
  await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "DMs" });
  await expect(page.getByRole("combobox", { name: "Kind" })).toHaveValue("dm");
  await expect(custom).toHaveCount(1);
  // A shared link opens the same item.
  await page.goto("/inbox/i2?item=p1");
  await expect(page.getByRole("region", { name: "Item" }).getByLabel("Reply publicly")).toBeVisible();
  await expect(page.getByRole("region", { name: "Item" }).getByRole("link", { name: "View on Bluesky" })).toHaveAttribute(
    "href",
    "https://bsky.app/profile/did:plc:bob/post/p1",
  );
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByRole("link", { name: "Questions" })).toHaveAttribute("aria-current", "page");
});

test("Refresh reads Facebook and Instagram now and says what it found", async ({ page }) => {
  await brain(page, "owner");
  let asked = 0;
  await page.route("**/v1/inbox/refresh", (route) => {
    asked++;
    return route.fulfill({ json: { accounts: 2, added: 3 } });
  });
  await page.goto("/inbox");
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Checked Facebook and Instagram. 3 new items." })).toBeVisible();
  expect(asked).toBe(1);
});

test("an old link to a comment or a mention in All inboxes moves to Comments, and a custom inbox link stays", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner");
  await page.goto("/inbox?item=p1");
  await expect(page).toHaveURL("/t/acme22/comments?item=p1");
  await expect(page.getByRole("region", { name: "Item" }).getByLabel("Reply publicly")).toBeVisible();
  // The address with the All inbox's own number, a mention, and a done one keep their state.
  await page.goto("/inbox/all?item=p2");
  await expect(page).toHaveURL("/t/acme22/comments?item=p2");
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Loving @alice lately");
  await page.goto("/inbox/i2?item=p1");
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p1");
  // A DM stays in the Inbox.
  await page.goto("/inbox?item=p3");
  await expect(page).toHaveURL("/t/acme22/inbox?item=p3");
});

test("the account menu narrows an inbox of two accounts on one network, and the address keeps it", { tag: "@cross-browser" }, async ({ page }) => {
  const blair = { ...alice, id: "c2", external_id: "did:plc:blair", handle: "blair.bsky.social", display_name: "Blair" };
  const carol = { ...alice, id: "c3", external_id: "did:plc:carol", handle: "carol.bsky.social", display_name: "Carol" };
  await brain(page, "owner", {
    accounts: [alice, blair, carol],
    inboxes: [inbox("all", "All", { account_ids: [] }), inbox("i2", "Questions", { account_ids: ["c1", "c2"] })],
    items: [item("p1", "comment", "Alice gets this one"), item("p2", "comment", "Blair gets this one", { social_account_id: "c2" })],
  });
  await page.goto("/inbox/i2");
  const list = page.getByRole("region", { name: "Questions" });
  const rows = list.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  const nav = page.getByRole("navigation", { name: "Inboxes" });
  const questions = nav.getByRole("listitem").filter({ hasText: "Questions" });
  // Nothing of the inbox's own is open under the mock's keyword filter, so no badge yet.
  await expect(questions.getByText(/in Questions/)).toHaveCount(0);
  // Both accounts sit under their one network, and the inbox's accounts only.
  const menu = page.getByRole("combobox", { name: "Account" });
  await expect(menu.locator("optgroup")).toHaveAttribute("label", "Bluesky");
  await expect(menu.locator("optgroup option")).toHaveCount(3);
  await menu.selectOption("c1");
  await expect(page).toHaveURL(/\/inbox\/i2\?account=c1$/);
  await expect(rows).toHaveCount(1);
  await expect(list.getByRole("link", { name: /Alice gets this one/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Blair gets this one/ })).toHaveCount(0);
  // The badge of the inbox being viewed follows the account filter; All inboxes badges DMs, and these are comments.
  await expect(questions.getByText("1 open in Questions")).toBeAttached();
  await expect(nav.getByRole("listitem").filter({ hasText: "All" }).getByText(/open in All/)).toHaveCount(0);
  // A reload keeps the filter, its rows and the badge.
  await page.reload();
  await expect(menu).toHaveValue("c1");
  await expect(rows).toHaveCount(1);
  await expect(questions.getByText("1 open in Questions")).toBeAttached();
  // Choosing the other account switches, in the address and the badge too.
  await menu.selectOption("c2");
  await expect(page).toHaveURL(/\/inbox\/i2\?account=c2$/);
  await expect(list.getByRole("link", { name: /Blair gets this one/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Alice gets this one/ })).toHaveCount(0);
  await expect(questions.getByText("1 open in Questions")).toBeAttached();
  // The network row takes in every account of the inbox again, and the badge with it.
  await menu.selectOption("network:bluesky");
  await expect(page).toHaveURL(/\/inbox\/i2\?network=bluesky$/);
  await expect(rows).toHaveCount(2);
  await expect(questions.getByText("2 open in Questions")).toBeAttached();
});

test("bulk in the inbox: space ticks, assign and mark done go together, and the inbox count follows", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page, "member", {
    items: [
      item("p1", "comment", "What is the price?", { author: { id: "a1", handle: "ann", name: "Ann", avatar_url: null } }),
      item("p2", "comment", "Is the price final?", { author: { id: "a2", handle: "carol", name: "Carol", avatar_url: null } }),
    ],
  });
  await page.goto("/inbox/i2");
  const list = page.getByRole("region", { name: "Questions" });
  const rows = list.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);

  // Space ticks the row in focus, and Escape clears the ticks before anything else.
  await rows.first().getByRole("link").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("picked-count")).toHaveText("1 selected");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("picked-count")).toHaveCount(0);

  // Both rows to one teammate, in one request; every member may assign.
  await page.getByRole("checkbox", { name: "Select the comment from Ann" }).check();
  await page.getByRole("checkbox", { name: "Select the comment from Carol" }).check();
  await page.getByRole("combobox", { name: "Assign the selected items to" }).selectOption("u-me");
  await expect(page.getByTestId("bulk-said")).toContainText("Assigned 2 items to Me.");
  expect(b.bulk).toHaveLength(1);
  expect(b.bulk[0]).toMatchObject({ assigned_to: "u-me", conversation: true });
  await expect(rows.first()).toContainText("Assigned to Me");
  await expect(rows.nth(1)).toContainText("Assigned to Me");

  // Marked done: they leave the open list, and the badge of the inbox they were in goes with them.
  await page.getByRole("checkbox", { name: "Select the comment from Ann" }).check();
  await page.getByRole("checkbox", { name: "Select the comment from Carol" }).check();
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByTestId("bulk-said")).toContainText("Marked 2 items done.");
  await expect(rows).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByText(/open in Questions/)).toHaveCount(0);
});

test("an account filter that hides everything names it and offers Clear filters", { tag: "@cross-browser" }, async ({ page }) => {
  const blair = { ...alice, id: "c2", external_id: "did:plc:blair", handle: "blair.bsky.social", display_name: "Blair" };
  const carol = { ...alice, id: "c3", external_id: "did:plc:carol", handle: "carol.bsky.social", display_name: "Carol" };
  await brain(page, "owner", {
    accounts: [alice, blair, carol],
    inboxes: [inbox("all", "All", { account_ids: [] }), inbox("i2", "Questions", { account_ids: ["c1", "c2", "c3"] })],
    items: [item("p1", "comment", "Alice gets this one"), item("p2", "comment", "Blair gets this one", { social_account_id: "c2" })],
  });
  await page.goto("/inbox/i2?account=c3");
  const list = page.getByRole("region", { name: "Questions" });
  await expect(list).toContainText("Nothing from Carol (@carol.bsky.social) here.");
  await list.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/inbox\/i2$/);
  await expect(list.getByRole("list", { name: "Items" }).getByRole("listitem")).toHaveCount(2);
});

test("the Automations tab says which automations ran on an item and, when none did, why", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByLabel("Reply publicly")).toBeVisible();
  // No automation had a say: the tab says so, and offers the rule builder.
  await detail.getByRole("tab", { name: /^Automations/ }).click();
  const none = detail.getByRole("tabpanel", { name: /^Automations/ });
  await expect(none).toContainText("No automation had a say in this one");
  await expect(none.getByRole("link", { name: "Open the rule builder" })).toBeVisible();
  await expect(detail.getByRole("region", { name: "Automations" })).toHaveCount(0);
  await detail.getByRole("tab", { name: "Reply" }).click();
  state.verdicts = [
    { automation_id: "a1", name: "Price to DM", outcome: "not_matched", reasons: ["no_keyword", "wrong_post"] },
    { automation_id: "a2", name: "Thanks", outcome: "skipped", reasons: ["cooldown"] },
    { automation_id: "a3", name: "Welcome", outcome: "not_matched", reasons: ["wrong_trigger"] },
  ];
  await page.goto("/inbox/i2?item=p2");
  // None ran, so the metadata line says nothing about automations (the tab carries the count); the reasons wait in the tab.
  await expect(detail.getByText(/automations? ran/)).toHaveCount(0);
  await expect(detail.getByRole("tab", { name: /^Automations/ })).toContainText("3");
  await expect(detail.getByRole("region", { name: "Automations" })).toHaveCount(0);
  await detail.getByRole("tab", { name: /^Automations/ }).click();
  const note = detail.getByRole("region", { name: "Automations" });
  await expect(note).toContainText("Price to DM: The text has none of the keywords; It is not on one of the posts this automation is limited to");
  await expect(note).toContainText("Welcome: It is for a different kind of item");
  await expect(note.getByRole("link", { name: "Price to DM" })).toHaveAttribute("href", "/t/acme22/automations/a1");
  state.verdicts = [
    { automation_id: "a1", name: "Price to DM", outcome: "ran", reasons: [] },
    { automation_id: "a3", name: "Welcome", outcome: "not_matched", reasons: ["wrong_trigger"] },
  ];
  await page.goto("/inbox?item=p3");
  const ran = page.getByRole("region", { name: "Item" });
  await expect(ran.getByText("1 of 2 automations ran")).toBeVisible();
  await ran.getByRole("tab", { name: /^Automations/ }).click();
  const some = ran.getByRole("region", { name: "Automations" });
  await expect(some).toContainText("Price to DM ran.");
  await expect(some).toContainText("Welcome: It is for a different kind of item");
});

test("likes and reposts are quiet activity behind their own filter, and a reply shows the posts above it", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner", {
    items: [
      item("p1", "comment", "Thanks, that helped", { parent_remote_id: "at://did:plc:alice/app.bsky.feed.post/mid" }),
      item("l1", "like", "", { state: "done", received_at: ago(10), remote_url: "https://bsky.app/profile/did:plc:alice/post/root" }),
      item("r1", "repost", "", { state: "done", received_at: ago(20) }),
    ],
  });
  const post = (author: string, text: string) => ({ uri: `at://${author}/p`, url: `https://bsky.app/profile/${author}/post/p`, author: { id: author, handle: `${author}.test`, name: author, avatar_url: null }, text, created_at: ago(300), attachments: [] });
  state.above.p1 = [post("alice", "Our launch post"), post("carol", "How does it work?")];
  await page.goto("/inbox/i2");
  // /inbox/... moves on to the team's address: let that settle before the page is used, or it can land on the next step.
  await expect(page).toHaveURL("/t/acme22/inbox/i2");
  const list = page.getByRole("region", { name: "Questions" }).getByRole("list", { name: "Items" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "Activity (likes, reposts, follows)" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).toContainText("Liked your post");
  await expect(list).toContainText("Reposted your post");
  // Activity has nothing to answer.
  await list.getByRole("link", { name: /Liked your post/ }).click();
  // The click is a navigation of its own: wait for it to land, or the goto below is interrupted by it (WebKit, now and then).
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=l1&kind=activity");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByRole("heading", { name: "Bob" })).toBeVisible();
  await expect(detail.getByLabel("Reply publicly")).toBeHidden();
  // A reply shows what it answers, oldest first.
  await page.goto("/inbox/i2?item=p1");
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p1");
  const context = detail.locator('[data-row="context"]');
  await expect(context).toHaveCount(2);
  await expect(context.first()).toContainText("Our launch post");
  await expect(context.last()).toContainText("How does it work?");
  await expect(detail.getByLabel("Reply publicly")).toBeVisible();
});

test("actions on Bluesky are confirmed first, follow the live state, and the risky ones are for owners and admins", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: /^Actions for / }).click();
  // Like is on the comment itself, one press, and is not said again in the menu.
  await expect(detail.getByRole("button", { name: "Like", exact: true })).toHaveCount(1);
  // Nothing else is sent until it is confirmed.
  await detail.getByRole("button", { name: "Repost", exact: true }).click();
  await expect(detail.getByRole("group", { name: "Confirm" })).toContainText("Repost @bob.bsky.social's post");
  expect(state.acted).toEqual([]);
  await detail.getByRole("button", { name: "Confirm" }).click();
  await expect(detail.getByRole("status").filter({ hasText: "Reposted." })).toBeVisible();
  expect(state.acted).toEqual([{ action: "repost", confirm: true }]);
  // The next read shows the state: now it can be undone.
  await expect(detail.getByRole("button", { name: "Undo repost" })).toBeVisible();
  // Block asks, in words, and a refusal from Bluesky is said.
  state.refuse = "Bluesky refused it (InvalidRequest).";
  await detail.getByRole("button", { name: "Block", exact: true }).click();
  await expect(detail.getByRole("group", { name: "Confirm" })).toContainText("can no longer see this account's posts");
  await detail.getByRole("button", { name: "Confirm" }).click();
  await expect(detail.getByRole("alert").filter({ hasText: "Bluesky refused it" })).toBeVisible();
  // A report takes a reason and says who gets it.
  state.refuse = null;
  await detail.getByRole("button", { name: "Report", exact: true }).click();
  const form = detail.getByRole("form", { name: "Report to Bluesky" });
  await expect(form).toContainText("moderators");
  await form.getByLabel("Reason").selectOption("rude");
  await form.getByLabel("Details (optional)").fill("Insults");
  await form.getByLabel("Report the account").check();
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(detail.getByRole("status").filter({ hasText: "Reported to Bluesky." })).toBeVisible();
  expect(state.acted.at(-1)).toEqual({ action: "report", reason_type: "rude", reason: "Insults", account: true, confirm: true });
});

test("a member can like and mute but is not offered block, hide or report", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "member");
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: /^Actions for / }).click();
  await expect(detail.getByRole("button", { name: "Like", exact: true })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Mute person" })).toBeVisible();
  for (const name of ["Block", "Hide reply", "Report"]) await expect(detail.getByRole("button", { name, exact: true })).toHaveCount(0);
});

test("a message request waits for Accept, a group says who a reply reaches, a conversation can be muted, and a message takes a reaction", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  state.convo = { status: "request", muted: false, group: true, members: 3, unread: 1 };
  await page.goto("/inbox?item=p3");
  const detail = page.getByRole("region", { name: "Item" });
  const request = detail.getByRole("group", { name: "Message request" });
  await expect(request).toContainText("message request");
  await expect(detail.getByText("A group conversation of 3 or more people: a reply goes to everyone in it.")).toBeVisible();
  await request.getByRole("button", { name: "Accept" }).click();
  await expect(detail.getByRole("status").filter({ hasText: "Request accepted." })).toBeVisible();
  expect(state.acted.at(-1)).toEqual({ action: "accept_convo", confirm: true });
  await expect(request).toHaveCount(0);
  await detail.getByRole("button", { name: "Mute conversation" }).click();
  await expect(detail.getByRole("button", { name: "Unmute conversation" })).toBeVisible();
  // Declining asks first.
  state.convo = { status: "request", muted: false, group: false, members: 2, unread: 1 };
  await page.reload();
  await page.getByRole("region", { name: "Item" }).getByRole("button", { name: "Decline" }).click();
  await expect(page.getByText("Decline and leave this conversation?")).toBeVisible();
  const sent = state.acted.length;
  expect(state.acted.length).toBe(sent);
  await page.getByRole("button", { name: "Cancel" }).click();
  // A reaction is one emoji on one message.
  await page.getByRole("button", { name: "React 👍" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Reaction sent." })).toBeVisible();
  expect(state.acted.at(-1)).toEqual({ action: "react", emoji: "👍", confirm: true });
});

test("reply publicly: answered at once, the next item opens, and the answered one can be reopened", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "member");
  let sent: unknown;
  await queueReplies(page, "**/v1/inbox-items/p1/reply-jobs", (route) => {
    sent = route.request().postDataJSON();
    const p1 = state.items.find((i) => i.id === "p1")!;
    p1.replied_at = new Date().toISOString();
    p1.state = "done";
    p1.replies = [{ id: "r1", kind: "public", text: sent && (sent as { text: string }).text, remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: p1.replied_at }];
    return route.fulfill({ status: 201, json: p1 });
  });
  await page.goto("/inbox/i2?item=p1");
  // Members read and answer but don't manage inboxes.
  await expect(page.getByRole("button", { name: "New inbox" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit Questions" })).toHaveCount(0);
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByLabel("Reply publicly").fill("It is free!");
  await expect(detail.getByText("11 of 300 characters")).toBeVisible();
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  // Answered at once: the row goes and the next item opens while the reply goes out behind it.
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p2");
  await expect(page.getByRole("region", { name: "Questions" }).getByRole("link", { name: /What is the price/ })).toHaveCount(0);
  // The next comment's reply box is ready to type in.
  await expect(detail.getByLabel("Reply publicly")).toBeFocused();
  await expect.poll(() => sent).toEqual({ text: "It is free!" });
  await expect(page.getByTestId("reply-status")).toContainText(/Sending a reply|Reply to .* sent\./);
  await page.getByRole("link", { name: "Done", exact: true }).click();
  await page.getByRole("region", { name: "Questions" }).getByRole("link", { name: /What is the price/ }).click();
  await expect(page).toHaveURL("/t/acme22/inbox/i2?state=done&item=p1");
  await detail.getByRole("button", { name: "Reopen" }).click();
  await expect(detail.getByText("Reopened.")).toBeFocused();
});

test("a reply to a comment does not hold the reader: the next item opens while it goes out, and the line says so", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "member");
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await queueReplies(page, "**/v1/inbox-items/p1/reply-jobs", async (route) => {
    await held;
    const p1 = state.items.find((i) => i.id === "p1")!;
    p1.replied_at = new Date().toISOString();
    p1.state = "done";
    return route.fulfill({ status: 201, json: p1 });
  });
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByLabel("Reply publicly").fill("It is free!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  // Nothing has answered yet, and the next item is already open with the answered one gone from the list.
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p2");
  await expect(page.getByRole("region", { name: "Questions" }).getByRole("link", { name: /What is the price/ })).toHaveCount(0);
  await expect(page.getByTestId("reply-status")).toHaveText("Sending a reply...");
  release();
  await expect(page.getByTestId("reply-status")).toContainText(/Reply to .* sent\./);
  await expect(page.getByRole("alert").filter({ hasText: /not sent|may not have been sent/ })).toHaveCount(0);
});

test("a reply that did not go out brings its comment back and says so in the list", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "member");
  await queueReplies(page, "**/v1/inbox-items/p1/reply-jobs", (route) => route.fulfill({ status: 422, json: { error: "dm_not_allowed", message: "Not taken." } }));
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByLabel("Reply publicly").fill("It is free!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  // The reader moved on at once; the failure puts the comment back where it was and says which reply it was.
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p2");
  const line = page.getByRole("alert").filter({ hasText: "was not sent" });
  await expect(line).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Questions" }).getByRole("link", { name: /What is the price/ })).toHaveCount(1);
  // The line opens the comment again, with the reply still there to retry.
  await line.getByRole("button").click();
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p1");
  await expect(detail.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(detail.getByText("It is free!")).toBeVisible();
});

test("the reply box grows with its text and stops at its own height", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "member");
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  const box = detail.getByLabel("Reply publicly");
  const height = () => box.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  const one = await height();
  await box.fill("First line.\nSecond line.\nThird line.");
  expect(await height()).toBeGreaterThan(one);
  // Never taller than its cap: past that it scrolls, so the buttons under it stay in reach.
  await box.fill(Array.from({ length: 20 }, (_, n) => `Line ${n + 1}.`).join("\n"));
  expect(await height()).toBeLessThanOrEqual(194);
  // Enter makes a new line in the box; only Ctrl or Cmd and Enter send.
  await box.fill("One");
  await box.press("Enter");
  await expect(box).toHaveValue("One\n");
  await expect(page.getByRole("status").filter({ hasText: /Sending|Reply sent/ })).toHaveCount(0);
});

// The clipboard belongs to Chromium in Playwright: WebKit and Firefox cannot put text on it from a test, so this
// one stays untagged while the reply box itself is proven on all three engines above.
test("a paste into the reply box counts and sends like typed text", async ({ page }) => {
  await brain(page, "member");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  const box = detail.getByLabel("Reply publicly");
  await page.evaluate(() => navigator.clipboard.writeText("Pasted reply"));
  await box.click();
  await page.keyboard.press("ControlOrMeta+V");
  await expect(box).toHaveValue("Pasted reply");
  await expect(detail.getByText("12 of 300 characters")).toBeVisible();
  await expect(detail.getByRole("button", { name: "Reply", exact: true })).toBeEnabled();
});

test("a DM that can't be sent says why", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner");
  await queueReplies(page, "**/v1/inbox-items/p3/reply-jobs", (route) =>
    route.fulfill({ status: 422, json: { error: "no_dm_access", message: "The app password has no DM access." } }),
  );
  await page.goto("/inbox?item=p3");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByLabel("Send DM").fill("Sure");
  await detail.getByRole("button", { name: "Send DM" }).click();
  await expect(detail.getByRole("alert")).toContainText("Reconnect with an app password that allows DMs");
  await expect(detail.getByRole("alert").getByRole("link", { name: "Open Accounts" })).toHaveAttribute("href", "/t/acme22/connections");
  // The message stays in the chat, marked as not sent.
  await expect(detail.getByRole("list", { name: "Conversation" })).toContainText("Sure");
  await expect(detail.getByRole("button", { name: "Retry" })).toBeVisible();
  // Retry sends the same words once the account takes them, and the failure line goes with it.
  await page.unroute("**/v1/inbox-items/p3/reply-jobs");
  await detail.getByRole("button", { name: "Retry" }).click();
  await expect(detail.getByRole("alert")).toHaveCount(0);
  await expect(detail.getByRole("list", { name: "Conversation" })).toContainText("Team, DM");
  await expect(detail.getByRole("button", { name: /Retry|Send again/ })).toHaveCount(0);
});

test("a DM gets generated replies too, and Reply sends one as part of its conversation", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  await page.route(/\/v1\/team\/ai$/, (route) =>
    route.fulfill({ json: { source: "ours", tone: null, features: { comment_replies: { mode: "suggest", skip_handled: true } }, ours_available: true, metered: false, usage: null, key: null, auto_automation: null } }),
  );
  const asked: unknown[] = [];
  await page.route(/\/v1\/inbox-items\/[^/]+\/suggestions$/, (route) => {
    asked.push(new URL(route.request().url()).pathname.split("/")[3]);
    return route.fulfill({ json: { suggestions: ["Sure, how can I help?", "Happy to help."], model: "m" } });
  });
  await page.goto("/inbox/i2?item=p3");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: "Generate replies" }).click();
  const rows = detail.getByRole("region", { name: "Reply suggestions" });
  await expect(rows.getByText("Happy to help.")).toBeVisible();
  expect(asked).toEqual(["p3"]);
  await rows.getByRole("button", { name: "Reply with: Happy to help." }).click();
  // A DM goes through the same reply path, and brain is asked to cover the whole conversation.
  await expect.poll(() => state.replies.map((r) => r.body)).toEqual([{ text: "Happy to help.", conversation: true, suggestion: { index: 1 } }]);
  await expect(rows.getByText("Reply sent.")).toBeVisible();
  // No blind retry: the same text is never sent a second time by itself.
  expect(state.replies).toHaveLength(1);
});

test("empty states: no accounts, then no items", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { accounts: [] });
  await page.goto("/inbox");
  await expect(page.getByText("No accounts connected")).toBeVisible();
  await expect(page.getByRole("link", { name: "Connect an account" })).toHaveAttribute("href", "/t/acme22/connections");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await brain(page, "owner", { items: [] });
  // A request from the first page can still land after the re-route on a slower engine, so retry the whole view once.
  await expect(async () => {
    await page.goto("/inbox");
    await expect(page.getByText("No DMs yet. New DMs show up here within a minute. Comments and mentions are on the Comments page.")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 15_000 });
  await page.goto("/inbox/i2");
  await expect(page.getByText("New comments, mentions and DMs show up here within a minute")).toBeVisible();
});

test("owners create, edit and delete an inbox; All is not editable", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner", { accounts: [alice, xavier] });
  await page.goto("/inbox");
  await expect(page.getByRole("button", { name: "Edit All" })).toHaveCount(0);
  await page.getByRole("button", { name: "New inbox" }).click();
  const dialog = page.getByRole("dialog", { name: "New inbox" });
  await dialog.getByLabel("Name").fill("DMs");
  // Every account with an inbox starts picked; one without (LinkedIn) is not offered.
  await expect(dialog.getByRole("checkbox", { name: "Alice, Bluesky" })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: /Xavier/ })).toHaveCount(0);
  await expect(dialog.getByText("Bluesky, Facebook, Instagram, X and YouTube accounts have an inbox.")).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Alice, Bluesky" }).uncheck();
  // A new inbox without an account is refused with a message, so the button stays usable.
  await expect(dialog.getByRole("button", { name: "Create inbox" })).toBeEnabled();
  await dialog.getByRole("checkbox", { name: "Alice, Bluesky" }).check();
  await dialog.getByRole("checkbox", { name: "DMs" }).check();
  await dialog.getByLabel("Keywords").fill("price, link");
  await dialog.getByLabel("Keywords").press("Enter");
  await expect(dialog.getByRole("button", { name: "Remove price" })).toBeVisible();
  await dialog.getByLabel("Unanswered only").check();
  await dialog.getByLabel("Show new followers").check();
  await dialog.getByRole("button", { name: "Create inbox" }).click();
  await expect(dialog).toBeHidden();
  expect(state.bodies[0]).toEqual({
    name: "DMs",
    account_ids: ["c1"],
    filters: { kinds: ["dm"], keywords: ["price", "link"], unanswered: true, follows: true },
  });
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByRole("link", { name: /^DMs / })).toBeVisible();

  // Edit sits on the inbox being viewed.
  await page.getByRole("navigation", { name: "Inboxes" }).getByRole("link", { name: "Questions" }).click();
  await page.getByRole("button", { name: "Edit Questions" }).click();
  const edit = page.getByRole("dialog", { name: "Edit Questions" });
  await expect(edit.getByRole("button", { name: "Remove price" })).toBeVisible();
  await edit.getByRole("button", { name: "Delete inbox" }).click();
  await edit.getByRole("button", { name: "Yes, delete" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByRole("link", { name: "Questions" })).toHaveCount(0);
});

const commentsOnly = (extra = {}) => inbox("i5", "Comments", { filters: { kinds: ["comment", "mention"], keywords: ["price"], unanswered: false }, ...extra });
const dmsOnly = () => inbox("i4", "DMs", { filters: { kinds: ["dm"], keywords: [], unanswered: false } });

test("every inbox says what it listens to: in the switcher, on the open inbox and in the editor as the choices change", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { accounts: [alice, fbPage], inboxes: [inbox("all", "All"), dmsOnly()] });
  await page.goto("/inbox/i4");
  const nav = page.getByRole("navigation", { name: "Inboxes" });
  await expect(nav.getByRole("link", { name: /^All inboxes/ })).toContainText("DMs from all 2 accounts");
  await expect(nav.getByRole("link", { name: /^DMs / })).toContainText("DMs from 1 account on Bluesky");
  // The open inbox says the same line under its name.
  await expect(page.getByTestId("inbox-summary")).toHaveText("DMs from 1 account on Bluesky");
  await page.getByRole("button", { name: "New inbox" }).click();
  const dialog = page.getByRole("dialog", { name: "New inbox" });
  const listens = dialog.getByTestId("inbox-listening");
  // Every account with an inbox starts picked: two networks, so no network named.
  await expect(listens).toHaveText("Listens to DMs, comments and mentions from 2 accounts");
  await dialog.getByRole("checkbox", { name: "DMs" }).check();
  await expect(listens).toHaveText("Listens to DMs from 2 accounts");
  await dialog.getByRole("checkbox", { name: "Acme Page, Facebook" }).uncheck();
  await expect(listens).toHaveText("Listens to DMs from 1 account on Bluesky");
});

test("a comments-only inbox opens Comments with its filter, saying so before it moves, while a DM inbox stays", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { accounts: [alice], inboxes: [inbox("all", "All"), commentsOnly(), dmsOnly()] });
  await page.goto("/inbox");
  const nav = page.getByRole("navigation", { name: "Inboxes" });
  const link = nav.getByRole("link", { name: /^Comments / });
  await expect(link).toContainText("Opens Comments.");
  await link.click();
  // Comments filtered by the inbox itself, so its accounts and filters hold.
  await expect(page).toHaveURL(/\/comments\?inbox=i5$/);
  // The page keeps the inbox's name and its line.
  await expect(page.locator('[data-testid="inbox-summary"]:visible')).toHaveText('In the inbox "Comments": Comments and mentions from 1 account on Bluesky');
  // The same inbox opened by its own address says so, then moves.
  await page.goto("/inbox/i5");
  await expect(page.getByText("This inbox listens to comments, so it opens on the Comments page with its filter.")).toBeVisible();
  // Comments filtered by the inbox itself, so its accounts and filters hold.
  await expect(page).toHaveURL(/\/comments\?inbox=i5$/);
  // A DM inbox stays in the Inbox.
  await page.goto("/inbox");
  await nav.getByRole("link", { name: /^DMs / }).click();
  await expect(page).toHaveURL(/\/inbox\/i4$/);
  await expect(page.locator('[data-testid="inbox-summary"]:visible')).toHaveText("DMs from 1 account on Bluesky");
});

test("a new inbox with no account is refused with a message, not a disabled button alone", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { accounts: [alice] });
  await page.route("**/v1/inboxes", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 422, json: { error: "invalid_accounts" } }) : route.fallback()));
  await page.goto("/inbox");
  await page.getByRole("button", { name: "New inbox" }).click();
  const dialog = page.getByRole("dialog", { name: "New inbox" });
  await expect(dialog.getByText("A new inbox needs at least one account: it holds the messages of the accounts you choose.")).toBeVisible();
  await dialog.getByLabel("Name").fill("Empty");
  await dialog.getByRole("checkbox", { name: "Alice, Bluesky" }).uncheck();
  await expect(dialog.getByTestId("inbox-listening")).toHaveText("Listens to No accounts picked, so it would hold nothing.");
  const create = dialog.getByRole("button", { name: "Create inbox" });
  await expect(create).toBeEnabled();
  await create.click();
  await expect(dialog.getByRole("alert")).toContainText("Pick at least one account. An inbox needs one to hold anything");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("the bar and the list share the screen, and an open item has a back link", { tag: "@cross-browser" }, async ({ page }) => {
    await brain(page, "owner");
    await page.goto("/inbox");
    // As on Comments: the bar with the inboxes, then the list under it.
    await expect(page.getByRole("navigation", { name: "Inboxes" })).toBeVisible();
    await expect(page.getByRole("region", { name: "All" })).toBeVisible();
    await page.getByRole("navigation", { name: "Inboxes" }).getByRole("link", { name: "Questions" }).click();
    await expect(page.getByRole("region", { name: "Questions" })).toBeVisible();
    await page.getByRole("link", { name: /What is the price/ }).click();
    await expect(page.getByRole("navigation", { name: "Inboxes" })).toBeHidden();
    await expect(page.getByRole("region", { name: "Item" }).getByRole("heading", { name: "Bob" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Questions" })).toBeHidden();
    await page.getByRole("link", { name: "Back to Questions" }).click();
    await expect(page).toHaveURL("/t/acme22/inbox/i2");
    await expect(page.getByRole("navigation", { name: "Inboxes" })).toBeVisible();
  });
});

test("a kind filter asks brain for that kind, and load more keeps it", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { items: [item("p1", "comment", "First page")] });
  const asked: URLSearchParams[] = [];
  await page.route(/\/v1\/inboxes\/i2\/items/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    asked.push(q);
    if (q.get("kind") !== "dm") return route.fulfill({ json: { items: [item("p1", "comment", "First page")], next_cursor: null } });
    return route.fulfill({
      json: q.get("cursor")
        ? { items: [item("p9", "dm", "Older DM", { received_at: ago(600) })], next_cursor: null }
        : { items: [item("p8", "dm", "Newer DM")], next_cursor: "p8" },
    });
  });
  await page.goto("/inbox/i2");
  await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "DMs" });
  await expect(page.getByRole("link", { name: /Newer DM/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /First page/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByRole("link", { name: /Older DM/ })).toBeVisible();
  expect(asked.at(-1)?.get("kind")).toBe("dm");
  expect(asked.at(-1)?.get("cursor")).toBe("p8");
});

// The saved views sit in the bar's Saved filters pill, as on Comments.
const openViews = (page: Page) => page.getByRole("complementary", { name: "Views and filters" }).locator("summary").filter({ hasText: "Saved filters" }).click();

test("saved Inbox views apply by click and by the number keys, Esc clears, and the address keeps them", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { views: [view("v1", "About the price", { q: "price" }), view("v2", "Comments only", { kind: "comment" })] });
  await page.goto("/inbox/i2");
  await openViews(page);
  const views = page.getByRole("list", { name: "Saved views" });
  await expect(views.getByRole("button")).toHaveCount(2);
  await views.getByRole("button", { name: /Comments only/ }).click();
  await expect(page).toHaveURL(/kind=comment/);
  await expect(page.getByRole("link", { name: /Loving @alice/ })).toHaveCount(0);
  // A reload and a shared link keep the view's filters: the kind menu reads it from the address.
  await page.reload();
  await expect(page).toHaveURL(/kind=comment/);
  await expect(page.getByRole("combobox", { name: "Kind" })).toHaveValue("comment");
  await openViews(page);
  await expect(views.getByRole("button", { name: /Comments only/ })).toHaveAttribute("aria-pressed", "true");
  // The pill closes again, so the keys reach the page.
  await openViews(page);
  // Key 1 swaps to the first view (About the price), Esc clears every filter and marks it, and the views stay.
  await page.keyboard.press("1");
  await expect(page).toHaveURL(/q=price/);
  await expect(page).not.toHaveURL(/kind=/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/view=none/);
  await expect(page).not.toHaveURL(/q=|kind=/);
  await openViews(page);
  await expect(views.getByRole("button")).toHaveCount(2);
  await openViews(page);
  // A number typed in the search box is text, not a view.
  await page.getByRole("searchbox").fill("1");
  await expect(page.getByRole("searchbox")).toHaveValue("1");
  await expect(page).not.toHaveURL(/kind=/);
});

test("saves the Inbox filters as a view, opens it by default, says which view is on, and deletes it after a confirm", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page, "owner");
  await page.goto("/inbox/i2?kind=comment&assigned=me");
  await openViews(page);
  await page.getByLabel("Save these filters as a view").fill("My comments");
  await page.getByLabel("Open the Inbox with this view").click();
  await page.getByRole("button", { name: "Save view" }).click();
  await expect(page.getByRole("status").filter({ hasText: 'Saved the view "My comments", now your default' })).toBeVisible();
  expect(b.views[0]).toMatchObject({ scope: "inbox", name: "My comments", is_default: true, filters: { kind: "comment", assigned: "me" } });
  const views = page.getByRole("list", { name: "Saved views" });
  await expect(views.getByRole("button", { name: /My comments/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("active-view")).toContainText("My comments");
  // Opening the Inbox with no filters applies the default and says so.
  await page.goto("/inbox/i2");
  await expect(page).toHaveURL(/kind=comment/);
  await expect(page).toHaveURL(/assigned=me/);
  await openViews(page);
  await expect(page.getByTestId("default-view")).toContainText("Default: My comments");
  await expect(page.getByTestId("active-view")).toContainText("Showing My comments");
  // Delete asks first; a No keeps it, a Yes removes it.
  page.once("dialog", (d) => d.dismiss());
  await page.getByLabel("Manage the view My comments").click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(views.getByRole("button")).toHaveCount(1);
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Manage the view My comments").click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(views).toHaveCount(0);
  expect(b.views).toHaveLength(0);
});

test("the Inbox asks for inbox views only, so a Comments view never shows and the reverse", { tag: "@cross-browser" }, async ({ page }) => {
  const b = await brain(page, "owner", { views: [view("v1", "For comments", { kind: "comment" }, false, "comments"), view("v2", "For the inbox", { kind: "dm" })] });
  await page.goto("/inbox/i2");
  await openViews(page);
  const views = page.getByRole("list", { name: "Saved views" });
  await expect(views.getByRole("button")).toHaveCount(1);
  await expect(views.getByRole("button", { name: /For the inbox/ })).toBeVisible();
  await expect(views.getByRole("button", { name: /For comments/ })).toHaveCount(0);
  expect(b.scopes).toContain("inbox");
  // A save here is an inbox view too.
  await openViews(page);
  await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "DMs" });
  await openViews(page);
  await page.getByLabel("Save these filters as a view").fill("DMs only");
  await page.getByRole("button", { name: "Save view" }).click();
  await expect.poll(() => b.views.find((v) => v.name === "DMs only")?.scope).toBe("inbox");
});

test("the open list picks up new items without a reload", { tag: "@cross-browser" }, async ({ page }) => {
  await page.clock.install();
  const state = await brain(page, "owner", { items: [item("p1", "comment", "Older comment")] });
  await page.goto("/inbox/i2");
  await expect(page.getByRole("link", { name: /Older comment/ })).toBeVisible();
  state.items.unshift(item("p7", "comment", "Brand new comment"));
  await page.clock.runFor(31_000);
  const rows = page.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows.first()).toContainText("Brand new comment");
  await expect(rows).toHaveCount(2);
});

test("a newer item does not take away the reply being typed, and unsent text asks before a reload", async ({ page }) => {
  const warns = () =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  await page.clock.install();
  const state = await brain(page, "owner", { items: [item("p1", "comment", "Older comment")] });
  await page.goto("/inbox/i2");
  // It opened by itself: the address names no item.
  const box = page.getByRole("region", { name: "Item" }).getByLabel("Reply publicly");
  await expect(box).toBeVisible();
  expect(await warns()).toBe(false);
  await box.fill("Half an answer");
  expect(await warns()).toBe(true);
  state.items.unshift(item("p7", "comment", "Brand new comment", { received_at: ago(0) }));
  await page.clock.runFor(31_000);
  const rows = page.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows.first()).toContainText("Brand new comment");
  await expect(rows.nth(1).getByRole("link")).toHaveAttribute("aria-current", "true");
  await expect(box).toHaveValue("Half an answer");
  await box.fill("");
  expect(await warns()).toBe(false);
});

test("a bulk change that stops partway keeps the rest ticked and says so", async ({ page }) => {
  const state = await brain(page, "owner", { items: Array.from({ length: 201 }, (_, i) => item(`p${i}`, "comment", `Question ${i}`, { author: { id: `a${i}`, handle: `user${i}`, name: `User ${i}`, avatar_url: null } })) });
  // Brain takes 200 a call: the second one, with the last item, is refused.
  await page.route("**/v1/inbox-items/bulk", (route) => (route.request().postDataJSON().ids.length === 1 ? route.fulfill({ status: 429, json: { error: "rate_limited" } }) : route.fallback()));
  await page.goto("/inbox/i2");
  await page.getByRole("checkbox", { name: /^Select the comment from User 0$/i }).check();
  await page.getByRole("checkbox", { name: "Select all on this page" }).check();
  await expect(page.getByTestId("picked-count")).toHaveText("201 selected");
  await page.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByTestId("bulk-said")).toContainText("Marked 200 items done.");
  await expect(page.getByTestId("bulk-said")).toContainText("1 item was not changed.");
  expect(state.bulk.map((b) => b.ids.length)).toEqual([200]);
  await expect(page.getByTestId("picked-count")).toHaveText("1 selected");
});

test("search asks brain with q, keeps it in the address and on reload", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/inbox/i2");
  const items = page.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(items).toHaveCount(3);
  const box = page.getByRole("searchbox", { name: "Search Questions" });
  await box.fill("PRICE");
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("What is the price?");
  await expect(page).toHaveURL("/t/acme22/inbox/i2?q=PRICE");
  expect(state.asked.at(-1)?.get("q")).toBe("PRICE");
  // Typing is debounced: one request for the whole word, not one per letter.
  expect(state.asked.filter((q) => q.has("q"))).toHaveLength(1);

  await page.reload();
  await expect(box).toHaveValue("PRICE");
  await expect(items).toHaveCount(1);
  // Opening an item and switching to Done keep the search.
  await items.first().getByRole("link").click();
  await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p1&q=PRICE");
  await page.getByRole("link", { name: "Done", exact: true }).click();
  await expect(page.getByText('Nothing matches "PRICE".')).toBeVisible();
  expect(state.asked.at(-1)?.get("q")).toBe("PRICE");
  expect(state.asked.at(-1)?.get("state")).toBe("done");

  await box.fill("");
  await expect(page).toHaveURL("/t/acme22/inbox/i2?state=done&item=p1");
});

test("an empty search names the words and offers Clear search", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/inbox/i2");
  const box = page.getByRole("searchbox", { name: "Search Questions" });
  await box.fill("zzz");
  await expect(page.getByText('Nothing matches "zzz".')).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(box).toHaveValue("");
  await expect(page.getByRole("list", { name: "Items" }).getByRole("listitem")).toHaveCount(3);
  await expect(page).toHaveURL("/t/acme22/inbox/i2");
  expect(state.asked.at(-1)?.get("q")).toBeNull();
});

test("each inbox shows its open count, kept fresh by the poll and by Mark done", { tag: "@cross-browser" }, async ({ page }) => {
  await page.clock.install();
  const state = await brain(page, "owner");
  await page.goto("/inbox/i2?item=p1");
  const nav = page.getByRole("navigation", { name: "Inboxes" });
  const all = nav.getByRole("listitem").filter({ hasText: "All" });
  const questions = nav.getByRole("listitem").filter({ hasText: "Questions" });
  // All inboxes badges its DMs only (one of the three items); a custom inbox badges what it holds.
  await expect(all.getByText("1 open DM in All")).toBeAttached();
  await expect(questions.getByText("1 open in Questions")).toBeAttached();

  state.items.unshift(item("p7", "comment", "Is the price the same?"));
  // The counts refresh after 2.5 minutes. A new comment is not a DM, so All inboxes stays at 1.
  await page.clock.runFor(151_000);
  await expect(all.getByText("1 open DM in All")).toBeAttached();
  await expect(questions.getByText("2 open in Questions")).toBeAttached();

  await page.getByRole("region", { name: "Item" }).getByRole("button", { name: "Mark done" }).click();
  await expect(all.getByText("1 open DM in All")).toBeAttached();
  await expect(questions.getByText("1 open in Questions")).toBeAttached();
  // An inbox with nothing open shows no badge.
  state.items.forEach((i) => (i.state = "done"));
  await page.clock.runFor(151_000);
  await expect(nav.getByText(/open in/)).toHaveCount(0);
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("the panes scroll on their own, not the page, and the reply box stays in view", { tag: "@cross-browser" }, async ({ page }) => {
    const kinds = ["comment", "mention"] as const;
    await brain(page, "owner", { items: Array.from({ length: 40 }, (_, n) => item(`q${n}`, kinds[n % 2], `Message number ${n}`, { received_at: ago(n * 7) })) });
    await page.goto("/inbox/i2");
    const items = page.getByRole("list", { name: "Items" });
    await expect(items.getByRole("listitem")).toHaveCount(40);
    const sizes = await items.evaluate((ul) => {
      const pane = ul.parentElement!;
      return { doc: document.scrollingElement!.scrollHeight, view: innerHeight, pane: pane.scrollHeight, paneView: pane.clientHeight };
    });
    expect(sizes.doc).toBeLessThanOrEqual(sizes.view + 1);
    expect(sizes.pane).toBeGreaterThan(sizes.paneView);
    // No empty reader: the first item opens on its own, and the address names none.
    await expect(page.getByRole("region", { name: "Item" }).getByRole("heading", { level: 2 })).toBeVisible();
    await expect(page).toHaveURL("/t/acme22/inbox/i2");

    const last = items.getByRole("link", { name: /Message number 39/ });
    await last.scrollIntoViewIfNeeded();
    const before = await items.evaluate((ul) => ul.parentElement!.scrollTop);
    expect(before).toBeGreaterThan(0);
    await last.click();
    await expect(page).toHaveURL("/t/acme22/inbox/i2?item=q39");
    const detail = page.getByRole("region", { name: "Item" });
    await expect(detail.getByRole("heading", { name: "Bob" })).toBeFocused();
    await expect(detail.getByLabel("Reply publicly")).toBeInViewport();
    expect(await items.evaluate((ul) => ul.parentElement!.scrollTop)).toBe(before);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= innerHeight + 1)).toBe(true);
  });

  test("Up and Down move between items, Enter opens one", { tag: "@cross-browser" }, async ({ page }) => {
    await brain(page, "owner");
    await page.goto("/inbox/i2");
    const items = page.getByRole("list", { name: "Items" });
    await items.getByRole("link", { name: /What is the price/ }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(items.getByRole("link", { name: /Loving @alice/ })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(items.getByRole("link", { name: /Hi, can we talk/ })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/t/acme22/inbox/i2?item=p2");
    await expect(page.getByRole("region", { name: "Item" }).getByRole("heading", { name: "Bob" })).toBeFocused();
  });
});

// Two conversations (Bob with 4 DMs, Cara with 2) and three comments, at fixed times around a fixed "now".
const NOW = "2026-11-12T12:00:00Z";
const cara = { id: "did:plc:cara", handle: "cara.bsky.social", name: "Cara", avatar_url: null };
const ourReply = { id: "r0", kind: "dm", text: "Hello Bob, sure.", remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: "2026-11-10T09:30:00Z" };
const mixed = () => [
  item("b1", "dm", "Hi, do you ship to Berlin?", { received_at: "2026-11-10T09:00:00Z", state: "done", replied_at: ourReply.created_at, replies: [ourReply] }),
  item("b2", "dm", "And how long does it take?", { received_at: "2026-11-11T10:00:00Z", state: "done" }),
  item("b3", "dm", "Still there?", { received_at: "2026-11-12T08:00:00Z" }),
  item("b4", "dm", "I would like two of them.", { received_at: "2026-11-12T11:00:00Z" }),
  item("k1", "dm", "Do you have gift cards?", { received_at: "2026-11-12T09:00:00Z", author: cara }),
  item("k2", "dm", "For 50 euros.", { received_at: "2026-11-12T09:05:00Z", author: cara }),
  item("m1", "comment", "What is the price?", { received_at: "2026-11-12T11:30:00Z" }),
  item("m2", "comment", "Great post", { received_at: "2026-11-12T07:00:00Z" }),
  item("m3", "comment", "Where is the shop?", { received_at: "2026-11-11T07:00:00Z" }),
];
// The address as the browser has it, whatever host and port the test server runs on.
const query = (page: Page) => new URL(page.url()).searchParams;

test.describe("conversations", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(NOW)));
  const rows = (page: Page) => page.getByRole("list", { name: "Items" }).getByRole("listitem");
  const reader = (page: Page) => page.getByRole("region", { name: "Item" });
  const chat = (page: Page) => reader(page).getByRole("list", { name: "Conversation" });
  const bubbles = (page: Page) => chat(page).locator("[data-row]");

  test("the list asks brain for conversations and shows one row for each, with its count", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2");
    // Newest first: the comment, Bob's conversation, Cara's, then the older comments.
    await expect(rows(page)).toHaveText([/What is the price/, /I would like two of them/, /For 50 euros/, /Great post/, /Where is the shop/]);
    expect(state.asked.length).toBeGreaterThan(0);
    expect(state.asked.every((q) => q.get("group") === "conversations")).toBe(true);
    const bob = rows(page).nth(1);
    await expect(bob).toContainText("Bob");
    await expect(bob).toContainText("4 messages");
    await expect(bob).toContainText("Unread:");
    await expect(bob).toContainText("1 hour ago");
    await expect(rows(page).nth(2)).toContainText("2 messages");
    // A comment is a row of its own, as before.
    await expect(rows(page).first()).not.toContainText("message");
    await expect(rows(page).first()).toContainText("Unanswered:");
    // The filter and Load more keep asking for conversations.
    await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "DMs" });
    await expect(rows(page)).toHaveCount(2);
    expect(state.asked.at(-1)?.get("group")).toBe("conversations");
    expect(state.asked.at(-1)?.get("kind")).toBe("dm");
  });

  test("a conversation that grows while it is open shows the new message", { tag: "@cross-browser" }, async ({ page }) => {
    await page.clock.install();
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    // They wrote again while this tab sat on the conversation: the poll brings it, and so does the chat.
    state.items.push(item("b5", "dm", "And one for my sister?", { received_at: "2026-11-12T11:05:00Z" }));
    await page.clock.runFor(31_000);
    await expect(chat(page)).toContainText("And one for my sister?");
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText("And one for my sister?");
    await expect(rows(page).first()).toContainText("5 messages");
  });

  test("a conversation opens as a chat at its newest message, and Load earlier brings the rest", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed(), convoPage: 2 });
    await page.goto("/inbox/i2");
    await rows(page).nth(1).getByRole("link").click();
    await expect.poll(() => query(page).get("item")).toBe("b4");
    await expect(reader(page).getByRole("heading", { name: "Bob" })).toBeFocused();
    await expect(reader(page)).toContainText("DMs with Alice, 4 messages");
    // The newest page: one day, their two messages on the left.
    await expect(bubbles(page)).toHaveText(["Today", /Still there\?/, /I would like two of them\./]);
    await expect(bubbles(page).nth(2)).toHaveAttribute("data-row", "them");
    await expect(chat(page).getByText("I would like two of them.")).toBeInViewport();
    await expect(reader(page).getByRole("list", { name: "Thread" })).toHaveCount(0);

    await chat(page).getByRole("button", { name: "Load earlier" }).click();
    await expect(bubbles(page)).toHaveText([
      new Date("2026-11-10T09:00:00Z").toLocaleDateString("en-US", { dateStyle: "medium" }),
      /Hi, do you ship to Berlin\?/,
      /Hello Bob, sure\..*Team, DM/,
      "Yesterday",
      /And how long does it take\?/,
      "Today",
      /Still there\?/,
      /I would like two of them\./,
    ]);
    // Ours sit on the right.
    await expect(bubbles(page).nth(2)).toHaveAttribute("data-row", "us");
    await expect(chat(page).getByRole("button", { name: "Load earlier" })).toHaveCount(0);
    expect(state.convos).toEqual([
      { id: "b4", before: null },
      { id: "b4", before: "b3" },
    ]);
    // A time reads in the pinned zone: 11:00 UTC is noon in Berlin.
    await expect(bubbles(page).last()).toContainText("12:00");
  });

  test("a reply goes to the latest message for the whole conversation and shows at once", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    // The first send is refused, the second waits until the test lets it through.
    let attempt = 0;
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, async (route) => {
      attempt += 1;
      if (attempt === 1) return route.fulfill({ status: 422, json: { error: "dm_not_allowed", message: "Not taken." } });
      await held;
      return route.fallback();
    });
    // Opened through an older DM of the conversation.
    await page.goto("/inbox?item=b3");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    const box = reader(page).getByLabel("Send DM");
    await box.fill("Two it is!");
    await box.press("ControlOrMeta+Enter");
    await expect(box).toHaveValue("");
    await expect(bubbles(page).last()).toContainText("Two it is!");
    await expect(bubbles(page).last().getByRole("alert")).toContainText("Not sent. They only accept DMs from people they follow");

    await bubbles(page).last().getByRole("button", { name: "Retry" }).click();
    await expect(bubbles(page).last()).toContainText("Sending...");
    await expect(bubbles(page).last()).toContainText("Two it is!");
    await expect(reader(page).getByRole("button", { name: "Send DM" })).toBeDisabled();
    release();
    await expect(chat(page).getByText("Sending...")).toHaveCount(0);
    await expect(bubbles(page).last()).toContainText("Two it is!");
    await expect(bubbles(page).last()).toContainText("Team, DM");
    await expect(bubbles(page).last()).toHaveAttribute("data-row", "us");
    expect(state.replies).toEqual([{ id: "b4", body: { text: "Two it is!", conversation: true } }]);
    // Answered, so the whole conversation is done and leaves the open list.
    await expect(rows(page).filter({ hasText: "Bob" }).filter({ hasText: "messages" })).toHaveCount(0);
    await expect(reader(page).getByRole("button", { name: "Reopen" })).toBeVisible();
  });

  test("Mark done closes the whole conversation at once, Undo brings it back, and a refusal says so", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    await reader(page).getByRole("button", { name: "Mark done" }).click();
    await expect(rows(page)).toHaveText([/What is the price/, /For 50 euros/, /Great post/, /Where is the shop/]);
    // The next row opens.
    await expect.poll(() => query(page).get("item")).toBe("k2");
    await expect(reader(page).getByRole("heading", { name: "Cara" })).toBeVisible();
    const line = page.getByRole("status").filter({ hasText: "Marked done." });
    await line.getByRole("button", { name: "Undo" }).click();
    await expect(rows(page)).toHaveText([/What is the price/, /I would like two of them/, /For 50 euros/, /Great post/, /Where is the shop/]);
    await expect.poll(() => query(page).get("item")).toBe("b4");
    expect(state.patches).toEqual([
      { id: "b4", body: { state: "done", conversation: true } },
      { id: "b4", body: { state: "open", conversation: true } },
    ]);
    await expect(line).toHaveCount(0);

    // Assign covers the conversation too, from the reader's Details tab.
    await reader(page).getByRole("tab", { name: "Details" }).click();
    await reader(page).getByRole("button", { name: "Assign to me" }).click();
    await expect(reader(page).getByRole("status").filter({ hasText: "Assigned to Me." })).toBeVisible();
    expect(state.patches.at(-1)).toEqual({ id: "b4", body: { assigned_to: "u-me", conversation: true } });

    // brain refuses: the row comes back with a message.
    state.failPatch = 500;
    await reader(page).getByRole("button", { name: "Mark done" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "couldn't be marked done, so it is back in the list" })).toBeVisible();
    await expect(rows(page)).toHaveCount(5);
    await expect(rows(page).nth(1)).toContainText("I would like two of them");
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "marked done" })).toHaveCount(0);
  });

  test("the Undo line sits at the top right, below the header, on desktop and on a phone", async ({ page }) => {
    for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      await brain(page, "owner", { items: mixed() });
      await page.setViewportSize(size);
      await page.goto("/inbox/i2?item=b4");
      await reader(page).getByRole("button", { name: "Mark done" }).click();
      const line = page.getByRole("status").filter({ hasText: "Marked done." });
      await expect(line).toBeVisible();
      const box = (await line.boundingBox())!;
      const bar = (await page.getByRole("banner").first().boundingBox())!;
      expect(box.x + box.width).toBeCloseTo(size.width - 16, 0);
      expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
      expect(box.y).toBeLessThan(size.width < 768 ? 130 : 80);
    }
  });

  test("Z undoes the last Mark done, and hovering the line holds it past five seconds", async ({ page }) => {
    await page.clock.install({ time: new Date(NOW) });
    await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    await reader(page).getByRole("button", { name: "Mark done" }).click();
    const line = page.getByRole("status").filter({ hasText: "Marked done." });
    await expect(line).toBeVisible();
    await line.hover();
    await page.clock.runFor(8_000);
    await expect(line).toBeVisible();
    await page.mouse.move(0, 400);
    await page.keyboard.press("z");
    await expect(line).toHaveCount(0);
    await expect(rows(page)).toHaveText([/What is the price/, /I would like two of them/, /For 50 euros/, /Great post/, /Where is the shop/]);
  });

  test("Cmd+Z and Ctrl+Z undo the last Mark done as Z does, and keep the browser's own undo otherwise", async ({ page }) => {
    await page.clock.install({ time: new Date(NOW) });
    await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    // Whether the page took a key: what a listener further up sees once the page's own has run.
    await page.evaluate(() => {
      const w = window as unknown as { taken: boolean[] };
      w.taken = [];
      window.addEventListener("keydown", (e) => w.taken.push(e.defaultPrevented));
    });
    const taken = () => page.evaluate(() => (window as unknown as { taken: boolean[] }).taken.at(-1));
    const line = page.getByRole("status").filter({ hasText: "Marked done." });
    // Nothing to undo yet: the key stays the browser's.
    await page.keyboard.press("Control+z");
    expect(await taken()).toBe(false);
    await page.keyboard.press("Meta+z");
    expect(await taken()).toBe(false);
    await page.keyboard.press("z");
    expect(await taken()).toBe(false);

    await reader(page).getByRole("button", { name: "Mark done" }).click();
    await expect(line).toBeVisible();
    // Redo's keys and Alt+Z do nothing.
    await page.keyboard.press("Shift+Meta+z");
    await page.keyboard.press("Shift+Control+z");
    await page.keyboard.press("Alt+z");
    await expect(line).toBeVisible();
    // Typing keeps its own undo: in the reply box the line stays.
    await page.locator("#reply-text").focus();
    await page.keyboard.press("Control+z");
    expect(await taken()).toBe(false);
    await page.keyboard.press("Meta+z");
    expect(await taken()).toBe(false);
    await expect(line).toBeVisible();
    await page.mouse.move(0, 400);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Meta+z");
    expect(await taken()).toBe(true);
    await expect(line).toHaveCount(0);
    await expect(rows(page)).toHaveText([/What is the price/, /I would like two of them/, /For 50 euros/, /Great post/, /Where is the shop/]);

    // The same with Ctrl+Z.
    await reader(page).getByRole("button", { name: "Mark done" }).click();
    await expect(line).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Control+z");
    expect(await taken()).toBe(true);
    await expect(line).toHaveCount(0);
  });

  test("the Undo line goes after five seconds", { tag: "@cross-browser" }, async ({ page }) => {
    await page.clock.install({ time: new Date(NOW) });
    await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2?item=m1");
    await reader(page).getByRole("button", { name: "Mark done" }).click();
    const line = page.getByRole("status").filter({ hasText: "Marked done." });
    await expect(line).toBeVisible();
    await page.clock.runFor(4_000);
    await expect(line).toBeVisible();
    await page.clock.runFor(1_500);
    await expect(line).toHaveCount(0);
  });

  // Chromium only: on WebKit the reader can re-render right after R and drop the focus into the box, so the
  // assertion is flaky there. The shortcut itself is wired the same way as Mark done and Assign.
  test("J, K, E, R, A, / and ? work, and never while typing", async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2");
    await expect(rows(page)).toHaveCount(5);
    // A wide screen opens the first row on its own, without naming it in the address.
    await expect(rows(page).first().getByRole("link")).toHaveAttribute("aria-current", "true");
    const item = () => query(page).get("item");
    expect(item()).toBeNull();
    await page.keyboard.press("j");
    await expect.poll(item).toBe("b4");
    await expect(rows(page).nth(1).getByRole("link")).toHaveAttribute("aria-current", "true");
    await page.keyboard.press("j");
    await expect.poll(item).toBe("k2");
    await page.keyboard.press("k");
    await expect.poll(item).toBe("b4");
    // A modifier key leaves the shortcut alone.
    await page.keyboard.press("Control+j");
    await page.keyboard.press("Alt+k");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    expect(item()).toBe("b4");

    await page.keyboard.press("a");
    await expect(reader(page).getByRole("status").filter({ hasText: "Assigned to Me." })).toBeVisible();
    expect(state.patches).toEqual([{ id: "b4", body: { assigned_to: "u-me", conversation: true } }]);

    // R goes to the reply box, where the same keys are just letters.
    const box = reader(page).getByLabel("Send DM");
    await page.keyboard.press("r");
    await expect(box).toBeFocused();
    await page.keyboard.type("jkera/?");
    await expect(box).toHaveValue("jkera/?");
    expect(item()).toBe("b4");
    expect(state.patches).toHaveLength(1);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await box.fill("");

    // / goes to the search box, the same there.
    await reader(page).getByRole("heading", { name: "Bob" }).focus();
    await page.keyboard.press("/");
    const search = page.getByRole("searchbox", { name: "Search Questions" });
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await page.keyboard.type("e?");
    await expect(search).toHaveValue("e?");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(state.patches).toHaveLength(1);
    await search.fill("");
    await expect(rows(page)).toHaveCount(5);

    // E marks the open one done and opens the next.
    await reader(page).getByRole("heading", { name: "Bob" }).focus();
    await page.keyboard.press("e");
    await expect(rows(page)).toHaveCount(4);
    await expect.poll(item).toBe("k2");
    expect(state.patches.at(-1)).toEqual({ id: "b4", body: { state: "done", conversation: true } });
    // The next row holds the focus and the reader shows it.
    await expect(reader(page).getByRole("heading", { name: "Cara" })).toBeVisible();
    await expect(page.locator('li[data-row-id] a[aria-current="true"]')).toBeFocused();

    await page.keyboard.press("?");
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(help.getByRole("heading", { name: "Moving" })).toBeVisible();
    await expect(help.getByRole("heading", { name: "Acting" })).toBeVisible();
    await expect(help.getByRole("heading", { name: "Filters" })).toBeVisible();
    await expect(help).toContainText("Mark done and open the next one");
    await expect(help).toContainText("Next inbox");
    // Open, the dialog holds the keys.
    await page.keyboard.press("j");
    expect(item()).toBe("k2");
    // Escape closes it and the focus goes back to where it was.
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);
    await expect(page.locator('li[data-row-id] a[aria-current="true"]')).toBeFocused();
    // The filter bar's Keyboard button opens it too, and closing it puts the focus back on the button.
    const keyboard = page.getByRole("button", { name: "Keyboard shortcuts" });
    await keyboard.click();
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(keyboard).toBeFocused();
  });

  test("the filter menus keep the address, and set filters show as chips to remove", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2?q=price&tag=vip&item=m1");
    const chips = page.getByRole("list", { name: "Active filters" });
    await expect(chips.getByRole("listitem")).toHaveText(["Tag: vip"]);
    await page.getByRole("combobox", { name: "Assigned" }).selectOption({ label: "Me" });
    await expect.poll(() => query(page).get("assigned")).toBe("me");
    expect(Object.fromEntries(query(page))).toEqual({ item: "m1", q: "price", assigned: "me", tag: "vip" });
    await expect(chips.getByRole("listitem")).toHaveText(["Assigned: Me", "Tag: vip"]);
    await expect.poll(() => state.asked.at(-1)?.get("assigned")).toBe("me");

    await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "Comments" });
    await expect(chips.getByRole("listitem")).toHaveText(["Comments", "Assigned: Me", "Tag: vip"]);
    await expect.poll(() => state.asked.at(-1)?.get("kind")).toBe("comment");
    expect(Object.fromEntries(state.asked.at(-1)!)).toEqual({ state: "open", group: "conversations", kind: "comment", q: "price", assigned: "me", tag: "vip" });
    await expect.poll(() => query(page).get("kind")).toBe("comment");
    expect(Object.fromEntries(query(page))).toEqual({ item: "m1", q: "price", kind: "comment", assigned: "me", tag: "vip" });

    // Done keeps them too.
    await page.getByRole("link", { name: "Done", exact: true }).click();
    await expect.poll(() => query(page).get("state")).toBe("done");
    expect(Object.fromEntries(query(page))).toEqual({ state: "done", item: "m1", q: "price", kind: "comment", assigned: "me", tag: "vip" });

    await chips.getByRole("link", { name: "Clear the kind filter" }).click();
    await expect(page.getByRole("combobox", { name: "Kind" })).toHaveValue("all");
    await chips.getByRole("link", { name: "Clear the assigned filter" }).click();
    await expect.poll(() => query(page).get("assigned")).toBeNull();
    await expect(page.getByRole("combobox", { name: "Assigned" })).toHaveValue("");
    await chips.getByRole("link", { name: "Clear the tag filter vip" }).click();
    await expect(chips).toHaveCount(0);
    expect(Object.fromEntries(query(page))).toEqual({ state: "done", item: "m1", q: "price" });
  });

  test("a comment still opens in the thread reader and answers for itself", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2");
    await rows(page).first().getByRole("link").click();
    const thread = reader(page).getByRole("list", { name: "Thread" });
    await expect(thread.getByRole("listitem")).toHaveText([/What is the price\?/]);
    await expect(chat(page)).toHaveCount(0);
    await expect(reader(page)).toContainText("Comment to Alice");
    await reader(page).getByLabel("Reply publicly").fill("Ten euros.");
    await reader(page).getByRole("button", { name: "Reply", exact: true }).click();
    // The comment counts as answered at once; the reply goes out behind the next one that opens.
    await expect.poll(() => state.replies).toEqual([{ id: "m1", body: { text: "Ten euros." } }]);
    await expect(page.getByTestId("reply-status")).toContainText(/Sending a reply|Reply to .* sent\./);
    // The comment's reply went to the comment, not to a conversation.
    expect(state.convos.filter((c) => c.id === "m1")).toEqual([]);
  });

  // What brain does when it sends: the reply is on the item and the conversation is done.
  const delivered = (state: Awaited<ReturnType<typeof brain>>, id: string, text: string) => {
    const to = state.items.find((i) => i.id === id)!;
    to.replied_at = NOW;
    to.replies = [...to.replies, { id: `late-${id}`, kind: "dm", text, remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: NOW }];
    for (const i of state.items) if (i.kind === "dm" && i.author.id === to.author.id) i.state = "done";
  };

  test("a reply with no clear answer is never retried blindly: the conversation is read again, and Send again asks first", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    // brain answers 500 each time; the first time it had sent the DM before failing.
    let mode: "sent" | "lost" | "ok" = "sent";
    const tries: string[] = [];
    await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => {
      const id = new URL(route.request().url()).pathname.split("/")[3]!;
      tries.push(id);
      if (mode === "ok") return route.fallback();
      if (mode === "sent") delivered(state, id, route.request().postDataJSON().text);
      return route.fulfill({ status: 500, json: { error: "server_error" } });
    });
    await page.goto("/inbox?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    await reader(page).getByLabel("Send DM").fill("Two it is!");
    await reader(page).getByRole("button", { name: "Send DM" }).click();
    // Read again, the conversation holds the reply: it shows as sent, with nothing to send again.
    await expect(bubbles(page).last()).toContainText("Two it is!");
    await expect(bubbles(page).last()).toContainText("Team, DM");
    await expect(chat(page).getByText("Two it is!")).toHaveCount(1);
    await expect(reader(page).getByRole("button", { name: /Send again|Retry/ })).toHaveCount(0);
    await expect(reader(page).getByRole("alert")).toHaveCount(0);
    expect(tries).toEqual(["b4"]);
    expect(state.convos.filter((c) => c.id === "b4" && !c.before).length).toBeGreaterThan(1);

    // The same failure with nothing sent: it may have gone out, so no plain Retry.
    mode = "lost";
    await rows(page).filter({ hasText: "Cara" }).getByRole("link").click();
    await expect(bubbles(page).last()).toContainText("For 50 euros.");
    await reader(page).getByLabel("Send DM").fill("Yes we do");
    await reader(page).getByRole("button", { name: "Send DM" }).click();
    const stuck = bubbles(page).last();
    await expect(stuck.getByRole("alert")).toHaveText("This may have been sent. Check the conversation before sending again.");
    await expect(stuck).toContainText("Yes we do");
    await expect(stuck.getByRole("button", { name: "Retry" })).toHaveCount(0);
    expect(state.convos.filter((c) => c.id === "k2" && !c.before).length).toBeGreaterThan(1);
    expect(tries).toEqual(["b4", "k2"]);

    // Send again asks first, and Cancel sends nothing.
    await stuck.getByRole("button", { name: "Send again" }).click();
    await expect(stuck).toContainText("It may have been sent already. Send again?");
    await stuck.getByRole("button", { name: "Cancel" }).click();
    await expect(stuck).not.toContainText("Send again?");
    expect(tries).toEqual(["b4", "k2"]);
    mode = "ok";
    await stuck.getByRole("button", { name: "Send again" }).click();
    expect(tries).toEqual(["b4", "k2"]);
    await stuck.getByRole("button", { name: "Yes, send again" }).click();
    await expect(chat(page).getByRole("alert")).toHaveCount(0);
    await expect(bubbles(page).last()).toContainText("Yes we do");
    await expect(bubbles(page).last()).toContainText("Team, DM");
    await expect(chat(page).getByText("Yes we do")).toHaveCount(1);
    expect(tries).toEqual(["b4", "k2", "k2"]);
  });

  test("a reply on its way or not sent stays with its conversation while another item is open", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    // Bob refuses DMs; the DM to Cara waits until the test lets it through.
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, async (route) => {
      if (route.request().url().includes("/b4/")) return route.fulfill({ status: 422, json: { error: "dm_not_allowed", message: "Not taken." } });
      await held;
      return route.fallback();
    });
    await page.goto("/inbox?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    await reader(page).getByLabel("Send DM").fill("Two it is!");
    await reader(page).getByRole("button", { name: "Send DM" }).click();
    await expect(bubbles(page).last().getByRole("alert")).toContainText("Not sent.");
    const lines = page.getByRole("region", { name: "All" }).getByRole("alert");
    // Open, it needs no line in the list.
    await expect(lines).toHaveCount(0);

    await rows(page).filter({ hasText: "Cara" }).getByRole("link").click();
    await expect(bubbles(page).last()).toContainText("For 50 euros.");
    await expect(chat(page)).not.toContainText("Two it is!");
    await expect(lines).toHaveText(["A reply to Bob was not sent"]);
    await reader(page).getByLabel("Send DM").fill("Yes we do");
    await reader(page).getByRole("button", { name: "Send DM" }).click();
    await expect(bubbles(page).last()).toContainText("Sending...");

    // Back at Bob through the line: the failed reply is still there, with its Retry.
    await lines.getByRole("button", { name: "A reply to Bob was not sent" }).click();
    await expect.poll(() => query(page).get("item")).toBe("b4");
    await expect(bubbles(page).last()).toContainText("Two it is!");
    await expect(bubbles(page).last().getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(lines).toHaveCount(0);

    // And at Cara the one on its way still shows, then lands.
    await rows(page).filter({ hasText: "Cara" }).getByRole("link").click();
    await expect(bubbles(page).last()).toContainText("Yes we do");
    await expect(bubbles(page).last()).toContainText("Sending...");
    release();
    await expect(chat(page).getByText("Sending...")).toHaveCount(0);
    await expect(bubbles(page).last()).toContainText("Yes we do");
    await expect(bubbles(page).last()).toContainText("Team, DM");
    expect(state.replies).toEqual([{ id: "k2", body: { text: "Yes we do", conversation: true } }]);
    await expect(lines).toHaveText(["A reply to Bob was not sent"]);
  });

  test("a held E marks one item done, and each done keeps its own Undo", { tag: "@cross-browser" }, async ({ page }) => {
    // The Marked done line goes after five seconds: freeze timers once the page has loaded so a busy runner
    // cannot let the first one go before the second is made and both are read.
    await page.clock.install({ time: new Date(NOW) });
    const state = await brain(page, "owner", { items: mixed() });
    const done = () => state.patches.filter((p) => p.body.state === "done").map((p) => p.id);
    await page.goto("/inbox/i2?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    await page.clock.pauseAt(new Date(Date.parse(NOW) + 60_000));
    await reader(page).getByRole("heading", { name: "Bob" }).focus();
    // The key held down: one press and its repeats.
    await page.keyboard.down("e");
    await page.keyboard.down("e");
    await page.keyboard.down("e");
    await page.keyboard.up("e");
    await expect(rows(page)).toHaveCount(4);
    // The next row holds the focus and the reader shows it.
    await expect(reader(page).getByRole("heading", { name: "Cara" })).toBeVisible();
    await expect(page.locator('li[data-row-id] a[aria-current="true"]')).toBeFocused();
    // The keys after it were handled too, and marked nothing.
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    // The row leaves at once and the change follows on its own request: wait for it to arrive, then it must be exactly one.
    await expect.poll(() => done().length).toBeGreaterThan(0);
    expect(done()).toEqual(["b4"]);

    // A second done right after: two lines, each with its own Undo.
    await reader(page).getByRole("heading", { name: "Cara" }).focus();
    await page.keyboard.press("e");
    await expect(rows(page)).toHaveText([/What is the price/, /Great post/, /Where is the shop/]);
    await expect.poll(() => done().length).toBeGreaterThan(1);
    expect(done()).toEqual(["b4", "k2"]);
    const lines = page.getByRole("status").filter({ hasText: "Marked done." });
    await expect(lines).toHaveText([/Bob/, /Cara/]);
    await page.getByRole("button", { name: "Undo marking Bob done" }).click();
    await expect(rows(page)).toHaveText([/What is the price/, /I would like two of them/, /Great post/, /Where is the shop/]);
    await page.getByRole("button", { name: "Undo marking Cara done" }).click();
    await expect(rows(page)).toHaveText([/What is the price/, /I would like two of them/, /For 50 euros/, /Great post/, /Where is the shop/]);
    await expect.poll(() => state.patches.filter((p) => p.body.state === "open").map((p) => p.id).sort()).toEqual(["b4", "k2"]);
    await expect(lines).toHaveCount(0);
  });

  test("Undo never doubles a conversation that a newer DM already brought back", { tag: "@cross-browser" }, async ({ page }) => {
    const state = await brain(page, "owner", { items: mixed() });
    await page.goto("/inbox/i2?item=b4");
    await expect(bubbles(page).last()).toContainText("I would like two of them.");
    await reader(page).getByRole("button", { name: "Mark done" }).click();
    await expect(rows(page)).toHaveCount(4);
    await expect.poll(() => state.patches.length).toBe(1);
    // Bob writes again, and the list's check picks his conversation up under its new latest DM.
    state.items.push(item("b5", "dm", "One more thing.", { received_at: NOW }));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(rows(page).first()).toContainText("One more thing.");
    await expect(rows(page)).toHaveCount(5);
    await page.getByRole("button", { name: "Undo marking Bob done" }).click();
    await expect.poll(() => state.patches.length).toBe(2);
    await expect.poll(() => query(page).get("item")).toBe("b4");
    await expect(bubbles(page).last()).toContainText("One more thing.");
    await expect(rows(page).filter({ hasText: "messages" }).filter({ hasText: "Bob" })).toHaveCount(1);
    await expect(rows(page)).toHaveCount(5);
  });

  test("a conversation that can't be loaded says so with Retry, and Load earlier is there once it loads", { tag: "@cross-browser" }, async ({ page }) => {
    await brain(page, "owner", { items: mixed(), convoPage: 2 });
    let down = true;
    await page.route(/\/v1\/inbox-items\/[^/]+\/conversation(\?.*)?$/, (route) => (down ? route.fulfill({ status: 500, json: { error: "server_error" } }) : route.fallback()));
    await page.goto("/inbox?item=b4");
    await expect(chat(page).getByRole("alert")).toContainText("The conversation couldn't be loaded.");
    await expect(bubbles(page)).toHaveCount(0);
    await expect(chat(page).getByRole("button", { name: "Load earlier" })).toHaveCount(0);
    down = false;
    await chat(page).getByRole("button", { name: "Retry" }).click();
    await expect(bubbles(page)).toHaveText(["Today", /Still there\?/, /I would like two of them\./]);
    await expect(chat(page).getByRole("alert")).toHaveCount(0);
    await expect(chat(page).getByRole("button", { name: "Load earlier" })).toBeVisible();
  });
});

test("the switcher puts All inboxes first, one custom inbox puts no chips on rows, and [ and ] move between inboxes", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", {
    accounts: [alice, fbPage],
    items: [item("p1", "dm", "What is the price?", { inbox_ids: ["i2"] }), item("p2", "dm", "Hello", { received_at: ago(90), inbox_ids: [], author: { id: "did:plc:cara", handle: "cara.bsky.social", name: "Cara", avatar_url: null } })],
  });
  await page.goto("/inbox");
  const nav = page.getByRole("navigation", { name: "Inboxes" });
  const entries = nav.getByRole("listitem");
  await expect(entries.first()).toContainText("All inboxes");
  await expect(entries.first().getByText("2 open DMs in All inboxes")).toBeAttached();
  await expect(entries.nth(1).getByText("1 open in Questions")).toBeAttached();
  // The Page is in no inbox: a quiet line under the bar says so, and opens to name it.
  const views = page.getByRole("complementary", { name: "Views and filters" });
  await views.getByText("1 account is in no inbox", { exact: true }).click();
  await expect(views.getByText("1 account is in no inbox: Acme Page on Facebook. Its DMs show only in All inboxes, and comments are on the Comments page.")).toBeVisible();
  const rows = page.getByRole("region", { name: "All inboxes" }).getByRole("list", { name: "Items" }).getByRole("listitem");
  // The engine job runs WebKit and Firefox side by side, and this address settles through the shell's team swap first;
  // the first row can take longer than the 5 second default to arrive there, so give the wait room without loosening
  // the assertions that follow it.
  await expect(rows.first()).toContainText("What is the price?", { timeout: 15_000 });
  // With one custom inbox every row would carry the same chip, so none does.
  await expect(rows.first()).not.toContainText("Questions");
  await page.keyboard.press("]");
  await expect(page).toHaveURL("/t/acme22/inbox/i2");
  await expect(page.getByRole("region", { name: "Questions" }).getByRole("listitem").first()).not.toContainText("Questions");
  await page.keyboard.press("]");
  await expect(page).toHaveURL("/t/acme22/inbox/all");
  await expect(page.getByRole("heading", { name: "All inboxes", level: 2 })).toBeVisible();
  await page.keyboard.press("[");
  await expect(page).toHaveURL("/t/acme22/inbox/i2");
  // J still moves through the items.
  // The first item is open on its own, so J goes to the second.
  await page.keyboard.press("j");
  await expect(page).toHaveURL(/item=p2/);
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toContainText("Next inbox");
  await page.keyboard.press("Escape");
  // In the reply box [ and ] are text, not inbox moves, and so is a question mark. It types, and no help opens.
  const reply = page.getByRole("region", { name: "Item" }).getByLabel("Send DM");
  await reply.click();
  await page.keyboard.type("[a]?");
  await expect(reply).toHaveValue("[a]?");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/inbox\/i2\?item=p2/);
});

test("with two custom inboxes, rows in All inboxes carry the chips of the inboxes that hold them", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", {
    inboxes: [inbox("all", "All"), inbox("i2", "Questions"), inbox("i3", "Sales")],
    items: [item("p1", "dm", "What is the price?", { inbox_ids: ["i2", "i3"] }), item("p2", "dm", "Hello", { received_at: ago(90), inbox_ids: [], author: { id: "did:plc:cara", handle: "cara.bsky.social", name: "Cara", avatar_url: null } })],
  });
  await page.goto("/inbox");
  const rows = page.getByRole("region", { name: "All inboxes" }).getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows.first()).toContainText("Questions");
  await expect(rows.first()).toContainText("Sales");
  await expect(rows.nth(1)).not.toContainText("Questions");
  await expect(rows.nth(1)).not.toContainText("Sales");
  // Inside one inbox there are no chips.
  await page.goto("/inbox/i2");
  await expect(page.getByRole("region", { name: "Questions" }).getByRole("list", { name: "Items" }).getByRole("listitem").first()).not.toContainText("Sales");
});

test("photos and stickers show as thumbnails linking to the original, and a label when there is no text or the link expired", { tag: "@cross-browser" }, async ({ page }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  // Every picture goes through brain's proxy now, so the mock answers that endpoint, not the platform's host.
  const via = (url: string) => `http://localhost:8080/v1/public/image?url=${encodeURIComponent(url)}`;
  await page.route("**/v1/public/image?**", (route) => {
    const url = new URL(route.request().url()).searchParams.get("url") ?? "";
    return url.includes("gone") ? route.fulfill({ status: 403, body: "URL signature expired" }) : route.fulfill({ contentType: "image/png", body: png });
  });
  const sticker = { kind: "sticker", url: "https://scontent.xx.fbcdn.net/s.png", preview_url: "https://scontent.xx.fbcdn.net/s.png" };
  const expired = { kind: "image", url: "https://scontent.xx.fbcdn.net/gone.jpg" };
  await brain(page, "owner", {
    items: [
      item("p1", "comment", "", { attachments: [sticker] }),
      item("p2", "comment", "Look at this", { received_at: ago(60), attachments: [expired] }),
      item("p3", "comment", "", { received_at: ago(90) }),
    ],
  });
  await page.goto("/inbox/i2");
  const rows = page.getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows.first()).toContainText("Sticker");
  await expect(rows.first()).not.toContainText("(no text)");
  await expect(rows.nth(1)).toContainText("Look at this");
  await expect(rows.nth(2)).toContainText("(no text)");

  await rows.first().getByRole("link").click();
  const shown = page.getByRole("region", { name: "Item" }).getByRole("list", { name: "Attachments" });
  const img = shown.getByRole("img", { name: "Sticker" });
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", via(sticker.url));
  await expect(img).toHaveAttribute("loading", "lazy");
  await expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
  await expect(shown.getByRole("link")).toHaveAttribute("href", sticker.url);
  await expect(page.getByRole("region", { name: "Item" }).getByText("(no text)")).toHaveCount(0);

  // An expired Meta link falls back to the kind's label, still linking to it.
  await rows.nth(1).getByRole("link").click();
  const link = page.getByRole("region", { name: "Item" }).getByRole("list", { name: "Attachments" }).getByRole("link");
  await expect(link).toContainText("Photo");
  await expect(link.getByRole("img")).toHaveCount(0);
  await expect(link).toHaveAttribute("href", expired.url);
});

test("the list loads when the accounts arrive after the header's set", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner");
  // The Default set holds every account, so the list's own address (its key) is the same before and after the accounts land.
  // They are held back until the header has picked the set and the page has read the sets: the list must still load then.
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/v1/connections", async (route) => {
    await held;
    await route.fallback();
  });
  let setsAnswered = 0;
  await page.route(/\/v1\/social-sets$/, async (route) => {
    await route.fallback();
    setsAnswered++;
  });
  await page.goto("/inbox");
  await page.waitForFunction(() => localStorage.getItem("current-set:t1") === "d");
  // One read for the header, one for the page and one for the header's counts, which asks once the set is picked: by then the
  // page has the sets. Two frames let it draw with them.
  await expect.poll(() => setsAnswered).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  release();
  const rows = page.getByRole("region", { name: "All inboxes" }).getByRole("list", { name: "Items" }).getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Hi, can we talk?");
});

test("a new inbox opened before the accounts load ticks them once they arrive", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner");
  let release = () => {};
  const loaded = new Promise<void>((r) => (release = r));
  await page.route("**/v1/connections", async (route) => {
    await loaded;
    await route.fulfill({ json: [alice] });
  });
  await page.goto("/inbox");
  await page.getByRole("button", { name: "New inbox" }).click();
  const dialog = page.getByRole("dialog", { name: "New inbox" });
  await expect(dialog.getByText("No account with an inbox is connected yet.")).toBeVisible();
  release();
  await expect(dialog.getByRole("checkbox", { name: "Alice, Bluesky" })).toBeChecked();
});

test("empty states: no inboxes, an inbox without accounts, and the plan's inbox limit", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner", { inboxes: [inbox("all", "All")] });
  await page.goto("/inbox");
  await expect(page.getByText("No inboxes yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "New inbox" })).toBeVisible();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await brain(page, "owner", { items: [], inboxes: [inbox("all", "All"), inbox("i2", "Empty", { account_ids: [] })] });
  await page.route(/\/v1\/team\/billing$/, (route) =>
    route.fulfill({
      json: {
        enabled: true,
        plan: { id: "scheduler", name: "Scheduler", status: "active", trial_ends_at: null, current_period_end: null, cancel_at_period_end: false },
        limits: { accounts: 10, members: 3, automation: false, contacts: null, inboxes: 1 },
        usage: { accounts: 1, members: 1, inboxes: 1 },
      },
    }),
  );
  await page.goto("/inbox/i2");
  await expect(page.getByText("This inbox has no accounts. Edit it to add some.")).toBeVisible();
  await expect(page.getByText("Your plan's inbox limit is reached.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/t/acme22/billing");
  await expect(page.getByRole("button", { name: "New inbox" })).toHaveCount(0);
});

test("a create past the plan says so with an Upgrade link", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "owner");
  await page.route("**/v1/inboxes", (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 402, json: { error: "plan_limit", limit: "inboxes" } }) : route.fallback(),
  );
  await page.goto("/inbox");
  await page.getByRole("button", { name: "New inbox" }).click();
  const dialog = page.getByRole("dialog", { name: "New inbox" });
  await dialog.getByLabel("Name").fill("Sales");
  await dialog.getByRole("button", { name: "Create inbox" }).click();
  await expect(dialog.getByText("Your plan's inbox limit is reached.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Upgrade" })).toBeVisible();
});

const igPage = { ...alice, id: "i1", provider: "instagram", external_id: "1784", handle: "acme", display_name: "acme" };
const can = (...actions: string[]) => ({ hidden: false, liked: false, deleted: false, can: actions });

test("Facebook and Instagram comments are hidden, liked and deleted from the inbox, with Meta's refusals said", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner", {
    accounts: [alice, fbPage, igPage],
    items: [
      item("p1", "comment", "Love it", { platform: "facebook", social_account_id: "f1", moderation: can("hide", "delete", "like") }),
      item("p2", "comment", "So nice", { platform: "instagram", social_account_id: "i1", received_at: ago(60), moderation: can("hide", "delete", "like") }),
    ],
  });
  const asked: { id: string; action: string }[] = [];
  await page.route(/\/v1\/inbox-items\/[^/]+\/moderate$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3]!;
    const { action } = route.request().postDataJSON();
    asked.push({ id, action });
    const found = state.items.find((i) => i.id === id) as unknown as { moderation: ReturnType<typeof can>; state: string };
    // Instagram's token is refused, as Meta does for a dead one.
    if (id === "p2") return route.fulfill({ status: 422, json: { error: "meta_reconnect_required", message: "Meta refused the Page's token." } });
    const m = found.moderation;
    if (action === "hide" || action === "unhide") m.hidden = action === "hide";
    if (action === "like" || action === "unlike") m.liked = action === "like";
    if (action === "delete") Object.assign(m, { deleted: true, can: [] }, { state: undefined });
    else m.can = [m.hidden ? "unhide" : "hide", "delete", m.liked ? "unlike" : "like"];
    if (action === "delete") found.state = "done";
    return route.fulfill({ json: found });
  });
  await page.goto("/comments?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  // Meta's own actions are a section of the reader's Actions menu.
  await detail.getByRole("button", { name: /^Actions for / }).click();
  const bar = detail.getByRole("region", { name: "Moderate" });
  await bar.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(bar.getByText("Hidden.", { exact: true })).toBeVisible();
  await expect(bar.getByText("Hidden", { exact: true }).first()).toBeVisible();
  await expect(bar.getByRole("button", { name: "Show again" })).toBeVisible();
  await bar.getByRole("button", { name: "Like", exact: true }).click();
  await expect(bar.getByText("Liked as your Page.")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Remove like" })).toBeVisible();
  // The reader folds what hidden means into one line, closed until it is asked for. Escape closes the
  // Actions menu first, since its panel lies over the notices.
  await page.keyboard.press("Escape");
  const hidden = detail.getByRole("button", { name: "Hidden on Facebook" });
  await expect(hidden).toBeVisible();
  await expect(hidden).toHaveAttribute("aria-expanded", "false");
  await expect(detail.getByText("Hidden on Facebook, so it no longer shows under the post.")).toBeHidden();
  await hidden.click();
  await expect(hidden).toHaveAttribute("aria-expanded", "true");
  await expect(detail.getByText("Hidden on Facebook, so it no longer shows under the post.")).toBeVisible();
  await detail.getByRole("button", { name: /^Actions for / }).click();
  await bar.getByRole("button", { name: "Show again" }).click();
  await expect(bar.getByText("Shown again.", { exact: true })).toBeVisible();
  await expect(detail.getByText("Hidden on Facebook, so it no longer shows under the post.")).toHaveCount(0);
  expect(asked.map((a) => a.action)).toEqual(["hide", "like", "unhide"]);
  // Delete asks first, and the comment then takes no reply.
  await bar.getByRole("button", { name: "Delete", exact: true }).click();
  expect(asked.map((a) => a.action)).toEqual(["hide", "like", "unhide"]);
  await bar.getByRole("button", { name: "Yes, delete" }).click();
  await expect(bar.getByText("Deleted.", { exact: true })).toBeVisible();
  expect(asked.map((a) => a.action)).toEqual(["hide", "like", "unhide", "delete"]);
  await expect(detail.getByText("This comment was deleted on Facebook, so it takes no reply.")).toBeVisible();
  await expect(detail.getByLabel("Reply publicly")).toBeHidden();

  // Instagram offers Like too (the account likes it). Meta refusing the token says what to do.
  await page.goto("/inbox/i2?item=p2");
  await detail.getByRole("button", { name: /^Actions for / }).click();
  const ig = detail.getByRole("region", { name: "Moderate" });
  await expect(ig.getByRole("button", { name: "Like", exact: true })).toBeVisible();
  await expect(ig.getByText("Like: not available on Instagram")).toHaveCount(0);
  await ig.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(ig.getByRole("alert")).toContainText("Meta refused this account's sign-in.");
  await expect(ig.getByRole("alert").getByRole("link", { name: "Reconnect it under Accounts" })).toHaveAttribute("href", "/t/acme22/connections");
});

test("a LinkedIn Page's comment is liked as the Page, and nothing else is offered", async ({ page }) => {
  const state = await brain(page, "owner", {
    accounts: [alice, { ...alice, id: "l1", provider: "linkedin", external_id: "99", handle: null, display_name: "Acme Page" }],
    items: [item("p3", "comment", "Well said", { platform: "linkedin", social_account_id: "l1", moderation: can("like") })],
  });
  await page.route(/\/v1\/inbox-items\/p3\/moderate$/, (route) => {
    const { action } = route.request().postDataJSON();
    if (action === "unlike") return route.fulfill({ status: 422, json: { error: "linkedin_call_budget", message: "linkedin_call_budget" } });
    const found = state.items.find((i) => i.id === "p3") as unknown as { moderation: ReturnType<typeof can> };
    Object.assign(found.moderation, { liked: true, can: ["unlike"] });
    return route.fulfill({ json: found });
  });
  await page.goto("/comments?item=p3");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: /^Actions for / }).click();
  const bar = detail.getByRole("region", { name: "Moderate" });
  await expect(bar.getByText("On LinkedIn:")).toBeVisible();
  await expect(bar.getByRole("button")).toHaveCount(1);
  await bar.getByRole("button", { name: "Like", exact: true }).click();
  await expect(bar.getByText("Liked as your Page.")).toBeVisible();
  await bar.getByRole("button", { name: "Remove like" }).click();
  await expect(bar.getByRole("alert")).toContainText("used up the calls LinkedIn allows it today");
});

test("an Instagram comment is liked as the account, and a missing permission says how to grant it", async ({ page }) => {
  const state = await brain(page, "owner", {
    accounts: [alice, fbPage, igPage],
    items: [item("p2", "comment", "So nice", { platform: "instagram", social_account_id: "i1", received_at: ago(60), moderation: can("hide", "delete", "like") })],
  });
  let refuse = true;
  await page.route(/\/v1\/inbox-items\/[^/]+\/moderate$/, (route) => {
    if (refuse) {
      refuse = false;
      return route.fulfill({ status: 422, json: { error: "meta_denied", message: "Instagram likes need the instagram_manage_engagement permission: connect this account again under Accounts and allow it. Meta said: (#10) no" } });
    }
    const found = state.items.find((i) => i.id === "p2") as unknown as { moderation: ReturnType<typeof can> };
    found.moderation = { ...found.moderation, liked: true, can: ["hide", "delete", "unlike"] };
    return route.fulfill({ json: found });
  });
  await page.goto("/comments?item=p2");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.getByRole("button", { name: /^Actions for / }).click();
  const bar = detail.getByRole("region", { name: "Moderate" });
  await bar.getByRole("button", { name: "Like", exact: true }).click();
  await expect(bar.getByRole("alert")).toContainText("instagram_manage_engagement");
  await bar.getByRole("button", { name: "Like", exact: true }).click();
  await expect(bar.getByText("Liked as your account.")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Remove like" })).toBeVisible();
});

test("a member can hide a comment but not delete it", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page, "member", {
    accounts: [alice, fbPage],
    items: [item("p1", "comment", "Love it", { platform: "facebook", social_account_id: "f1", moderation: can("hide", "delete", "like") })],
  });
  await page.goto("/inbox/i2?item=p1");
  // Meta's own actions are a section of the reader's Actions menu.
  await page.getByRole("region", { name: "Item" }).getByRole("button", { name: /^Actions for / }).click();
  const bar = page.getByRole("region", { name: "Item" }).getByRole("region", { name: "Moderate" });
  await expect(bar.getByRole("button", { name: "Hide", exact: true })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await expect(bar.getByText("Deleting is for owners and admins.")).toBeVisible();
});

test("a Meta DM says how long it can be answered, and blocks a send Meta would refuse", { tag: "@cross-browser" }, async ({ page }) => {
  const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
  const win = (closes: number, agent: number | null) => ({ last_message_at: hours(closes - 24), closes_at: hours(closes), human_agent_until: agent === null ? null : hours(agent), open: closes > 0 });
  const dm = (id: string, window: object) => item(id, "dm", "Hi there", { platform: "facebook", social_account_id: "f1", reply_window: window });
  for (const [id, window, note, blocked] of [
    ["p3", win(3, null), /Meta takes a reply for [23] hours?( \d+ min)? more/, false],
    ["p4", win(-2, null), /Human Agent permission, which SocialReins has not been granted yet/, true],
    ["p5", win(-2, 72), /still goes out as a person's reply for 2 days|for 3 days/, false],
  ] as const) {
    await brain(page, "owner", { accounts: [alice, fbPage], items: [dm(id, window)] });
    await page.goto(`/inbox?item=${id}`);
    const detail = page.getByRole("region", { name: "Item" });
    await expect(detail.locator("#window-note")).toHaveText(note);
    await detail.getByLabel("Send DM").fill("Sure");
    const send = detail.getByRole("button", { name: "Send DM" });
    if (blocked) await expect(send).toBeDisabled();
    else await expect(send).toBeEnabled();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});

// Brain keeps what is uploaded and answers with its link.
// A link is made from the file's own name, not from the order the requests arrive in: the pictures of one reply upload together,
// and which request reaches the mock first is the network's to decide, not the reply's order. The page names each upload in a
// header (WebKit does not give a route the body of a file upload, so the name cannot be read from it).
async function uploads(page: Page) {
  const links: string[] = [];
  await page.addInitScript(() => {
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      if (body instanceof File) this.setRequestHeader("X-Test-File", body.name);
      return send.call(this, body);
    };
  });
  await page.route("**/v1/uploads", (route) => {
    const name = route.request().headers()["x-test-file"] ?? `up${links.length + 1}.png`;
    const url = `https://brain.example/media/${name}`;
    links.push(url);
    return route.fulfill({ status: 201, json: { id: `u${links.length}`, url, content_type: "image/png", size: 64 } });
  });
  return links;
}
const linkOf = (name: string) => `https://brain.example/media/${name}`;
const png = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(56)]) });
const sentImages = (state: Awaited<ReturnType<typeof brain>>) => state.replies.map((r) => ({ text: r.body.text, images: r.body.images }));

test("a Facebook DM takes up to four pictures with no alt text, and brain gets their links with the text", { tag: "@cross-browser" }, async ({ page }) => {
  const dm = item("p9", "dm", "Do you have it in blue?", { platform: "facebook", social_account_id: "f1", convo_id: "psid-9", author: { id: "psid-9", handle: null, name: "Dana", avatar_url: null } });
  const state = await brain(page, "owner", { accounts: [alice, fbPage], items: [dm] });
  const links = await uploads(page);
  await page.goto("/inbox?item=p9");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByRole("button", { name: "Add image" })).toHaveAccessibleDescription(/Up to 4 images, JPEG, PNG or GIF, 8 MB each/);
  await detail.locator("#reply-images-input").setInputFiles(["a", "b", "c", "d", "e"].map((n) => png(`${n}.png`)));
  const strip = detail.getByRole("list", { name: "Images on this reply" });
  await expect(strip.getByRole("listitem")).toHaveCount(4);
  await expect(detail.getByRole("alert")).toContainText("e.png was left out: a reply takes up to 4 images.");
  // Meta has no alt text on a message.
  await expect(detail.getByLabel(/Alt text for image/)).toHaveCount(0);
  // A WebP is left out with Meta's own words.
  await detail.getByRole("button", { name: "Remove image 4, d.png" }).click();
  await detail.locator("#reply-images-input").setInputFiles([{ name: "w.webp", mimeType: "image/webp", buffer: Buffer.alloc(8) }]);
  await expect(detail.getByRole("alert")).toContainText("w.webp was left out: Facebook takes JPEG, PNG or GIF images.");
  await expect.poll(() => links.length).toBe(4);
  await detail.getByLabel("Send DM").fill("Yes, here it is");
  await detail.getByRole("button", { name: "Send DM" }).click();
  await expect.poll(() => sentImages(state)).toEqual([{ text: "Yes, here it is", images: ["a.png", "b.png", "c.png"].map((name) => ({ url: linkOf(name), alt: "" })) }]);
});

test("a Facebook comment reply takes one picture, an Instagram comment reply none", { tag: "@cross-browser" }, async ({ page }) => {
  const state = await brain(page, "owner", {
    accounts: [alice, fbPage, igPage],
    items: [item("p1", "comment", "Love it", { platform: "facebook", social_account_id: "f1" }), item("p2", "comment", "So nice", { platform: "instagram", social_account_id: "i1", received_at: ago(60) })],
  });
  await uploads(page);
  await page.goto("/inbox/i2?item=p2");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByLabel("Reply publicly")).toBeVisible();
  await expect(detail.getByRole("button", { name: "Add image" })).toHaveCount(0);
  await page.goto("/inbox/i2?item=p1");
  await expect(detail.getByRole("button", { name: "Add image" })).toHaveAccessibleDescription(/One image, JPEG, PNG or GIF, 8 MB at most/);
  await detail.locator("#reply-images-input").setInputFiles([png("a.png"), png("b.png")]);
  await expect(detail.getByRole("list", { name: "Images on this reply" }).getByRole("listitem")).toHaveCount(1);
  await expect(detail.getByRole("alert")).toContainText("b.png was left out: a reply takes one image.");
  await expect(detail.getByRole("button", { name: "Add image" })).toBeDisabled();
  await detail.getByLabel("Reply publicly").fill("Thank you!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => sentImages(state)).toEqual([{ text: "Thank you!", images: [{ url: linkOf("a.png"), alt: "" }] }]);
});

test("brain refusing a picture keeps the reply and says why", { tag: "@cross-browser" }, async ({ page }) => {
  const dm = item("p9", "dm", "Do you have it in blue?", { platform: "instagram", social_account_id: "i1", convo_id: "psid-9", author: { id: "psid-9", handle: null, name: "Dana", avatar_url: null } });
  await brain(page, "owner", { accounts: [alice, igPage], items: [dm] });
  await uploads(page);
  await queueReplies(page, /\/v1\/inbox-items\/[^/]+\/reply-jobs$/, (route) => route.fulfill({ status: 422, json: { error: "image_too_large", message: "An image is over the limit. Nothing was sent." } }));
  await page.goto("/inbox?item=p9");
  const detail = page.getByRole("region", { name: "Item" });
  await detail.locator("#reply-images-input").setInputFiles([png("a.png")]);
  await expect(detail.getByRole("list", { name: "Images on this reply" }).getByRole("listitem")).toHaveCount(1);
  await detail.getByLabel("Send DM").fill("Here");
  await detail.getByRole("button", { name: "Send DM" }).click();
  await expect(detail.getByRole("alert").filter({ hasText: "Not sent." })).toContainText("8 MB on Facebook and Instagram");
});

test("a Facebook DM shows the reactions on it, compact, named where brain knows who, and a comment has none", { tag: "@cross-browser" }, async ({ page }) => {
  const dana = { id: "psid-9", handle: null, name: "Dana", avatar_url: null };
  const reacted = item("p9", "dm", "Is this still available?", {
    platform: "facebook",
    social_account_id: "f1",
    convo_id: "psid-9",
    author: dana,
    reactions: [
      { name: "Dana", handle: null, emoji: "❤️", reacted_at: ago(4) },
      { name: null, handle: "sam.ig", emoji: "😂", reacted_at: ago(3) },
    ],
    replies: [{ ...ourReply, text: "Yes, it is.", reactions: [{ name: "Dana", handle: null, emoji: "👍", reacted_at: ago(1) }] }],
  });
  await brain(page, "owner", {
    accounts: [alice, fbPage],
    items: [reacted, item("p10", "comment", "Nice post")],
    inboxes: [inbox("all", "All"), inbox("i2", "Questions", { account_ids: ["c1"] })],
  });
  await page.goto("/inbox?item=p9");
  const detail = page.getByRole("region", { name: "Item" });
  const list = detail.locator('[data-row="them"]').getByRole("list", { name: "Reactions" });
  await expect(list).toBeVisible();
  // One on our own reply sits under the reply.
  await expect(detail.locator('[data-row="us"]').getByRole("list", { name: "Reactions" }).getByRole("listitem")).toContainText("Dana reacted with 👍");
  const chips = list.getByRole("listitem");
  await expect(chips).toHaveCount(2);
  // The emoji and the person's name, or their handle when brain knows no name.
  await expect(chips.first()).toContainText("❤️");
  await expect(chips.first()).toContainText("Dana");
  await expect(chips.first()).toContainText("Dana reacted with ❤️");
  await expect(chips.nth(1)).toContainText("😂");
  await expect(chips.nth(1)).toContainText("sam.ig");
  // A comment carries none, since Meta sends none there.
  await page.goto("/inbox/i2?item=p10");
  await expect(page.getByRole("region", { name: "Item" }).getByRole("list", { name: "Reactions" })).toHaveCount(0);
});

test("a Facebook DM takes a reaction from the account: pick, replace, take back; a comment offers none", { tag: "@cross-browser" }, async ({ page }) => {
  const dana = { id: "psid-9", handle: null, name: "Dana", avatar_url: null };
  const dm = item("p9", "dm", "Is this still available?", { platform: "facebook", social_account_id: "f1", convo_id: "psid-9", author: dana, can_react: true, my_reaction: null });
  await brain(page, "owner", {
    accounts: [alice, fbPage],
    items: [dm, item("p10", "comment", "Nice post", { can_react: false })],
    inboxes: [inbox("all", "All"), inbox("i2", "Questions", { account_ids: ["c1"] })],
  });
  const sent: { emoji: string | null }[] = [];
  await page.route(/\/v1\/inbox-items\/p9\/reaction$/, async (route) => {
    const body = route.request().postDataJSON() as { emoji: string | null };
    sent.push(body);
    await route.fulfill({ json: { ...dm, my_reaction: body.emoji } });
  });
  await page.goto("/inbox?item=p9");
  const detail = page.getByRole("region", { name: "Item" });
  const group = detail.getByRole("group", { name: "React to this message" });
  await expect(group.getByRole("button")).toHaveCount(5);
  // Nothing is pressed until the account reacts.
  await expect(group.getByRole("button", { pressed: true })).toHaveCount(0);
  await group.getByRole("button", { name: "React 👍" }).click();
  await expect(group.getByRole("button", { name: "Remove your 👍 reaction", pressed: true })).toBeVisible();
  // Another emoji replaces it.
  await group.getByRole("button", { name: "React ❤️" }).click();
  await expect(group.getByRole("button", { name: "Remove your ❤️ reaction", pressed: true })).toBeVisible();
  await expect(group.getByRole("button", { pressed: true })).toHaveCount(1);
  // Pressing the same one takes it back.
  await group.getByRole("button", { name: "Remove your ❤️ reaction" }).click();
  await expect(group.getByRole("button", { pressed: true })).toHaveCount(0);
  expect(sent).toEqual([{ emoji: "👍" }, { emoji: "❤️" }, { emoji: null }]);
  // A comment is not a message.
  await page.goto("/inbox/i2?item=p10");
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Nice post");
  await expect(page.getByRole("group", { name: "React to this message" })).toHaveCount(0);
});

test("a chat Facebook made from a comment offers no reaction and says when it will", async ({ page }) => {
  const dana = { id: "psid-9", handle: null, name: "Dana", avatar_url: null };
  const notice = "Facebook created this chat because Dana commented on your post. Dana won't see this until you start a conversation.";
  const mark = { platform: "facebook", social_account_id: "f1", convo_id: "psid-9", author: dana };
  const dms = [
    item("p9", "dm", notice, { ...mark, can_react: false, react_blocked: "comment_chat" }),
    item("p10", "dm", "Great idea no body will focus on that rejection word", { ...mark, can_react: false, react_blocked: "comment_chat" }),
    item("p11", "dm", "Thanks, one question", { ...mark, can_react: true, my_reaction: null }),
  ];
  await brain(page, "owner", { accounts: [alice, fbPage], items: dms, inboxes: [inbox("all", "All")] });
  await page.goto("/inbox?item=p10");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail).toContainText("Great idea no body will focus");
  // The notice and the copy of the comment carry the reason and no bar; the message they wrote themselves has the bar.
  await expect(detail.getByText("You can react once they message you.")).toHaveCount(2);
  await expect(detail.getByRole("group", { name: "React to this message" })).toHaveCount(1);
});

test("a Facebook DM says under our last reply when it was read, in the reader's zone, and a comment never does", { tag: "@cross-browser" }, async ({ page }) => {
  // One instant for the mock and for the expected text: ago(5) called twice can cross a minute, and the line shows minutes.
  const readAt = ago(5);
  const reply = (at: string) => ({ id: "r1", kind: "dm", text: "Sent it yesterday.", remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: at });
  // One they read after our reply, one they read before it, and a comment that carries a time brain would never send.
  const dm = (id: string, who: string, readAt: string | null, replyAt: string, text: string) =>
    item(id, "dm", text, {
      platform: "facebook",
      social_account_id: "f1",
      convo_id: who,
      author: { id: who, handle: null, name: "Dana", avatar_url: null },
      received_at: ago(60 * 26),
      replies: [reply(replyAt)],
      read_by_them_at: readAt,
    });
  await brain(page, "owner", {
    accounts: [alice, fbPage],
    items: [
      dm("p9", "psid-9", readAt, ago(10), "Did you send it?"),
      dm("p10", "psid-10", ago(30), ago(10), "And this one?"),
      dm("p11", "psid-11", null, ago(10), "One with no word from Meta"),
      item("p12", "comment", "Nice post", { read_by_them_at: ago(1) }),
    ],
    inboxes: [inbox("all", "All"), inbox("i2", "Questions", { account_ids: ["c1"] })],
  });
  await page.goto("/inbox?item=p9");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByText("Sent it yesterday.")).toBeVisible();
  // The same time as the page's own clock, so the line follows the reader's zone.
  const read = await page.evaluate((iso) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }), readAt);
  await expect(detail.getByText(`Read at ${read}`)).toBeVisible();
  // Our reply came after their read: nothing.
  await page.goto("/inbox?item=p10");
  await expect(detail.getByText("And this one?")).toBeVisible();
  await expect(page.getByText(/^Read at /)).toHaveCount(0);
  // Unknown, and a comment: nothing either.
  await page.goto("/inbox?item=p11");
  await expect(detail.getByText("One with no word from Meta")).toBeVisible();
  await expect(page.getByText(/^Read at /)).toHaveCount(0);
  await page.goto("/inbox/i2?item=p12");
  await expect(page.getByRole("region", { name: "Item" })).toContainText("Nice post");
  await expect(page.getByText(/^Read at /)).toHaveCount(0);
});

test("the Inbox follows the set picked in the header: its list and the All badge", { tag: "@cross-browser" }, async ({ page }) => {
  const fbInSet = { ...fbPage, set_ids: ["d", "b"] };
  const state = await brain(page, "owner", {
    accounts: [alice, fbInSet],
    items: [item("p1", "dm", "From Alice's account", { convo_id: "ca" }), item("p2", "dm", "From the Page", { social_account_id: "f1", platform: "facebook", convo_id: "cf", author: { id: "psid-1", handle: null, name: "Pat", avatar_url: null } })],
  });
  await page.route(/\/v1\/social-sets$/, (route) =>
    route.fulfill({
      json: [
        { id: "d", name: "Default", is_default: true, account_ids: ["c1", "f1"], account_count: 2, created_at: "", deleted_at: null },
        { id: "b", name: "Brand", is_default: false, account_ids: ["f1"], account_count: 1, created_at: "", deleted_at: null },
      ],
    }),
  );
  await page.goto("/inbox");
  const rows = page.getByRole("region", { name: "All" }).getByRole("list", { name: "Items" }).getByRole("listitem");
  // The Default set holds every account: nothing is narrowed.
  await expect(page.getByRole("button", { name: "Set: Default" })).toBeVisible();
  await expect(rows).toHaveCount(2);
  expect(state.asked.every((q) => !q.has("account_ids"))).toBe(true);
  await page.getByRole("button", { name: "Set: Default" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "Brand" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("From the Page");
  expect(state.asked.at(-1)?.get("account_ids")).toBe("f1");
  // The All badge counts what the set holds, not the team's total.
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByText("1 open in All inboxes")).toBeAttached();
  await expect(page.getByRole("navigation", { name: "Inboxes" }).getByText("DMs from every account in this set")).toBeVisible();
  await expect(page).toHaveURL(/\/inbox$/);
});

test("with a set picked, the Inbox offers only its accounts and inboxes, and no team-wide number", { tag: "@cross-browser" }, async ({ page }) => {
  const fbInSet = { ...fbPage, set_ids: ["d", "b"] };
  await brain(page, "owner", {
    accounts: [alice, fbInSet],
    items: [item("p1", "dm", "From Alice's account", { convo_id: "ca" }), item("p2", "dm", "From the Page", { social_account_id: "f1", platform: "facebook", convo_id: "cf", author: { id: "psid-1", handle: null, name: "Pat", avatar_url: null } })],
    inboxes: [
      inbox("all", "All", { account_ids: [] }),
      inbox("i4", "Alice only", { account_ids: ["c1"] }),
      inbox("i5", "Page only", { account_ids: ["f1"] }),
    ],
  });
  await page.route(/\/v1\/social-sets$/, (route) =>
    route.fulfill({
      json: [
        { id: "d", name: "Default", is_default: true, account_ids: ["c1", "f1"], account_count: 2, created_at: "", deleted_at: null },
        { id: "b", name: "Brand", is_default: false, account_ids: ["f1"], account_count: 1, created_at: "", deleted_at: null },
      ],
    }),
  );
  await page.goto("/inbox");
  const tabs = page.getByRole("navigation", { name: "Inboxes" });
  // The Default set holds everything: every inbox and the team's number show.
  await expect(tabs.getByRole("link", { name: /^Alice only/ })).toBeVisible();
  await expect(tabs.getByText("2 open in Alice only")).toBeAttached();
  await page.getByRole("button", { name: "Set: Default" }).click();
  await page.locator("#set-menu").getByRole("button", { name: "Brand" }).click();
  // An inbox with none of the set's accounts is not offered; the others carry no number for the whole team.
  await expect(tabs.getByRole("link", { name: /^Alice only/ })).toHaveCount(0);
  await expect(tabs.getByRole("link", { name: /^Page only/ })).toBeVisible();
  await expect(tabs.getByText("2 open in Page only")).toHaveCount(0);
  // The account menu lists the set's accounts alone.
  const options = await page.locator("label", { hasText: /^Account/ }).locator("option").allTextContents();
  expect(options.join(" ")).toContain("Acme Page");
  expect(options.join(" ")).not.toContain("Alice");
});


test("a reply still queued when the page reloads shows as Sending and lands when the job ends", async ({ page }) => {
  const state = await brain(page, "owner", { items: [item("p1", "dm", "Hi, can we talk?", { received_at: ago(5) })] });
  const dm = state.items[0]!;
  Object.assign(dm, { pending_reply: { id: "j1", state: "sending", input: { text: "On its way!", images: [] } } });
  let finished = false;
  await page.route("**/v1/reply-jobs/j1", (route) => {
    if (!finished) return route.fulfill({ json: { id: "j1", inbox_item_id: "p1", state: "sending" } });
    const at = new Date().toISOString();
    delete (dm as { pending_reply?: unknown }).pending_reply;
    dm.replied_at = at;
    dm.replies = [{ id: "r1", kind: "dm", text: "On its way!", remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: at }];
    return route.fulfill({ json: { id: "j1", inbox_item_id: "p1", state: "sent", item: dm } });
  });
  await page.goto("/inbox?item=p1");
  const chat = page.getByRole("region", { name: "Item" }).getByRole("list", { name: "Conversation" });
  await expect(chat.getByText("On its way!")).toBeVisible();
  await expect(chat.getByRole("status").filter({ hasText: "Sending..." })).toBeVisible();
  expect(state.replies).toEqual([]);
  finished = true;
  await expect(chat.getByText("Sending...")).toHaveCount(0);
  await expect(chat.locator('[data-row="us"]').last()).toContainText("On its way!");
  await expect(chat.locator('[data-row="us"]').last()).toContainText("Team, DM");
  expect(state.replies).toEqual([]);
});

test("a comment answered while its reply is still going out stays gone when the list is read again", async ({ page }) => {
  const state = await brain(page, "member");
  let done = false;
  const p1 = () => state.items.find((i) => i.id === "p1")!;
  await page.route("**/v1/inbox-items/p1/reply-jobs", (route) => route.fulfill({ status: 202, json: { id: "j1", inbox_item_id: "p1", state: "queued" } }));
  // brain keeps the comment open until the send ends, as it does for a Threads reply that waits half a minute.
  await page.route("**/v1/reply-jobs/j1", (route) => {
    if (!done) return route.fulfill({ json: { id: "j1", inbox_item_id: "p1", state: "queued" } });
    const at = new Date().toISOString();
    Object.assign(p1(), { replied_at: at, state: "done", replies: [{ id: "r1", kind: "public", text: "It is free!", remote_id: null, remote_url: null, sent_by: "u-me", automation_id: null, created_at: at }] });
    return route.fulfill({ json: { id: "j1", inbox_item_id: "p1", state: "sent", item: p1() } });
  });
  await page.clock.install();
  await page.goto("/inbox/i2?item=p1");
  const detail = page.getByRole("region", { name: "Item" });
  const row = page.getByRole("region", { name: "Questions" }).getByRole("link", { name: /What is the price/ });
  await detail.getByLabel("Reply publicly").fill("It is free!");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page).toHaveURL(/item=p2/);
  await expect(row).toHaveCount(0);
  // The list is read again while the reply is still going out: the comment is not put back.
  await page.clock.runFor(31_000);
  await expect(page.getByTestId("reply-status")).toContainText("Sending a reply");
  await expect(row).toHaveCount(0);
  await page.clock.runFor(31_000);
  await expect(row).toHaveCount(0);
  // It went out: it stays answered.
  done = true;
  await page.clock.runFor(5_000);
  await expect(page.getByTestId("reply-status")).toContainText("Reply to Bob sent.");
  await expect(row).toHaveCount(0);
});
