import { describe, expect, it } from "vitest";
import { automationHref, commentsHref, countArguments, firstToAnswer, groupByPost, inSet, setAccountIds, getCommentCounts, inboxCommentsHref, inboxFromFilters, listArguments, notInInbox, notInRule, pickedAccounts, readFilters, sameFilters, narrows } from "@/lib/comments";
import { countItems, inboxBadge, listeningSummary, listItems, type Filters, type Inbox, type Item } from "@/lib/inbox";
import { viewForKey, type View } from "@/lib/views";
import type { Connection } from "@/lib/connections";

const acct = (id: string, provider: string, set_ids: string[]) => ({ id, provider, set_ids, handle: id, display_name: null }) as unknown as Connection;
const accounts = [acct("b1", "bluesky", ["s1"]), acct("b2", "bluesky", ["s2"]), acct("f1", "facebook", ["s1", "s2"]), acct("l1", "linkedin", ["s1"]), acct("t1", "tiktok", ["s1"])];
const params = (q: string) => new URLSearchParams(q);

describe("comment filters in the address", () => {
  it("reads only the known keys, trimmed, and writes them back in one order", () => {
    const f = readFilters(params("network=x,bluesky&q=%20refund%20&item=4&state=done&junk=1&answer="));
    expect(f).toEqual({ network: "x,bluesky", q: "refund" });
    expect(commentsHref(f)).toBe("/comments?network=x%2Cbluesky&q=refund");
    expect(commentsHref({}, { item: "12", state: "done" })).toBe("/comments?state=done&item=12");
    expect(commentsHref({}, { view: "none" })).toBe("/comments?view=none");
    expect(commentsHref({})).toBe("/comments");
  });
  it("compares a view with the filters on screen without caring about layout order", () => {
    expect(sameFilters({ network: "x", q: "a" }, { q: "a", network: "x" })).toBe(true);
    expect(sameFilters({ network: "x" }, { network: "x", answer: "unanswered" })).toBe(false);
    expect(narrows({})).toBe(false);
    expect(narrows({ q: "a" })).toBe(true);
  });
});

describe("which accounts a pick reaches", () => {
  it("is null with no pick, and sets, networks and accounts must all hold", () => {
    expect(pickedAccounts({}, accounts)).toBeNull();
    expect(pickedAccounts({ set: "s1" }, accounts)!.map((a) => a.id)).toEqual(["b1", "f1", "l1"]);
    expect(pickedAccounts({ set: "s1,s2", network: "bluesky" }, accounts)!.map((a) => a.id)).toEqual(["b1", "b2"]);
    expect(pickedAccounts({ set: "s1", account: "b2" }, accounts)).toEqual([]);
    // TikTok has no comments to read.
    expect(pickedAccounts({ network: "tiktok" }, accounts)).toEqual([]);
  });
  it("lists nothing, never everything, when a pick matches no account", () => {
    const { more } = listArguments({ set: "gone" }, accounts);
    expect(more.accountIds).toEqual(["00000000-0000-0000-0000-000000000000"]);
  });
});

