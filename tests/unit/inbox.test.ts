import { afterEach, describe, expect, it, vi } from "vitest";
import { alsoReads, accountGroups, actionButtons, belowPost, isTopComment, repliesUnder, reactNote, replyTarget, replyTree, assignItem, bulkChange, bulkModerate, bulkModerationWords, bulkWords, moderatePlan, chatRows, countItems, dayLabel, getConversation, getThread, hasThread, inboxBadge, initialColour, isActivity, itemSummary, limitNote, listItems, missingContent, maxFor, mergeConversation, mergeFresh, messageCount, moderateItem, readByThem, relativeTime, replyLength, replyToItem, runAction, sentAlready, setItemState, threadKey, type Inbox, type Item, windowNote } from "@/lib/inbox";
import { apiUrl } from "@/lib/waitlist";

const call = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls[0] as unknown as [string, RequestInit];

afterEach(() => vi.unstubAllGlobals());

describe("accountGroups", () => {
  const account = (id: string, provider: string, display_name: string | null, handle: string | null, external_id = id) => ({ id, provider, display_name, handle, external_id });

  it("groups the inbox's accounts by network, a network row above its accounts", () => {
    const accounts = [
      account("x1", "x", "Xavier", "xavier"),
      account("b2", "bluesky", "Blair", "blair.bsky.social"),
      account("b1", "bluesky", "Alice", "alice.bsky.social"),
      account("b3", "bluesky", null, "carol.bsky.social"),
      account("other", "bluesky", "Not in the inbox", "other.bsky.social"),
    ];
    const groups = accountGroups(["b2", "b1", "b3", "x1"], accounts);
    expect(groups.map((g) => [g.network, g.label])).toEqual([
      ["bluesky", "Bluesky"],
      ["x", "X"],
    ]);
    // Accounts go by label, and only the inbox's own are offered; a missing name falls to its handle.
    expect(groups[0]!.accounts).toEqual([
      { value: "b1", label: "Alice (@alice.bsky.social)" },
      { value: "b2", label: "Blair (@blair.bsky.social)" },
      { value: "b3", label: "@carol.bsky.social" },
    ]);
    expect(groups[1]!.accounts).toEqual([{ value: "x1", label: "Xavier (@xavier)" }]);
  });

  it("offers nothing for an inbox with no accounts", () => {
    expect(accountGroups([], [account("b1", "bluesky", "Alice", "alice.bsky.social")])).toEqual([]);
    // Mastodon's own handles already start with an @.
    expect(accountGroups(["m1"], [account("m1", "mastodon", "Demo", "@demo@mastodon.social")])[0].accounts[0].label).toBe("Demo (@demo@mastodon.social)");
  });
});

describe("inboxBadge", () => {
  const box = (id: string, open_count = 0): Inbox => ({
    id,
    number: 1,
    name: id,
    is_all: id === "all",
    account_ids: [],
    filters: { kinds: [], keywords: [], unanswered: false },
    open_count,
    created_at: "",
    updated_at: "",
  });

  it("shows the narrowed count for the inbox being viewed, the open total for the rest", () => {
    // The viewed inbox, narrowed: its own count, and the word for what it counts.
    expect(inboxBadge(box("sales"), "sales", { n: 4, word: "open" })).toEqual({ n: 4, word: "open" });
    expect(inboxBadge(box("sales"), "sales", { n: 2, word: "done" })).toEqual({ n: 2, word: "done" });
    expect(inboxBadge(box("sales"), "sales", { n: 3, word: "" })).toEqual({ n: 3, word: "" });
    // Another inbox keeps its open total, and so does the viewed one before its count comes back.
    expect(inboxBadge(box("sales", 9), "support", { n: 4, word: "open" })).toEqual({ n: 9, word: "open" });
    expect(inboxBadge(box("sales", 9), "sales", null)).toEqual({ n: 9, word: "open" });
    // "All inboxes" keeps the team's open total unless the page counts it, which it does only for the header's set.
    expect(inboxBadge(box("all", 7), "all", null)).toEqual({ n: 7, word: "open" });
    expect(inboxBadge(box("all", 7), "all", { n: 1, word: "open" })).toEqual({ n: 1, word: "open" });
    // Nothing open and nothing counted: no badge at all.
    expect(inboxBadge(box("sales"), "sales", null).n).toBe(0);
    expect(inboxBadge(box("sales"), "sales", { n: 0, word: "open" }).n).toBe(0);
  });
});

describe("missingContent", () => {
  const blank = { text: "", kind: "comment" as const, platform: "facebook", attachments: [] };
  it("says a Facebook or Instagram comment arrived empty, and how to see it", () => {
    expect(missingContent(blank)).toBe("Facebook did not pass on what this comment holds (a sticker, an emoji or a picture). Use View on Facebook to see it.");
    expect(missingContent({ ...blank, platform: "instagram" })).toMatch(/^Instagram did not pass on/);
  });
  it("says why an older LinkedIn comment has no text, and how to read it", () => {
    expect(missingContent({ ...blank, platform: "linkedin" })).toBe("LinkedIn lets us keep a comment's text for two days. Use View on LinkedIn to read it.");
    expect(missingContent({ ...blank, platform: "linkedin", text: "hi" })).toBeNull();
  });
  it("says nothing when the comment holds text or a file, or is not a comment of theirs", () => {
    expect(missingContent({ ...blank, text: "hi" })).toBeNull();
    expect(missingContent({ ...blank, attachments: [{ kind: "sticker", url: "https://x.fbcdn.net/s.png" }] })).toBeNull();
    expect(missingContent({ ...blank, platform: "bluesky" })).toBeNull();
    expect(missingContent({ ...blank, kind: "dm" })).toBeNull();
  });
});

