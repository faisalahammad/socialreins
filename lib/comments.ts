import { INBOX_PLATFORMS, type Inbox, type InboxInput, type Item, type Narrowing } from "@/lib/inbox";
import type { Connection } from "@/lib/connections";
import { api } from "@/lib/auth";
import { browserZone } from "@/lib/queue";
import { address } from "@/lib/ref";

// The Comments page keeps every filter in its address, so a link or a saved view is the same thing: a map of short strings.
// `set`, `network` and `account` hold comma lists; `answer` is "unanswered" or "answered"; `from` and `to` are days (YYYY-MM-DD,
// the browser's time zone); `hidden` is "1"; `show` is "activity" (follows, likes, reposts); `inbox` is a custom inbox's number,
// whose own accounts and filters then narrow the list (brain lists through that inbox). Grouping by post is a per-person
// setting, not a filter. `tag` is a contact tag.
export const FILTER_KEYS = ["set", "inbox", "network", "account", "answer", "assigned", "tag", "q", "post", "from", "to", "hidden", "show"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type Filters = Partial<Record<FilterKey, string>>;

// The networks whose comments can reach Comments. LinkedIn only with its approval (its accounts say so); the rest read on their own.
export const COMMENT_NETWORKS = [...INBOX_PLATFORMS, "linkedin"];
export const commentCapable = <A extends { provider: string }>(accounts: A[]) => accounts.filter((a) => COMMENT_NETWORKS.includes(a.provider));

const list = (v: string | undefined) => (v ? v.split(",").filter(Boolean) : []);
export const listOf = list;

// The filters an address holds: only the known keys, trimmed, empty ones left out.
export function readFilters(p: URLSearchParams): Filters {
  const out: Filters = {};
  for (const k of FILTER_KEYS) {
    const v = (p.get(k) ?? "").trim();
    if (v) out[k] = k === "q" ? v.slice(0, 100) : v;
  }
  return out;
}

// A view's key order is fixed, so two equal filters compare equal as text.
export const sameFilters = (a: Filters, b: Record<string, string>) => FILTER_KEYS.every((k) => (a[k] ?? "") === (b[k] ?? ""));
export const hasFilters = (f: Filters) => Object.keys(f).length > 0;
export const narrows = (f: Filters) => FILTER_KEYS.some((k) => f[k]);

// The address: the filters, then what is not a filter (the open item and the Done tab).
export function commentsHref(f: Filters, extra: { item?: string | null; state?: "open" | "done"; view?: "none" } = {}) {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) q.set(k, f[k]!);
  if (extra.state === "done") q.set("state", "done");
  if (extra.item) q.set("item", extra.item);
  if (extra.view) q.set("view", extra.view);
  return q.size ? `/comments?${q}` : "/comments";
}

// Where a pick of sets, networks and accounts leaves the accounts: all three must hold. `null` means no pick was made.
export function pickedAccounts(f: Filters, accounts: Connection[]): Connection[] | null {
  const sets = list(f.set);
  const networks = list(f.network);
  const named = list(f.account);
  if (!sets.length && !networks.length && !named.length) return null;
  return commentCapable(accounts).filter(
    (a) => (!sets.length || a.set_ids.some((s) => sets.includes(s))) && (!networks.length || networks.includes(a.provider)) && (!named.length || named.includes(a.id)),
  );
}

// An account id no account has: a pick that matches no account lists nothing instead of everything.
export const NOBODY = "00000000-0000-0000-0000-000000000000";
const MAX_ACCOUNTS = 100;