describe("what the list and count are asked", () => {
  it("is comments and mentions, narrowed by the filters", () => {
    const a = listArguments({ network: "facebook", answer: "unanswered", hidden: "1", post: "p-1", q: "refund", assigned: "me", from: "2026-11-01", to: "2026-11-30" }, accounts);
    expect(a.kind).toBe("comments");
    expect(a.search).toBe("refund");
    expect(a.more).toMatchObject({ accountIds: ["f1"], unanswered: true, hidden: true, post: "p-1", assigned: "me" });
    // `to` is the first moment after its day, so the whole last day is in.
    expect(new Date(a.more.to!) > new Date(a.more.from!)).toBe(true);
    expect(listArguments({ answer: "answered" }, accounts).more.unanswered).toBe(false);
    expect(listArguments({ show: "activity" }, accounts).kind).toBe("activity");
    expect(listArguments({ from: "not a day" }, accounts).more.from).toBeUndefined();
  });
  it("narrows the list and its numbers by a contact tag, which an inbox or a rule cannot hold", () => {
    expect(listArguments({ tag: "vip" }, accounts).more.tag).toBe("vip");
    expect(countArguments({ tag: "vip" }, accounts).get("tag")).toBe("vip");
    expect(readFilters(params("tag=vip"))).toEqual({ tag: "vip" });
    expect(notInInbox({ tag: "vip" })).toEqual(["the tag"]);
    expect(notInRule({ tag: "vip" })).toEqual(["the tag"]);
  });
  it("is the same query for the list and the count", () => {
    const asked: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string) => (asked.push(String(url)), new Response(JSON.stringify({ items: [], next_cursor: null, count: 0 }), { status: 200 }))) as typeof fetch;
    try {
      const { kind, search, more } = listArguments({ network: "facebook,bluesky", answer: "unanswered", hidden: "1", q: "x" }, accounts);
      void listItems("all", "open", null, kind, search, more);
      void countItems("all", "open", kind, search, more);
    } finally {
      globalThis.fetch = real;
    }
    const [list, count] = asked.map((u) => new URL(u, "http://x"));
    for (const k of ["kind", "q", "account_ids", "unanswered", "hidden", "state"]) expect(list!.searchParams.get(k), k).toBe(count!.searchParams.get(k));
    expect(list!.searchParams.get("kind")).toBe("comments");
    expect(list!.searchParams.get("account_ids")).toBe("b1,b2,f1");
    expect(list!.pathname.endsWith("/items") && count!.pathname.endsWith("/count")).toBe(true);
  });

  it("asks the chips' numbers once, without the filters a chip itself counts", async () => {
    const asked: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string) => (
      asked.push(String(url)),
      new Response(JSON.stringify({ all: 5, unanswered: 2, assigned_to_me: 1, hidden: 1, by_network: { bluesky: 3, facebook: 2 } }), { status: 200 })
    )) as typeof fetch;
    let got: unknown;
    try {
      got = await getCommentCounts({ set: "s1", network: "bluesky", answer: "unanswered", assigned: "me", hidden: "1", post: "p-1", q: "refund", from: "2026-11-01", to: "2026-11-30" }, accounts, "open");
    } finally {
      globalThis.fetch = real;
    }
    const url = new URL(asked[0]!, "http://x");
    expect(url.pathname).toBe("/v1/comments/counts");
    const p = url.searchParams;
    // The scope the chips count in: the accounts picked, one post, the days and the keyword.
    expect(p.get("account_ids")).toBe("b1");
    expect(p.get("post_id")).toBe("p-1");
    expect(p.get("from")).toBe("2026-11-01");
    expect(p.get("to")).toBe("2026-11-30");
    expect(p.get("q")).toBe("refund");
    expect(p.get("state")).toBe("open");
    expect(p.get("tz")).toBeTruthy();
    // The chip filters themselves are the numbers, never the question.
    for (const k of ["answer", "assigned", "hidden", "platforms"]) expect(p.has(k), k).toBe(false);
    expect(got).toMatchObject({ all: 5, unanswered: 2, assigned_to_me: 1, hidden: 1, by_network: { bluesky: 3 } });
  });
});

describe("the set picked in the header", () => {
  it("narrows the Inbox to the set's accounts, nothing when the set holds them all, and nobody when it holds none", () => {
    expect(inSet(accounts, "s2").map((a) => a.id)).toEqual(["b2", "f1"]);
    expect(inSet(accounts, undefined)).toBe(accounts);
    expect(setAccountIds(accounts, "s2")).toEqual(["b2", "f1"]);
    expect(setAccountIds(accounts.slice(0, 1), "s1")).toBeUndefined();
    expect(setAccountIds(accounts, "gone")).toEqual(["00000000-0000-0000-0000-000000000000"]);
  });
  it("narrows the Comments list as its set filter, inside the other picks", () => {
    expect(listArguments({ set: "s2" }, accounts).more.accountIds).toEqual(["b2", "f1"]);
    expect(listArguments({ set: "s2", network: "facebook" }, accounts).more.accountIds).toEqual(["f1"]);
  });
  it("scopes a rule to the header's set, or to the accounts the picks reach inside it", () => {
    const s2 = inSet(accounts, "s2");
    expect(automationHref({}, s2, "s2")).toBe("/automations/new?template=comment-ai-draft&set=s2");
    expect(automationHref({ network: "bluesky" }, s2, "s2")).toBe("/automations/new?template=comment-ai-draft&accounts=b2");
    expect(inboxFromFilters("S2", {}, s2).account_ids).toEqual(["b2", "f1"]);
  });
});