describe("itemSummary", () => {
  it("says what an item carries when it has no text, and never (no text) then", () => {
    const image = { kind: "image" as const, url: "https://scontent.xx.fbcdn.net/a.jpg" };
    expect(itemSummary({ text: "hi", attachments: [image] })).toBe("hi");
    expect(itemSummary({ text: "", attachments: [{ kind: "sticker", url: "https://x.fbcdn.net/s.png" }] })).toBe("Sticker");
    expect(itemSummary({ text: "", attachments: [image, image, { kind: "video", url: "https://x.fbsbx.com/v.mp4" }] })).toBe("Photo and 2 more");
    expect(itemSummary({ text: "", attachments: [] })).toBe("(no text)");
    expect(itemSummary({ text: "" })).toBe("(no text)");
  });
});

describe("inbox requests", () => {
  it("pages items by state and cursor", async () => {
    const fetch = vi.fn(async () => Response.json({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetch);
    await listItems("i 1", "done", "c9");
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/inboxes/i%201/items?state=done&cursor=c9`);
    await listItems("all", "open", null, "dm", "price list");
    expect((fetch.mock.calls[1] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inboxes/all/items?state=open&kind=dm&q=price+list`);
  });

  it("asks for conversations only when told to, so Home keeps plain rows", async () => {
    const fetch = vi.fn(async () => Response.json({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetch);
    await listItems("all", "open");
    expect(call(fetch)[0]).not.toContain("group");
    await listItems("all", "open", "c9", null, "", { conversations: true, assigned: "me" });
    expect((fetch.mock.calls[1] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inboxes/all/items?state=open&group=conversations&assigned=me&cursor=c9`);
  });

  it("narrows to an account or a network", async () => {
    const fetch = vi.fn(async () => Response.json({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetch);
    await listItems("all", "open", null, null, "", { account: "c1", conversations: true });
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/inboxes/all/items?state=open&group=conversations&account_id=c1`);
    await listItems("all", "open", null, null, "", { network: "bluesky", conversations: true });
    expect((fetch.mock.calls[1] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inboxes/all/items?state=open&group=conversations&platform=bluesky`);
  });

  it("counts what the list would show, the same filters without the paging", async () => {
    const fetch = vi.fn(async () => Response.json({ count: 2 }));
    vi.stubGlobal("fetch", fetch);
    await countItems("i 1", "done", "dm", "price list", { assigned: "me", tag: "big spender", account: "c1", network: "bluesky" });
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/inboxes/i%201/count?state=done&kind=dm&q=price+list&assigned=me&tag=big+spender&account_id=c1&platform=bluesky`);
    // Activity is stored done, so its count drops the state; with nothing else, no query at all.
    await countItems("all", "open", "activity");
    expect((fetch.mock.calls[1] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inboxes/all/count?kind=activity`);
    await countItems("i2", "open");
    expect((fetch.mock.calls[2] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inboxes/i2/count?state=open`);
    // "all" counts open and done together, which is what Home's reply step asks.
    await countItems("all", "all", null, undefined, { unanswered: false });
    expect((fetch.mock.calls[3] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inboxes/all/count?unanswered=false`);
  });

  it("patches the state", async () => {
    const fetch = vi.fn(async () => Response.json({ id: "p1", state: "done" }));
    vi.stubGlobal("fetch", fetch);
    expect(await setItemState("p1", "done")).toEqual({ id: "p1", state: "done" });
    expect(call(fetch)[1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ state: "done" }) });
  });

  it("acts on a whole conversation only when asked to", async () => {
    const fetch = vi.fn(async () => Response.json({ id: "p1", items: [], has_more: false }));
    vi.stubGlobal("fetch", fetch);
    const sent = (n: number) => fetch.mock.calls[n] as unknown as [string, RequestInit];
    await setItemState("p1", "done", true);
    expect(sent(0)[1].body).toBe(JSON.stringify({ state: "done", conversation: true }));
    await assignItem("p1", "u1", true);
    expect(sent(1)[1].body).toBe(JSON.stringify({ assigned_to: "u1", conversation: true }));
    await assignItem("p1", null);
    expect(sent(2)[1].body).toBe(JSON.stringify({ assigned_to: null }));
    // A reply is queued: this answer ends it at once, and the call is what is looked at.
    const queue = vi.fn(async () => Response.json({ error: "reply_in_progress" }, { status: 409 }));
    vi.stubGlobal("fetch", queue);
    await replyToItem("p1", "hi", true);
    expect((queue.mock.calls[0] as unknown as [string])[0]).toBe(`${apiUrl}/v1/inbox-items/p1/reply-jobs`);
    expect((queue.mock.calls[0] as unknown as [string, RequestInit])[1].body).toBe(JSON.stringify({ text: "hi", conversation: true }));
    await replyToItem("p1", "hi");
    expect((queue.mock.calls[1] as unknown as [string, RequestInit])[1].body).toBe(JSON.stringify({ text: "hi" }));
    vi.stubGlobal("fetch", fetch);
    await getConversation("p 1");
    expect(sent(3)[0]).toBe(`${apiUrl}/v1/inbox-items/p%201/conversation`);
    await getConversation("p1", "p0");
    expect(sent(4)[0]).toBe(`${apiUrl}/v1/inbox-items/p1/conversation?before=p0`);
  });

  it("changes many items in one request, with the same fields as one", async () => {
    const body = { changed: 2, results: [{ id: "p1", changed: true }, { id: "p2", changed: false, error: "unchanged" }] };
    const fetch = vi.fn(async () => Response.json(body));
    vi.stubGlobal("fetch", fetch);
    expect(await bulkChange(["p1", "p2"], { state: "done" })).toEqual(body);
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/inbox-items/bulk`);
    expect(call(fetch)[1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ ids: ["p1", "p2"], state: "done", conversation: true }) });
    // A comment changes nothing beyond itself: the flag is sent, brain ignores it there.
    await bulkChange(["p1"], { assigned_to: null }, false);
    expect((fetch.mock.calls[1] as unknown as [string, RequestInit])[1].body).toBe(JSON.stringify({ ids: ["p1"], assigned_to: null }));
    await bulkChange(["p2"], { assigned_to: "u1" });
    expect((fetch.mock.calls[2] as unknown as [string, RequestInit])[1].body).toBe(JSON.stringify({ ids: ["p2"], assigned_to: "u1", conversation: true }));
  });

  it("names the ids brain refuses and keeps a plain failure otherwise", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "not_found", ids: ["x9"] }, { status: 404 })));
    expect(await bulkChange(["p1", "x9"], { state: "done" })).toEqual({ error: "not_found", ids: ["x9"] });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "invalid_ids" }, { status: 422 })));
    expect(await bulkChange([], { state: "done" })).toBe("invalid_ids");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "invalid_assignee" }, { status: 422 })));
    expect(await bulkChange(["p1"], { assigned_to: "u9" })).toBe("invalid_assignee");
  });

  it("sends more than 200 items 200 at a time, and names the ones a later call did not do", async () => {
    const ids = Array.from({ length: 450 }, (_, i) => `p${i}`);
    const sizes: number[] = [];
    // `failAt`: the call, counted from 1, that brain answers with a rate limit.
    const answering = (failAt: number) =>
      vi.fn(async (_url: string, init: RequestInit) => {
        const got = JSON.parse(String(init.body)) as { ids: string[]; action?: string };
        sizes.push(got.ids.length);
        if (sizes.length === failAt) return Response.json({ error: "rate_limited" }, { status: 429 });
        return Response.json({ changed: got.ids.length, action: got.action, results: got.ids.map((id) => ({ id, changed: true, state: "done" })) });
      });
    vi.stubGlobal("fetch", answering(0));
    const all = await bulkChange(ids, { state: "done" });
    expect(sizes).toEqual([200, 200, 50]);
    expect(all).toMatchObject({ changed: 450 });
    expect(all).not.toHaveProperty("left");

    // The first 200 are done, and the call after them that failed is not sent again nor followed by another.
    sizes.length = 0;
    vi.stubGlobal("fetch", answering(2));
    expect(await bulkChange(ids, { state: "done" })).toMatchObject({ changed: 200, left: { ids: ids.slice(200), problem: "rate_limited" } });
    expect(sizes).toEqual([200, 200]);

    sizes.length = 0;
    const hidden = await bulkModerate(ids, "hide");
    expect(hidden).toMatchObject({ action: "hide", left: { ids: ids.slice(200), problem: "rate_limited" } });
    expect((hidden as { results: unknown[] }).results).toHaveLength(200);

    // Nothing went through: the failure itself.
    sizes.length = 0;
    vi.stubGlobal("fetch", answering(1));
    expect(await bulkChange(ids, { state: "done" })).toBe("rate_limited");
  });

  it("says what a bulk change did and what was already as asked", () => {
    const made = (...changed: boolean[]) => ({
      changed: changed.filter(Boolean).length,
      results: changed.map((c, n) => ({ id: `p${n}`, changed: c, ...(c ? {} : { error: "unchanged" }) })),
    });
    expect(bulkWords("done", made(true, true, true))).toBe("Marked 3 items done.");
    expect(bulkWords("done", made(true, false))).toBe("Marked 1 item done. 1 item was already done.");
    expect(bulkWords("open", made(false, false))).toBe("Nothing changed: 2 items were already open.");
    expect(bulkWords("assign", made(true, false), "Sam")).toBe("Assigned 1 item to Sam. 1 item was already theirs.");
    expect(bulkWords("assign", made(true, true), "Sam")).toBe("Assigned 2 items to Sam.");
  });

  it("says what a bulk hide or show did, and what the answer could not touch", () => {
    const row = (id: string, state: string, error?: string) => ({ id, state: state as never, ...(error ? { error } : {}) });
    expect(bulkModerationWords({ action: "hide", results: [row("a", "hid"), row("b", "hid")] }, {})).toBe("Hid 2 comments.");
    expect(
      bulkModerationWords(
        {
          action: "hide",
          results: [row("a", "hid"), row("b", "unchanged", "already_hidden"), row("c", "skipped", "not_supported"), row("d", "failed", "meta_reconnect_required")],
        },
        { c: "Threads" },
      ),
    ).toBe("Hid 1 comment. 1 comment was already hidden. 1 comment could not be hidden (Threads). 1 comment failed (meta_reconnect_required).");
    // A comment deleted between the load and the confirm is reported as deleted, not as a network.
    expect(
      bulkModerationWords({ action: "hide", results: [row("a", "skipped", "already_deleted")] }, { a: "Facebook" }),
    ).toBe("Nothing changed. 1 comment was deleted on the network.");
    expect(bulkModerationWords({ action: "unhide", results: [row("a", "shown")] }, {})).toBe("Showed 1 comment.");
    expect(bulkModerationWords({ action: "delete", results: [row("a", "deleted")] }, {})).toBe("Deleted 1 comment.");
    expect(bulkModerationWords({ action: "hold", results: [row("a", "held"), row("b", "unchanged", "already_held")] }, {})).toBe("Held 1 comment. 1 comment was already held.");
    expect(bulkModerationWords({ action: "publish", results: [row("a", "published")] }, {})).toBe("Published 1 comment.");
    expect(bulkModerationWords({ action: "hide", results: [] }, {})).toBe("Nothing changed.");
  });

  it("works out what a bulk moderation will do before anything is sent", () => {
    const item = (platform: string, kind: string, moderation?: object) => ({ platform, kind, moderation }) as unknown as Parameters<typeof moderatePlan>[0][number];
    const visible = { hidden: false, liked: false, deleted: false, can: ["hide", "delete", "like"] };
    const hidden = { hidden: true, liked: false, deleted: false, can: ["unhide", "delete", "like"] };
    // Brain's `can` is the truth: a held YouTube comment offers publish, a published one hold.
    const yt = { hidden: false, liked: false, deleted: false, can: ["hold", "reject", "ban"] };
    const held = { ...yt, can: ["publish", "reject", "ban"] };
    const gone = { hidden: false, liked: false, deleted: true, can: [] };
    expect(moderatePlan([item("facebook", "comment", visible), item("instagram", "comment", visible)], "hide")).toEqual({ ready: 2, already: 0, cannot: [] });
    // Already hidden counts as as-asked, not as a network that cannot do it.
    expect(moderatePlan([item("facebook", "comment", visible), item("facebook", "comment", hidden)], "hide")).toEqual({ ready: 1, already: 1, cannot: [] });
    // A YouTube comment, a DM and a Bluesky comment are all out of a hide, named once each.
    expect(
      moderatePlan([item("facebook", "comment", visible), item("youtube", "comment", yt), item("facebook", "dm", undefined), item("bluesky", "comment", undefined)], "hide"),
    ).toEqual({ ready: 1, already: 0, cannot: ["YouTube", "Facebook", "Bluesky"] });
    // Delete is Meta's, hold and publish are YouTube's, and each knows what is already as asked.
    expect(moderatePlan([item("facebook", "comment", visible), item("youtube", "comment", yt)], "delete")).toEqual({ ready: 1, already: 0, cannot: ["YouTube"] });
    // A comment gone on the network is neither ready nor already: it cannot be touched.
    expect(moderatePlan([item("facebook", "comment", gone)], "hide")).toEqual({ ready: 0, already: 0, cannot: ["Facebook"] });
    expect(moderatePlan([item("youtube", "comment", yt), item("youtube", "comment", held)], "hold")).toEqual({ ready: 1, already: 1, cannot: [] });
    expect(moderatePlan([item("youtube", "comment", yt), item("youtube", "comment", held)], "publish")).toEqual({ ready: 1, already: 1, cannot: [] });
  });

  // The queue as brain answers it: 202 with a job, then the job's own answers in turn.
  const queued = (...jobs: object[]) => {
    const later = [...jobs];
    return vi.fn(async (url: string) => {
      if (url.endsWith("/reply-jobs")) return Response.json({ id: "j1", inbox_item_id: "p1", state: "queued" }, { status: 202 });
      if (url.includes("/reply-jobs/")) return Response.json(later.length > 1 ? later.shift() : later[0]);
      return Response.json({ id: "p1", state: "done" });
    });
  };
  const waited = async <T,>(run: () => Promise<T>) => {
    vi.useFakeTimers();
    try {
      const done = run();
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      return await done;
    } finally {
      vi.useRealTimers();
    }
  };

  it("waits for a queued reply and gives the item once it went out", async () => {
    const fetch = queued({ id: "j1", state: "queued" }, { id: "j1", state: "sending" }, { id: "j1", state: "sent", item: { id: "p1", state: "done", replies: [1] } });
    vi.stubGlobal("fetch", fetch);
    expect(await waited(() => replyToItem("p1", "hi"))).toEqual({ id: "p1", state: "done", replies: [1] });
    const urls = fetch.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls[0]).toBe(`${apiUrl}/v1/inbox-items/p1/reply-jobs`);
    expect(urls.filter((u) => u.endsWith("/reply-jobs/j1"))).toHaveLength(3);
    // An older brain's sent job carries no item: it is read.
    vi.stubGlobal("fetch", queued({ state: "sent" }));
    expect(await waited(() => replyToItem("p1", "hi"))).toEqual({ id: "p1", state: "done" });
  });

  it("hands over the job id as soon as the reply is queued, and nothing when queueing is refused", async () => {
    const fetch = queued({ id: "j1", state: "queued" }, { id: "j1", state: "sent", item: { id: "p1", state: "done", replies: [1] } });
    vi.stubGlobal("fetch", fetch);
    const ids: string[] = [];
    expect(await waited(() => replyToItem("p1", "hi", false, [], undefined, (job) => ids.push(job.id)))).toEqual({ id: "p1", state: "done", replies: [1] });
    expect(ids).toEqual(["j1"]);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "reply_in_progress" }, { status: 409 })));
    const refused: string[] = [];
    expect(await replyToItem("p1", "hi", false, [], undefined, (job) => refused.push(job.id))).toBe("reply_in_progress");
    expect(refused).toEqual([]);
  });

  it("returns brain's code and message when a reply is not sent", async () => {
    vi.stubGlobal("fetch", queued({ state: "failed", status: 422, error: "dm_not_allowed", message: "Not taken." }));
    expect(await waited(() => replyToItem("p1", "hi"))).toEqual({ code: "dm_not_allowed", message: "Not taken." });
    // A refusal with no words of its own is named by its code, as a refused call would be.
    vi.stubGlobal("fetch", queued({ state: "failed", status: 429, error: "rate_limited" }));
    expect(await waited(() => replyToItem("p1", "hi"))).toBe("rate_limited");
    vi.stubGlobal("fetch", queued({ state: "failed", status: 422, error: "invalid_text" }));
    expect(await waited(() => replyToItem("p1", "hi"))).toBe("invalid_text");
    // Queueing itself refused: a second reply while one is going out.
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "reply_in_progress" }, { status: 409 })));
    expect(await replyToItem("p1", "hi")).toBe("reply_in_progress");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "rate_limited" }, { status: 429 })));
    expect(await replyToItem("p1", "hi")).toBe("rate_limited");
  });

  it("calls a reply unsure, never refused, when brain may have sent it", async () => {
    const unsure = { unsure: true };
    vi.stubGlobal("fetch", queued({ state: "unsure", error: "internal" }));
    expect(await waited(() => replyToItem("p1", "hi"))).toEqual(unsure);
    // Still sending when the time is up.
    vi.stubGlobal("fetch", queued({ state: "sending" }));
    expect(await waited(() => replyToItem("p1", "hi"))).toEqual(unsure);
    // A lost answer is asked again, not taken for an end.
    let lost = 2;
    const flaky = queued({ state: "sent" });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("/reply-jobs/") && lost-- > 0 ? Promise.reject(new TypeError("Failed to fetch")) : flaky(url))));
    expect(await waited(() => replyToItem("p1", "hi"))).toEqual({ id: "p1", state: "done" });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "server_error" }, { status: 500 })));
    expect(await replyToItem("p1", "hi")).toEqual(unsure);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await replyToItem("p1", "hi")).toEqual(unsure);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new DOMException("slow", "TimeoutError"))));
    expect(await replyToItem("p1", "hi")).toEqual(unsure);
    // A 4xx brain gives no known code for, and a 202 that can't be read.
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "something_new" }, { status: 400 })));
    expect(await replyToItem("p1", "hi")).toEqual(unsure);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not json", { status: 202 })));
    expect(await replyToItem("p1", "hi")).toEqual(unsure);
  });
});