// The set picked in the header narrows Comments and the Inbox like it narrows Posts. Comments sends it as its
// `set` filter; this is the Inbox's narrowing: the set's account ids, or undefined when the set holds every
// account (nothing to narrow, so the badges stay the inbox's own totals).
export const inSet = <A extends { set_ids: string[] }>(accounts: A[], setId: string | undefined) => (setId ? accounts.filter((a) => a.set_ids.includes(setId)) : accounts);
export function setAccountIds(accounts: Connection[], setId: string | undefined): string[] | undefined {
  const held = inSet(accounts, setId);
  if (held.length === accounts.length) return undefined;
  return held.length ? held.slice(0, MAX_ACCOUNTS).map((a) => a.id) : [NOBODY];
}
const startOfDay = (day: string) => new Date(`${day}T00:00:00`);
const validDay = (day?: string) => Boolean(day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(startOfDay(day).getTime()));
// `to` is the end of its day: brain takes the first moment after it.
// By the calendar, not by 24 hours: a day with a clock change is 23 or 25 hours long.
const afterDay = (day: string) => {
  const d = startOfDay(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
};

// What listItems and countItems take for these filters: the kind and the narrowing.
export function listArguments(f: Filters, accounts: Connection[]): { kind: "comments" | "activity"; search: string; more: Narrowing } {
  const pick = pickedAccounts(f, accounts);
  const more: Narrowing = {};
  if (pick) more.accountIds = pick.length ? pick.slice(0, MAX_ACCOUNTS).map((a) => a.id) : [NOBODY];
  if (f.answer === "unanswered") more.unanswered = true;
  if (f.answer === "answered") more.unanswered = false;
  if (f.assigned) more.assigned = f.assigned;
  if (f.tag) more.tag = f.tag;
  if (f.post) more.post = f.post;
  if (validDay(f.from)) more.from = startOfDay(f.from!).toISOString();
  if (validDay(f.to)) more.to = afterDay(f.to!).toISOString();
  if (f.hidden === "1") more.hidden = true;
  return { kind: f.show === "activity" ? "activity" : "comments", search: f.q ?? "", more };
}

// The numbers beside the Comments filter chips, in one call. Each is the length of the list its
// chip opens: the filters a chip counts (the reply state, who it is assigned to, hidden or held,
// the network) are left out, so no number depends on its own chip being on.
export type CommentCounts = {
  all: number;
  unanswered: number;
  assigned_to_me: number;
  hidden: number;
  by_network: Record<string, number>;
};

// What the counts take from the filters: the scope the chips count within, without the chip
// filters themselves. Days go as days, with the reader's zone beside them, so brain resolves the
// same instants the list does.
export function countArguments(f: Filters, accounts: Connection[]) {
  const pick = pickedAccounts(f, accounts);
  const q = new URLSearchParams();
  if (pick) {
    const ids = pick.slice(0, MAX_ACCOUNTS).map((a) => a.id);
    q.set("account_ids", ids.length ? ids.join(",") : NOBODY);
  }
  if (f.tag) q.set("tag", f.tag);
  if (f.post) q.set("post_id", f.post);
  if (validDay(f.from)) q.set("from", f.from!);
  if (validDay(f.to)) q.set("to", f.to!);
  return q;
}

// The chips' numbers for one view of Comments: the open or done list, the keyword, and the
// reader's own days. `null` when the call fails, so the chips stay plain rather than say zero.
export function getCommentCounts(f: Filters, accounts: Connection[], state: "open" | "done", search = "") {
  const q = countArguments(f, accounts);
  q.set("state", state);
  const term = (search.trim() || f.q?.trim() || "").slice(0, 100);
  if (term) q.set("q", term);
  q.set("tz", browserZone());
  return api<CommentCounts>(`/v1/comments/counts?${q}`);
}

// The same counts for the accounts of a set, given by id (the header and sidebar count within the set picked in the top bar).
export function getCommentCountsFor(accountIds: string[], state: "open" | "done") {
  const q = new URLSearchParams({ account_ids: accountIds.slice(0, MAX_ACCOUNTS).join(",") || NOBODY, state, tz: browserZone() });
  return api<CommentCounts>(`/v1/comments/counts?${q}`);
}

// "Save as inbox": a custom inbox of the same accounts, holding comments and mentions, narrowed by the keyword and answer
// state (the filters a custom inbox has). The rest of the filters are not part of an inbox.
export function inboxFromFilters(name: string, f: Filters, accounts: Connection[]): InboxInput {
  const ids = (pickedAccounts(f, accounts) ?? commentCapable(accounts)).map((a) => a.id).slice(0, MAX_ACCOUNTS);
  return { name, account_ids: ids, filters: { kinds: ["comment", "mention"], keywords: f.q ? [f.q] : [], unanswered: f.answer === "unanswered" } };
}

// Where an inbox that only listens to comments opens: Comments, filtered by that inbox. An inbox with no
// kind ticked (every kind), or one that holds DMs, stays in the Inbox, so this is null for it.
export function inboxCommentsHref(i: Inbox): string | null {
  const kinds = i.filters.kinds;
  if (i.is_all || kinds.length === 0 || kinds.includes("dm")) return null;
  return commentsHref({ inbox: address(i) });
}

// What the filters leave of a custom inbox when it cannot hold them all: the parts that were not carried over.
export function notInInbox(f: Filters): string[] {
  const out: string[] = [];
  if (f.post) out.push("one post");
  if (f.from || f.to) out.push("the dates");
  if (f.hidden) out.push("hidden or held");
  if (f.assigned) out.push("who it is assigned to");
  if (f.tag) out.push("the tag");
  if (f.answer === "answered") out.push("answered only");
  if (f.show === "activity") out.push("activity");
  return out;
}

// "Automate comments like this": the rule builder on the AI draft template (nothing is sent without a person), filled with the
// accounts the filters reach and the keyword. A set alone goes as the set; any other pick goes as the accounts it names.
// `null` when the pick reaches no account: a rule with no scope would answer every account, which is wider than the filters.
// `setId` is the set picked in the header, which the filters sit inside.
export function automationHref(f: Filters, accounts: Connection[], setId?: string) {
  const q = new URLSearchParams({ template: "comment-ai-draft" });
  const pick = pickedAccounts(setId ? { ...f, set: setId } : f, accounts);
  const sets = setId ? [setId] : list(f.set);
  if (sets.length === 1 && !list(f.network).length && !list(f.account).length) q.set("set", sets[0]!);
  else if (pick) {
    if (!pick.length) return null;
    q.set("accounts", pick.slice(0, MAX_ACCOUNTS).map((a) => a.id).join(","));
  }
  if (f.q) q.set("keywords", f.q);
  return `/automations/new?${q}`;
}

// What a rule cannot carry over from the filters: a new comment is always unanswered, and a rule does not read these.
export function notInRule(f: Filters): string[] {
  const out: string[] = [];
  if (f.post) out.push("one post");
  if (f.from || f.to) out.push("the dates");
  if (f.hidden) out.push("hidden or held");
  if (f.assigned) out.push("who it is assigned to");
  if (f.tag) out.push("the tag");
  if (f.show === "activity") out.push("activity");
  return out;
}

// Group by post: one group per post a comment or mention sits under, the replies nested under the comment they answer.
export type PostGroup = {
  key: string;
  // What the header shows: the post's text, first picture, link and time, when known.
  post: { text: string; media: string | null; url: string | null; at: string | null; ours: { id: string; number: number | null } | null } | null;
  // Mentions not on a post anyone knows: the "Mentions elsewhere" group.
  elsewhere: boolean;
  platform: string;
  accountId: string;
  // In the order they are drawn; depth 1 is a reply under the comment above it. `parent` is set on the first of the
  // replies whose comment is not in the list (done, or on another page): that comment is drawn above them from what the
  // reply carries, so a reply never stands without the comment it answers.
  rows: { item: Item; depth: 0 | 1; parent?: NonNullable<Item["reply_to"]> }[];
  // How many the post holds under the filters, and how many of those are unanswered. Both come
  // from brain's count over the whole post when it sent one; otherwise they count the loaded rows.
  total: number;
  unanswered: number;
};

// "Nobody answered", as brain's `unanswered=true` filter reads it: `replied_at` alone, so a
// comment marked done without a reply still counts as unanswered here and in the list.
const unanswered = (i: Item) => !i.replied_at;
function groupKey(i: Item) {
  if (i.post_id) return `post:${i.post_id}`;
  if (i.video) return `video:${i.social_account_id}:${i.video.id}`;
  const root = i.post?.remote_id ?? i.root_remote_id;
  if (root) return `root:${i.social_account_id}:${root}`;
  return i.kind === "mention" ? "elsewhere" : `account:${i.social_account_id}`;
}

// Which comment a group opens at: the earliest unanswered one, else the first drawn. The list's post anchor and
// the group's own link both use it, so a click on the post lands where a person would want to start.
export function firstToAnswer(g: PostGroup): Item {
  const open = g.rows
    .map((r) => r.item)
    .filter(unanswered)
    .sort((a, b) => a.received_at.localeCompare(b.received_at));
  return open[0] ?? g.rows[0]!.item;
}

// Replies whose comment is not among the rows are gathered under that comment, oldest first, so the thread reads
// comment, then replies. The comment itself is not a row: the first reply carries it as `parent`.
function withParents(rows: PostGroup["rows"], ids: ReadonlySet<string>): PostGroup["rows"] {
  const blocks: PostGroup["rows"][] = [];
  for (const r of rows) {
    if (r.depth === 0) blocks.push([r]);
    else blocks[blocks.length - 1]?.push(r);
  }
  const missing = (b: PostGroup["rows"]) => {
    const p = b[0]!.item.reply_to;
    return p?.id && !ids.has(p.id) ? p : null;
  };
  const out: PostGroup["rows"] = [];
  const done = new Set<number>();
  blocks.forEach((b, n) => {
    if (done.has(n)) return;
    const parent = missing(b);
    if (!parent) {
      out.push(...b);
      return;
    }
    const same = blocks.flatMap((o, m) => (missing(o)?.id === parent.id ? [m] : []));
    same.forEach((m) => done.add(m));
    const ordered = same.map((m) => blocks[m]!).sort((a, c) => a[0]!.item.received_at.localeCompare(c[0]!.item.received_at));
    ordered.forEach((o, k) => o.forEach((r, j) => out.push({ item: r.item, depth: 1, ...(k === 0 && j === 0 ? { parent } : {}) })));
  });
  return out;
}

// `items` newest first, as the list comes. Groups go by their newest unanswered item, then the ones with nothing to answer
// by their newest item. Inside a group the top comments stay newest first and each one's replies follow it, oldest first.
export function groupByPost(items: Item[], counts?: Record<string, { comments: number; unanswered: number }>): PostGroup[] {
  const byKey = new Map<string, Item[]>();
  for (const i of items) byKey.set(groupKey(i), [...(byKey.get(groupKey(i)) ?? []), i]);
  const sortAt = new Map<string, [number, string]>();
  const groups = [...byKey.entries()].map(([key, list]): PostGroup => {
    const first = list[0]!;
    const withPost = list.find((i) => i.post) ?? list.find((i) => i.video);
    const post = withPost?.post
      ? { text: withPost.post.text, media: withPost.post.media_url, url: withPost.post.url, at: withPost.post.posted_at, ours: withPost.post.id ? { id: withPost.post.id, number: withPost.post.number } : null }
      : withPost?.video
        ? { text: withPost.video.title, media: withPost.video.thumbnail_url, url: withPost.video.url, at: null, ours: null }
        : null;
    // A reply nests under the comment it answers when that comment is in the group too.
    const remote = new Set(list.map((i) => i.remote_id));
    const isReply = (i: Item) => Boolean(i.parent_remote_id && i.parent_remote_id !== i.remote_id && remote.has(i.parent_remote_id));
    const placedRows: PostGroup["rows"] = [];
    const placed = new Set<string>();
    const place = (i: Item, depth: 0 | 1) => {
      if (placed.has(i.id)) return;
      placed.add(i.id);
      placedRows.push({ item: i, depth });
      const replies = list.filter((r) => r.parent_remote_id === i.remote_id && r.id !== i.id).reverse();
      for (const r of replies) place(r, 1);
    };
    for (const i of list) if (!isReply(i)) place(i, 0);
    // A loop of replies (never expected) still shows every row.
    for (const i of list) place(i, 0);
    const open = list.filter(unanswered);
    const rows = withParents(placedRows, new Set(list.map((i) => i.id)));
    sortAt.set(key, open.length ? [1, open[0]!.received_at] : [0, first.received_at]);
    // Brain's count covers the post, not this page; it is used whenever it came.
    const counted = key.startsWith("post:") ? counts?.[key.slice(5)] : undefined;
    return {
      key,
      post,
      elsewhere: key === "elsewhere",
      platform: first.platform,
      accountId: first.social_account_id,
      rows,
      total: counted?.comments ?? list.length,
      unanswered: counted?.unanswered ?? open.length,
    };
  });
  const at = (g: PostGroup) => sortAt.get(g.key)!;
  return groups.sort((a, b) => at(b)[0] - at(a)[0] || at(b)[1].localeCompare(at(a)[1]));
}