describe("save as inbox and automate", () => {
  it("makes an inbox of comments and mentions for the accounts picked, and says what an inbox cannot hold", () => {
    const i = inboxFromFilters("X", { network: "bluesky", q: "price", answer: "unanswered", post: "p", hidden: "1" }, accounts);
    expect(i).toEqual({ name: "X", account_ids: ["b1", "b2"], filters: { kinds: ["comment", "mention"], keywords: ["price"], unanswered: true } });
    expect(notInInbox({ post: "p", hidden: "1", from: "2026-11-01", assigned: "me", answer: "answered" })).toEqual(["one post", "the dates", "hidden or held", "who it is assigned to", "answered only"]);
    // No pick: every account that has comments, none that cannot.
    expect(inboxFromFilters("All", {}, accounts).account_ids).toEqual(["b1", "b2", "f1", "l1"]);
  });
  it("opens the comment builder with the accounts and the keyword", () => {
    expect(automationHref({ set: "s1", q: "link" }, accounts)).toBe("/automations/new?template=comment-ai-draft&set=s1&keywords=link");
    expect(automationHref({ network: "bluesky" }, accounts)).toBe("/automations/new?template=comment-ai-draft&accounts=b1%2Cb2");
    // No filters: every account, which is what a rule with no scope does.
    expect(automationHref({}, accounts)).toBe("/automations/new?template=comment-ai-draft");
  });
  it("offers no rule for a pick that reaches no account, and names what a rule cannot carry", () => {
    // A rule with no scope would answer every account: wider than the filters.
    expect(automationHref({ network: "x" }, accounts)).toBeNull();
    expect(notInRule({ post: "p", from: "2026-11-01", hidden: "1", assigned: "me", show: "activity", answer: "unanswered", q: "a" })).toEqual(["one post", "the dates", "hidden or held", "who it is assigned to", "activity"]);
  });
});

describe("saved views", () => {
  const v = (id: string): View => ({ id, scope: "comments", name: id, filters: {}, is_default: false, created_at: "", updated_at: "" });
  it("maps the keys 1 to 9 to the views in order", () => {
    const list = [v("a"), v("b")];
    expect(viewForKey("1", list)?.id).toBe("a");
    expect(viewForKey("2", list)?.id).toBe("b");
    expect(viewForKey("3", list)).toBeUndefined();
    expect(viewForKey("0", list)).toBeUndefined();
    expect(viewForKey("x", list)).toBeUndefined();
  });
});

describe("inbox badges", () => {
  it("counts DMs for All inboxes and everything for a custom inbox", () => {
    expect(inboxBadge({ id: "a", is_all: true, open_count: 9, open_dm_count: 2 }, undefined, null)).toEqual({ n: 2, word: "open DMs" });
    expect(inboxBadge({ id: "a", is_all: true, open_count: 9 }, undefined, null)).toEqual({ n: 9, word: "open" });
    expect(inboxBadge({ id: "a", is_all: true, open_count: 9, open_dm_count: 1 }, undefined, null)).toEqual({ n: 1, word: "open DM" });
    expect(inboxBadge({ id: "c", is_all: false, open_count: 5, open_dm_count: 1 }, undefined, null)).toEqual({ n: 5, word: "open" });
  });
});