it("says how long ago", () => {
  const now = Date.parse("2026-10-30T12:00:00Z");
  expect(relativeTime("2026-10-30T11:59:40Z", now)).toBe("now");
  expect(relativeTime("2026-10-30T11:55:00Z", now)).toBe("5 minutes ago");
  expect(relativeTime("2026-10-29T12:00:00Z", now)).toBe("yesterday");
});

describe("mergeFresh", () => {
  const item = (id: string, at: string, text = id) => ({ id, received_at: at, text }) as unknown as Item;
  const page = (ids: [string, string][], next: string | null = null) => ({ items: ids.map(([id, at]) => item(id, at)), next });

  it("puts new items on top, updates known ones and keeps the next cursor", () => {
    const loaded = page([["b", "2026-01-02"], ["a", "2026-01-01"]], "a");
    const fresh = { items: [item("c", "2026-01-03"), item("b", "2026-01-02", "edited")], next_cursor: "b" };
    const got = mergeFresh(loaded, fresh);
    expect(got.items.map((i) => i.id)).toEqual(["c", "b", "a"]);
    expect(got.items[1]!.text).toBe("edited");
    expect(got.next).toBe("a");
  });

  it("drops items a complete fresh page no longer holds", () => {
    const got = mergeFresh(page([["b", "2026-01-02"], ["a", "2026-01-01"]]), { items: [item("a", "2026-01-01")], next_cursor: null });
    expect(got.items.map((i) => i.id)).toEqual(["a"]);
  });

  it("leaves an older unknown item for Load more after one was marked done", () => {
    // c and b loaded, b marked done elsewhere, so the fresh page reaches down to the older a.
    const loaded = page([["c", "2026-01-03"], ["b", "2026-01-02"]], "b");
    const got = mergeFresh(loaded, { items: [item("c", "2026-01-03"), item("a", "2026-01-01")], next_cursor: "a" });
    expect(got).toEqual({ items: [item("c", "2026-01-03")], next: "b" });
  });

  it("replaces the list when a full fresh page shares nothing with it", () => {
    const got = mergeFresh(page([["a", "2026-01-01"]]), { items: [item("z", "2026-01-09")], next_cursor: "z" });
    expect(got).toEqual({ items: [item("z", "2026-01-09")], next: "z" });
  });
});

describe("conversations", () => {
  const dm = (id: string, at: string, replies: { id: string; created_at: string; text: string }[] = [], author = "bob") =>
    ({ id, kind: "dm", social_account_id: "c1", author: { id: author }, text: `them ${id}`, received_at: at, replies }) as unknown as Item;

  it("keys a DM by its person and account, anything else by itself", () => {
    expect(threadKey(dm("a", "2026-11-10T10:00:00Z"))).toBe(threadKey(dm("b", "2026-11-11T10:00:00Z")));
    expect(threadKey(dm("a", "2026-11-10T10:00:00Z"))).not.toBe(threadKey(dm("b", "2026-11-10T10:00:00Z", [], "cara")));
    expect(threadKey({ id: "p1", kind: "comment" } as Item)).toBe("p1");
  });

  it("counts messages", () => {
    expect(messageCount(1)).toBe("1 message");
    expect(messageCount(4)).toBe("4 messages");
  });

  it("names the day in the reader's time zone", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    const now = Date.parse("2026-11-12T12:00:00Z");
    expect(dayLabel("2026-11-12T08:00:00Z", now)).toBe("Today");
    // 23:30 UTC on the 11th is already the 12th in Berlin.
    expect(dayLabel("2026-11-11T23:30:00Z", now)).toBe("Today");
    expect(dayLabel("2026-11-11T12:00:00Z", now)).toBe("Yesterday");
    expect(dayLabel("2026-11-01T12:00:00Z", now)).toBe(new Date("2026-11-01T12:00:00Z").toLocaleDateString(undefined, { dateStyle: "medium" }));
    vi.unstubAllEnvs();
  });

  it("lays a conversation out in time order with a row per new day and each reply once", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    const reply = { id: "r1", created_at: "2026-11-11T10:05:00Z", text: "ours" };
    const rows = chatRows(
      // The same reply on two items shows once; items given out of order still sort.
      [dm("b", "2026-11-12T09:00:00Z", [reply]), dm("a", "2026-11-11T10:00:00Z", [reply])],
      Date.parse("2026-11-12T12:00:00Z"),
    );
    expect(rows.map((r) => (r.type === "day" ? r.label : `${r.type}:${r.text}`))).toEqual(["Yesterday", "them:them a", "us:ours", "Today", "them:them b"]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    expect(chatRows([])).toEqual([]);
    vi.unstubAllEnvs();
  });

  it("says our last reply was read only when the read came after it, never for a comment", () => {
    const reply = { id: "r1", created_at: "2026-11-12T10:00:00Z", text: "ours" };
    const rows = chatRows([dm("a", "2026-11-12T09:00:00Z", [reply])]);
    expect(readByThem(rows, "2026-11-12T10:05:00Z")).toBe("2026-11-12T10:05:00Z");
    // A read before our reply, or an older brain with no time, says nothing.
    expect(readByThem(rows, "2026-11-12T09:59:00Z")).toBeNull();
    expect(readByThem(rows, null)).toBeNull();
    expect(readByThem(chatRows([dm("a", "2026-11-12T09:00:00Z")]), "2026-11-12T10:05:00Z")).toBeNull();
  });

  it("finds a reply that went out after all, by its text and the last two minutes", () => {
    const now = Date.parse("2026-11-12T12:00:00Z");
    const items = [dm("a", "2026-11-12T11:00:00Z"), dm("b", "2026-11-12T11:30:00Z", [{ id: "r1", created_at: "2026-11-12T11:59:00Z", text: "Two it is! " }])];
    expect(sentAlready(items, "Two it is!", now)?.id).toBe("b");
    expect(sentAlready(items, "Something else", now)).toBeUndefined();
    // The same words sent an hour ago are another message.
    expect(sentAlready(items, "Two it is!", now + 3_600_000)).toBeUndefined();
  });

  it("keeps earlier pages and their has_more under a fresh newest page, and takes the fresh one otherwise", () => {
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id, n) => dm(id, `2026-11-1${n}T10:00:00Z`));
    expect(mergeConversation(null, { items: [c!, d!], has_more: true })).toEqual({ items: [c, d], has_more: true });
    // Earlier pages were loaded to the start: a newer page changes nothing about that.
    expect(mergeConversation({ items: [a!, b!, c!], has_more: false }, { items: [c!, d!], has_more: true })).toEqual({ items: [a, b, c, d], has_more: false });
    // The fresh page reaches as far back as what is loaded: its has_more is the true one.
    expect(mergeConversation({ items: [c!], has_more: false }, { items: [c!, d!], has_more: true })).toEqual({ items: [c, d], has_more: true });
    // Nothing shared: a gap, so start over from the fresh page.
    expect(mergeConversation({ items: [a!], has_more: false }, { items: [c!, d!], has_more: true })).toEqual({ items: [c, d], has_more: true });
  });

  it("drops a conversation's old row when its latest DM changed", () => {
    // The loaded list holds the conversation as `old`, below the fresh page's span.
    const loaded = { items: [dm("x", "2026-11-12T09:00:00Z", [], "cara"), dm("old", "2026-11-01T09:00:00Z")], next: "old" };
    const got = mergeFresh(loaded, { items: [dm("new", "2026-11-12T10:00:00Z"), dm("x", "2026-11-12T09:00:00Z", [], "cara")], next_cursor: "x" });
    expect(got.items.map((i) => i.id)).toEqual(["new", "x"]);
  });
});