describe("what an inbox listens to", () => {
  const held = [
    { id: "i1", provider: "instagram" },
    { id: "i2", provider: "instagram" },
    { id: "b1", provider: "bluesky" },
  ];
  it("says the kinds and the accounts, naming the network when they share one", () => {
    expect(listeningSummary({ kinds: ["comment", "mention"], accountIds: ["i1", "i2"], accounts: held })).toBe("Comments and mentions from 2 accounts on Instagram");
    expect(listeningSummary({ kinds: ["dm"], accountIds: ["i1"], accounts: held })).toBe("DMs from 1 account on Instagram");
    expect(listeningSummary({ kinds: ["dm"], accountIds: ["i1", "i2", "b1"], accounts: held })).toBe("DMs from 3 accounts");
    expect(listeningSummary({ kinds: ["dm"], accountIds: ["i1", "i2", "b1"], accounts: held, follows: true })).toBe("DMs from 3 accounts, and new followers");
    expect(listeningSummary({ kinds: ["comment", "dm"], accountIds: ["i1", "i2"], accounts: held })).toBe("DMs and comments from 2 accounts on Instagram");
  });
  it("names every kind for no kind and for all three, and nothing for no account", () => {
    expect(listeningSummary({ kinds: [], accountIds: ["i1"], accounts: held })).toBe("DMs, comments and mentions from 1 account on Instagram");
    expect(listeningSummary({ kinds: ["comment", "mention", "dm"], accountIds: ["b1"], accounts: held })).toBe("DMs, comments and mentions from 1 account on Bluesky");
    expect(listeningSummary({ kinds: ["dm"], accountIds: [], accounts: held })).toBe("No accounts picked, so it would hold nothing.");
    // "All inboxes" says how many accounts that is, so it is never read as fewer than a custom inbox's.
    expect(listeningSummary({ kinds: [], accountIds: [], accounts: held, all: true })).toBe("DMs from all 3 accounts");
    expect(listeningSummary({ kinds: [], accountIds: [], accounts: [held[0]!], all: true })).toBe("DMs from your 1 account");
    expect(listeningSummary({ kinds: [], accountIds: [], accounts: [], all: true })).toBe("DMs from every account");
  });
});

describe("opening a comments inbox", () => {
  const box = (filters: Filters, extra: Partial<Inbox> = {}): Inbox => ({
    id: "i2",
    number: 22,
    name: "Comments: Bluesky",
    is_all: false,
    account_ids: ["b1", "f1"],
    filters,
    created_at: "",
    updated_at: "",
    ...extra,
  });
  it("takes a comments-only inbox to Comments with its own filter and keeps its number in the address", () => {
    expect(inboxCommentsHref(box({ kinds: ["comment", "mention"], keywords: ["refund"], unanswered: true }))).toBe("/comments?inbox=22");
  });
  it("keeps a DM, a mixed or an every-kind inbox in the Inbox", () => {
    expect(inboxCommentsHref(box({ kinds: ["dm"], keywords: [], unanswered: false }))).toBeNull();
    expect(inboxCommentsHref(box({ kinds: ["dm", "comment"], keywords: [], unanswered: false }))).toBeNull();
    expect(inboxCommentsHref(box({ kinds: [], keywords: [], unanswered: false }))).toBeNull();
    expect(inboxCommentsHref(box({ kinds: ["comment"], keywords: [], unanswered: false }, { is_all: true }))).toBeNull();
  });
});