describe("reply limits", () => {
  it("uses each platform's own limits", () => {
    expect(maxFor("comment")).toBe(300);
    expect(maxFor("comment", "bluesky")).toBe(300);
    expect(maxFor("dm", "bluesky")).toBe(1000);
    expect(maxFor("comment", "facebook")).toBe(8000);
    expect(maxFor("comment", "telegram")).toBe(4096);
    expect(maxFor("dm", "telegram")).toBe(4096);
    expect(limitNote("telegram", false)).toBe("Telegram takes replies of up to 4,096 characters. Plain text only.");
    expect(maxFor("dm", "facebook")).toBe(2000);
    expect(maxFor("comment", "instagram")).toBe(2200);
    expect(maxFor("dm", "instagram")).toBe(1000);
    expect(maxFor("comment", "youtube")).toBe(10000);
    expect(maxFor("comment", "threads")).toBe(500);
  });

  it("counts a Threads reply with an emoji as its UTF-8 bytes, any other network by characters", () => {
    expect(replyLength("threads", "abc")).toBe(3);
    expect(replyLength("threads", "😀")).toBe(4);
    expect(replyLength("threads", "😀".repeat(126))).toBe(504);
    expect(replyLength("bluesky", "😀")).toBe(1);
    expect(replyLength("mastodon", "see https://example.com/a-very-long-address-that-counts-as-a-link")).toBe(27);
    expect(maxFor("comment", "mastodon")).toBe(500);
    expect(maxFor("dm", "mastodon")).toBe(500);
    expect(replyLength(undefined, "ab")).toBe(2);
  });

  it("counts and limits X, LinkedIn, Instagram and Mastodon replies as brain does", () => {
    const link = "see https://example.com/a-very-long-address-that-counts-as-a-link";
    // A post on X: a link is 23 and an emoji 2. A message there counts characters.
    expect(replyLength("x", link)).toBe(27);
    expect(replyLength("x", "😀")).toBe(2);
    expect(replyLength("x", link, true)).toBe(link.length);
    expect(maxFor("comment", "x")).toBe(280);
    expect(maxFor("comment", "x", { long_posts: true })).toBe(25_000);
    expect(maxFor("dm", "x", { long_posts: true })).toBe(10_000);
    expect(limitNote("x", true)).toBe("X takes messages of up to 10,000 characters.");
    expect(maxFor("comment", "linkedin")).toBe(1250);
    // A joined emoji is one sign on Bluesky, and its parts elsewhere.
    expect(replyLength("bluesky", "👩‍👧")).toBe(1);
    expect(replyLength("linkedin", "👩‍👧")).toBe(3);
    // Instagram counts a message in bytes, a comment in characters.
    expect(replyLength("instagram", "é😀", true)).toBe(6);
    expect(replyLength("instagram", "é😀")).toBe(2);
    expect(limitNote("instagram", true)).toContain("1,000 bytes");
    const mastodon_limits = { max_characters: 5000 } as NonNullable<Parameters<typeof maxFor>[2]>["mastodon_limits"];
    expect(maxFor("comment", "mastodon", { mastodon_limits })).toBe(5000);
    expect(limitNote("mastodon", false, { mastodon_limits })).toContain("5,000");
  });

  it("says who else reads a private Mastodon message, and nobody anywhere else", () => {
    const author = { id: "7@m.example", handle: "bob@far.example", name: null, avatar_url: null };
    const dm = { kind: "dm", platform: "mastodon", author } as const;
    expect(alsoReads(dm, "@bob@far.example ask @ann or @Cy@other.example. @ann knows")).toEqual(["@ann", "@Cy@other.example"]);
    expect(alsoReads(dm, "mail me@example.com or see https://m.example/@ann")).toEqual([]);
    expect(alsoReads({ ...dm, kind: "comment" }, "@ann")).toEqual([]);
    expect(alsoReads({ ...dm, platform: "bluesky" }, "@ann")).toEqual([]);
  });
});

describe("activity and threads", () => {
  it("words quiet activity, which has no text", () => {
    expect(itemSummary({ kind: "like", text: "", attachments: [] })).toBe("Liked your post");
    expect(itemSummary({ kind: "repost", text: "" })).toBe("Reposted your post");
    expect(itemSummary({ kind: "follow", text: "" })).toBe("Followed you");
    expect(itemSummary({ kind: "comment", text: "" })).toBe("(no text)");
    expect(["follow", "like", "repost", "comment", "dm"].map((k) => isActivity(k as Item["kind"]))).toEqual([true, true, true, false, false]);
  });

  it("reads a thread only for Bluesky comments, mentions, likes and reposts", () => {
    const has = (kind: Item["kind"], platform = "bluesky") => hasThread({ kind, platform });
    expect(has("comment", "mastodon")).toBe(true);
    expect(has("dm", "mastodon")).toBe(false);
    expect([has("comment"), has("mention"), has("like"), has("repost")]).toEqual([true, true, true, true]);
    expect([has("dm"), has("follow"), has("comment", "facebook")]).toEqual([false, false, false]);
    // Threads has a thread for a reply or mention, and nothing for a like or repost (it has none).
    expect([has("comment", "threads"), has("mention", "threads"), has("like", "threads")]).toEqual([true, true, false]);
  });

  it("asks brain for the thread of an item and for activity by kind", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ posts: [], truncated: false })));
    vi.stubGlobal("fetch", fetch);
    await getThread("i 1");
    expect(call(fetch)[0]).toContain("/v1/inbox-items/i%201/thread");
    fetch.mockClear();
    await listItems("in1", "open", null, "activity");
    expect(call(fetch)[0]).toContain("kind=activity");
    expect(call(fetch)[0]).not.toContain("state=");
  });
});