describe("group by post", () => {
  const at = (m: number) => new Date(Date.UTC(2026, 10, 30, 12, 0) - m * 60_000).toISOString();
  const it_ = (id: string, m: number, extra: Partial<Item> = {}) =>
    ({ id, number: 1, social_account_id: "a1", platform: "bluesky", kind: "comment", remote_id: `r-${id}`, remote_url: null, convo_id: null, post_id: null, author: { id: "x", handle: null, name: "X", avatar_url: null }, text: id, received_at: at(m), state: "open", replied_at: null, replies: [], ...extra }) as Item;
  const ours = { id: "p1", number: 7, remote_id: "root-1", text: "Our post", media_url: "https://img.test/a.jpg", posted_at: at(600), url: "https://bsky.app/x" };

  it("makes one group per post, nests replies under their comment, and keeps a mention elsewhere apart", () => {
    const list = [
      it_("reply", 1, { post_id: "p1", post: ours, parent_remote_id: "r-top" }),
      it_("other", 2, { root_remote_id: "root-9", post: { ...ours, id: null, number: null, remote_id: "root-9", text: "Their post" } }),
      it_("top", 3, { post_id: "p1", post: ours, parent_remote_id: "root-1", replied_at: at(2) }),
      it_("loose", 4, { kind: "mention" }),
      it_("second", 5, { post_id: "p1", post: ours, parent_remote_id: "root-1" }),
    ];
    const g = groupByPost(list);
    expect(g.map((x) => x.key)).toEqual(["post:p1", "root:a1:root-9", "elsewhere"]);
    expect(g[0]!.rows.map((r) => [r.item.id, r.depth])).toEqual([["top", 0], ["reply", 1], ["second", 0]]);
    expect(g[0]!.unanswered).toBe(2);
    expect(g[0]!.post).toEqual({ text: "Our post", media: "https://img.test/a.jpg", url: "https://bsky.app/x", at: at(600), ours: { id: "p1", number: 7 } });
    expect(g[1]!.post?.ours).toBeNull();
    expect(g[2]!.elsewhere).toBe(true);
  });

  it("draws the comment a reply answers above it when that comment is not in the list, gathering its replies oldest first", () => {
    const gone = { id: "gone", author_name: "Dana", text: "Does it come in blue?", replied_at: at(20), liked: true };
    const list = [
      it_("late", 1, { post_id: "p1", post: ours, parent_remote_id: "r-gone", reply_to: gone }),
      it_("top", 2, { post_id: "p1", post: ours, parent_remote_id: "root-1" }),
      it_("early", 3, { post_id: "p1", post: ours, parent_remote_id: "r-gone", reply_to: gone }),
    ];
    const [g] = groupByPost(list);
    expect(g!.rows.map((r) => [r.item.id, r.depth, r.parent?.id])).toEqual([
      ["early", 1, "gone"],
      ["late", 1, undefined],
      ["top", 0, undefined],
    ]);
  });

  it("shows the post's own counts when brain sent them, not the rows this page holds", () => {
    const list = [it_("a", 1, { post_id: "p1", post: ours }), it_("b", 2, { post_id: "p1", post: ours })];
    const [withCounts] = groupByPost(list, { p1: { comments: 40, unanswered: 3 } });
    expect([withCounts!.total, withCounts!.unanswered]).toEqual([40, 3]);
    // Without one, the loaded rows are counted as before.
    const [loaded] = groupByPost(list);
    expect([loaded!.total, loaded!.unanswered]).toEqual([2, 2]);
    // A count for another post is not used here.
    const [other] = groupByPost(list, { p9: { comments: 5, unanswered: 1 } });
    expect([other!.total, other!.unanswered]).toEqual([2, 2]);
  });

  it("puts the group with the newest unanswered item first, and answered-only groups after", () => {
    const g = groupByPost([
      it_("answered", 1, { root_remote_id: "A", replied_at: at(0) }),
      it_("old open", 9, { root_remote_id: "B" }),
      // Marked done without a reply: still unanswered, as brain's filter reads it, so its group
      // comes by its newest such comment.
      it_("done", 2, { root_remote_id: "C", state: "done" }),
    ]);
    expect(g.map((x) => x.key)).toEqual(["root:a1:C", "root:a1:B", "root:a1:A"]);
  });

  it("opens a group at its earliest unanswered comment, else its first drawn one", () => {
    const [withOne] = groupByPost([
      // Newest drawn, but already answered: not where a person wants to start.
      it_("newest answered", 1, { root_remote_id: "A", replied_at: at(0) }),
      it_("older open", 6, { root_remote_id: "A" }),
      it_("oldest open", 9, { root_remote_id: "A" }),
    ]);
    expect(firstToAnswer(withOne!).id).toBe("oldest open");
    const [allDone] = groupByPost([it_("newest answered", 1, { root_remote_id: "A", replied_at: at(0) }), it_("older", 6, { root_remote_id: "A", replied_at: at(0) })]);
    expect(firstToAnswer(allDone!).id).toBe("newest answered");
  });

  it("titles a YouTube group with its video", () => {
    const v = { id: "v1", title: "How we pack", thumbnail_url: "https://i.ytimg.com/t.jpg", url: "https://youtube.test/v1" };
    const [g] = groupByPost([it_("c", 1, { platform: "youtube", video: v, root_remote_id: "v1" })]);
    expect(g!.post).toEqual({ text: "How we pack", media: "https://i.ytimg.com/t.jpg", url: "https://youtube.test/v1", at: null, ours: null });
  });
});