describe("actions", () => {
  const bob = { id: "did:plc:bob", handle: "bob.test", name: "Bob", avatar_url: null };
  const comment = { kind: "comment" as const, platform: "bluesky", author: bob };
  const none = { liked: false, reposted: false, following: false, blocking: false, muted: false, thread_muted: false };
  const names = (buttons: { label: string }[]) => buttons.map((b) => b.label);

  it("words each button by the live state and keeps managers' actions apart", () => {
    expect(names(actionButtons(comment, none, false))).toEqual(["Like", "Repost", "Mute thread", "Follow back", "Mute person"]);
    expect(names(actionButtons(comment, { ...none, liked: true, following: true, muted: true }, false))).toEqual(["Unlike", "Repost", "Mute thread", "Unfollow", "Unmute person"]);
    expect(names(actionButtons(comment, none, true))).toEqual(["Like", "Repost", "Mute thread", "Follow back", "Mute person", "Block", "Hide reply"]);
    // Without a read, the first choice; a like has no post of ours to answer, a DM none either; other networks have no actions.
    expect(names(actionButtons({ ...comment, kind: "like" }, null, true))).toEqual(["Follow back", "Mute person", "Block"]);
    expect(actionButtons({ ...comment, platform: "facebook" }, none, true)).toEqual([]);
    expect(actionButtons(comment, { ...none, blocking: true }, true).find((b) => b.action === "unblock_author")?.danger).toBeUndefined();
  });

  it("always confirms, and turns brain's reasons into words", async () => {
    const answers = [new Response(JSON.stringify({ action: "like", remote_id: "at://x" })), new Response(JSON.stringify({ error: "not_applicable", message: "That does not apply to this item." }), { status: 422 }), new Response(JSON.stringify({ error: "already_reported" }), { status: 409 })];
    const fetch = vi.fn(async () => answers.shift()!);
    vi.stubGlobal("fetch", fetch);
    expect(await runAction("i1", { action: "like" })).toMatchObject({ remote_id: "at://x" });
    expect(JSON.parse((call(fetch)[1] as { body: string }).body)).toEqual({ action: "like", confirm: true });
    expect(await runAction("i1", { action: "like" })).toEqual({ code: "not_applicable", message: "That does not apply to this item." });
    expect(await runAction("i1", { action: "report", reason_type: "spam" })).toMatchObject({ code: "already_reported" });
  });
});

describe("windowNote", () => {
  const now = Date.parse("2026-11-25T12:00:00Z");
  const at = (h: number) => new Date(now + h * 3_600_000).toISOString();
  const w = (closes: number, agent: number | null = null) => ({ last_message_at: at(closes - 24), closes_at: at(closes), human_agent_until: agent === null ? null : at(agent), open: closes > 0 });

  it("counts the 24 hours down, then says why nothing goes out", () => {
    expect(windowNote(w(5.5), now)).toEqual({ text: "Meta takes a reply for 5 hours 30 min more, 24 hours after their last message.", blocked: false });
    expect(windowNote(w(0.25), now).text).toContain("15 minutes more");
    const closed = windowNote(w(-1), now);
    expect(closed.blocked).toBe(true);
    expect(closed.text).toContain("Human Agent permission");
  });

  it("lets a person reply after 24 hours only while the Human Agent window runs", () => {
    expect(windowNote(w(-1, 100), now)).toEqual({ text: "The 24 hours are over. A reply still goes out as a person's reply for 4 days more.", blocked: false });
    expect(windowNote(w(-100, -1), now)).toEqual({ text: "Meta takes no reply now: it is more than 7 days since their last message.", blocked: true });
  });
});

describe("moderateItem", () => {
  it("posts the action and gives back the item, or Meta's reason", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ id: "i1", moderation: { hidden: true } }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await moderateItem("i 1", "hide")).toEqual({ id: "i1", moderation: { hidden: true } });
    const [url, init] = call(fetch);
    expect(url).toBe(`${apiUrl}/v1/inbox-items/i%201/moderate`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ action: "hide" });

    const refused = new Response(JSON.stringify({ error: "meta_denied", message: "Meta did not allow it." }), { status: 422 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(refused));
    expect(await moderateItem("i1", "delete")).toEqual({ code: "meta_denied", message: "Meta did not allow it." });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("{}", { status: 403 })));
    expect(await moderateItem("i1", "delete")).toBe("error");
  });

  it("takes back a YouTube reply with its id, and holds a YouTube comment", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ id: "i1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await moderateItem("i1", "delete_reply", "r1");
    expect(JSON.parse(String(call(fetch)[1].body))).toEqual({ action: "delete_reply", reply_id: "r1" });
    const hold = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ id: "i1" }), { status: 200 }));
    vi.stubGlobal("fetch", hold);
    await moderateItem("i1", "hold");
    expect(JSON.parse(String(call(hold)[1].body))).toEqual({ action: "hold" });
  });
});

describe("belowPost", () => {
  const at = (uri: string, url: string | null, text = "") => ({ uri, url, author: { id: "a", handle: null, name: null, avatar_url: null }, text, created_at: null, attachments: [] });
  const root = at("181", "https://www.threads.com/@me/post/A", "Launch day");
  const echo = at("182", "https://www.threads.com/@them/post/B", "Launch day");
  const parent = at("183", "https://www.threads.com/@me/post/C");

  it("drops the post the reader draws above, by id or link, and keeps a comment with the same words", () => {
    expect(belowPost([root, echo, parent], { remote_id: "181", url: null })).toEqual([echo, parent]);
    expect(belowPost([root, echo, parent], { remote_id: null, url: "https://www.threads.com/@me/post/A" })).toEqual([echo, parent]);
  });

  it("keeps every post when there is no post card", () => {
    expect(belowPost([root, parent], null)).toEqual([root, parent]);
    expect(belowPost([root, parent], { remote_id: null, url: null })).toEqual([root, parent]);
  });
});
describe("a comment's reply thread", () => {
  const c = (id: string, parent: string | null, at: string, extra: Partial<Item> = {}) =>
    ({ id, remote_id: id, parent_remote_id: parent, root_remote_id: "post", social_account_id: "a", platform: "threads", kind: "comment", received_at: at, ...extra }) as unknown as Item;
  const top = c("c1", "post", "2026-12-01T10:00:00Z");
  const r1 = c("r1", "c1", "2026-12-01T10:05:00Z");
  const r2 = c("r2", "r1", "2026-12-01T10:06:00Z");
  const r3 = c("r3", "c1", "2026-12-01T10:02:00Z");
  const lost = c("r4", "gone", "2026-12-01T10:09:00Z");

  it("nests each reply under the one it answers, oldest first, and keeps one whose parent is missing", () => {
    expect(replyTree(top, [r2, r1, r3, lost]).map((n) => [n.item.id, n.depth])).toEqual([["c1", 0], ["r3", 1], ["r1", 1], ["r2", 2], ["r4", 1]]);
    expect(replyTree(top, [])).toEqual([{ item: top, depth: 0 }]);
  });

  it("finds the rows under a comment at any depth, on its account only", () => {
    const other = c("x1", "c1", "2026-12-01T10:01:00Z", { social_account_id: "b" });
    expect(repliesUnder(top, [top, r2, r1, r3, other, c("s1", "post", "2026-12-01T10:03:00Z")]).map((i) => i.id).sort()).toEqual(["r1", "r2", "r3"]);
  });

  it("tells a comment from a reply", () => {
    expect(isTopComment(top)).toBe(true);
    expect(isTopComment(r1)).toBe(false);
    expect(isTopComment(c("y1", null, "", { platform: "youtube", remote_id: "Ug1" }))).toBe(true);
    expect(isTopComment(c("y2", "Ug1", "", { platform: "youtube", remote_id: "Ug1.r2" }))).toBe(false);
    expect(isTopComment(c("d1", null, "", { kind: "dm" }))).toBe(false);
  });

  it("sends to the picked reply, or to the comment where the network can't answer a reply", () => {
    expect(replyTarget(top, top)).toEqual({ to: top, note: null });
    expect(replyTarget(top, r2)).toEqual({ to: r2, note: null });
    const li = c("l1", "post", "", { platform: "linkedin" });
    expect(replyTarget(li, c("l2", "l1", "", { platform: "linkedin" })).to).toBe(li);
    const yt = c("Ug1", null, "", { platform: "youtube" });
    expect(replyTarget(yt, r1)).toEqual({ to: r1, note: "YouTube adds it to the comment's thread." });
  });
});

describe("limitNote", () => {
  it("names the network and its limit, with what is special about it", () => {
    expect(limitNote("threads", false)).toContain("500");
    expect(limitNote("threads", false)).toContain("emoji");
    expect(limitNote("x", false)).toContain("A link counts as 23 characters.");
    expect(limitNote("bluesky", false)).toContain("up to 4 pictures");
    expect(limitNote("bluesky", true)).not.toContain("pictures");
  });
});

describe("initialColour", () => {
  const person = (id: string | null, handle: string | null = null, name: string | null = null) => ({ id: id as string, handle, name });
  it("gives one person the same colour every time and different people mostly different ones", () => {
    expect(initialColour(person("fb-1"))).toBe(initialColour(person("fb-1")));
    const colours = new Set(["a", "bb", "ccc", "dddd", "eeeee", "ffffff", "g1", "h22"].map((id) => initialColour(person(id))));
    expect(colours.size).toBeGreaterThan(5);
  });
  it("is a dark hsl colour for white text, and falls back to the handle, then the name", () => {
    expect(initialColour(person("x"))).toMatch(/^hsl\(\d{1,3} 42% 40%\)$/);
    expect(initialColour(person("", "alice"))).toBe(initialColour(person("alice")));
    expect(initialColour(person("", null, "Alice"))).toBe(initialColour(person("Alice")));
    expect(initialColour(person("", null, null))).toBe(initialColour(person("?")));
  });
});

describe("reactNote", () => {
  it("says why a chat Facebook made from a comment has no reaction bar, and says nothing elsewhere", () => {
    expect(reactNote({ can_react: false, react_blocked: "comment_chat" })).toBe("You can react once they message you.");
    // A DM that takes a reaction, a comment, and an older brain that sends neither field.
    expect(reactNote({ can_react: true, react_blocked: null })).toBeNull();
    expect(reactNote({ can_react: false })).toBeNull();
    expect(reactNote({})).toBeNull();
  });
});
