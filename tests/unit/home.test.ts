import { describe, expect, it } from "vitest";
import type { Analytics } from "@/lib/analytics";
import type { Connection } from "@/lib/connections";
import type { Post } from "@/lib/posts";
import {
  accountHealth,
  bestPost,
  changeWords,
  firstImage,
  groupUpcoming,
  needsMe,
  periodChange,
  trendOf,
  trendSummary,
  type NeedsInput,
} from "@/lib/home";

const NOW = Date.parse("2026-11-10T12:00:00Z");
const nums = (likes: number | null, comments: number | null, shares: number | null) => ({ likes, comments, shares, views: null });
const day = (date: string, posts: number, likes: number, comments = 0, shares = 0) => ({ date, posts, ...nums(likes, comments, shares) });
const report = (by_day: ReturnType<typeof day>[], totals?: { posts: number; likes: number | null; comments: number | null; shares: number | null }): Analytics => ({
  supported: ["bluesky", "facebook", "instagram", "youtube"],
  totals: { ...nums(totals?.likes ?? 0, totals?.comments ?? 0, totals?.shares ?? 0), posts: totals?.posts ?? 0 },
  by_platform: [],
  by_day,
  top_posts: [],
});

describe("period change", () => {
  it("is the percent against the previous period, rounded", () => {
    expect(periodChange(125, 100)).toEqual({ kind: "up", percent: 25 });
    expect(periodChange(90, 100)).toEqual({ kind: "down", percent: 10 });
    expect(periodChange(2, 3)).toEqual({ kind: "down", percent: 33 });
    expect(periodChange(400, 100)).toEqual({ kind: "up", percent: 300 });
    expect(periodChange(100, 100)).toEqual({ kind: "same", percent: 0 });
  });

  it("has no percent when the previous period had nothing", () => {
    expect(periodChange(5, 0)).toEqual({ kind: "new", percent: 0 });
    expect(periodChange(0, 0)).toEqual({ kind: "same", percent: 0 });
    // Everything gone is a full drop, not a missing number.
    expect(periodChange(0, 8)).toEqual({ kind: "down", percent: 100 });
  });

  it("counts a change that rounds to nothing as no change", () => {
    expect(periodChange(1001, 1000)).toEqual({ kind: "same", percent: 0 });
  });

  it("words the change against the days it compares with", () => {
    expect(changeWords(periodChange(125, 100), 7)).toBe("Up 25% on the previous 7 days");
    expect(changeWords(periodChange(90, 100), 30)).toBe("Down 10% on the previous 30 days");
    expect(changeWords(periodChange(100, 100), 7)).toBe("Same as the previous 7 days");
    expect(changeWords(periodChange(5, 0), 7)).toBe("Nothing in the previous 7 days to compare with");
    expect(changeWords(periodChange(0, 0), 7)).toBe("Same as the previous 7 days");
    expect(changeWords(null, 7)).toBe("");
  });
});

describe("the trend", () => {
  it("has one entry per day of the range, ending today, zero for a day brain sent nothing for", () => {
    const t = trendOf(report([day("2026-11-08", 1, 10, 2, 1), day("2026-11-10", 2, 5)]), 7, NOW);
    expect(t.days.map((d) => d.date)).toEqual(["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10"]);
    expect(t.days.map((d) => d.engagement)).toEqual([0, 0, 0, 0, 13, 0, 5]);
    expect(t.days.map((d) => d.posts)).toEqual([0, 0, 0, 0, 1, 0, 2]);
  });

  it("takes the totals from brain, and counts a number a network does not give as 0", () => {
    const t = trendOf(report([day("2026-11-10", 1, 4)], { posts: 3, likes: 1200, comments: null, shares: 7 }), 7, NOW);
    expect(t.engagement).toBe(1207);
    expect(t.posts).toBe(3);
    const nothing = trendOf(report([{ date: "2026-11-10", posts: 1, ...nums(null, null, null) }]), 7, NOW);
    expect(nothing.days.at(-1)!.engagement).toBe(0);
  });

  it("falls back to the days when brain sends no totals", () => {
    const r = { by_day: [day("2026-11-09", 1, 3), day("2026-11-10", 2, 4, 1)] } as unknown as Analytics;
    const t = trendOf(r, 7, NOW);
    expect(t.engagement).toBe(8);
    expect(t.posts).toBe(3);
  });

  it("reads anything that is not a report (a failure, an empty list, nothing) as an empty period", () => {
    for (const bad of [null, undefined, [], "failed", {}]) {
      const t = trendOf(bad, 30, NOW);
      expect(t.days).toHaveLength(30);
      expect(t.engagement).toBe(0);
      expect(t.posts).toBe(0);
    }
  });

  it("ignores days outside the range", () => {
    const t = trendOf(report([day("2026-10-01", 9, 900), day("2026-11-10", 1, 1)]), 7, NOW);
    expect(t.days.reduce((n, d) => n + d.engagement, 0)).toBe(1);
  });

  it("says the numbers in words for a screen reader", () => {
    const now = trendOf(report([], { posts: 3, likes: 1234, comments: 0, shares: 0 }), 7, NOW);
    const before = trendOf(report([], { posts: 2, likes: 1000, comments: 0, shares: 0 }), 7, NOW);
    expect(trendSummary(now, before, 7)).toBe("Engagement 1.2K in the last 7 days, up 23% on the previous 7 days. 3 posts published, up 50%.");
    expect(trendSummary(now, null, 7)).toBe("Engagement 1.2K in the last 7 days. 3 posts published.");
    expect(trendSummary(trendOf(null, 7, NOW), trendOf(null, 7, NOW), 7)).toBe("Engagement 0 in the last 7 days, same as the previous 7 days. 0 posts published, same as before.");
  });
});

const post = (id: string, scheduled_at: string, zone = "Europe/Berlin", extra: Partial<Post> = {}) =>
  ({ id, number: 1, social_set_id: zone, platform: "bluesky", body: id, media: [], scheduled_at, status: "scheduled", ...extra }) as unknown as Post;

describe("going out next", () => {
  const zoneOf = (p: Post) => p.social_set_id;
  const rowsOf = (...posts: Post[]) => posts.map((p) => [p]);

  it("groups the posts under Today, Tomorrow and the weekday, in the order they go out", () => {
    const { groups, shown, hidden } = groupUpcoming(
      rowsOf(post("a", "2026-11-10T15:00:00Z"), post("b", "2026-11-10T17:00:00Z"), post("c", "2026-11-11T08:00:00Z"), post("d", "2026-11-13T08:00:00Z")),
      NOW,
      zoneOf,
      8,
    );
    expect(groups.map((g) => g.label.split(",")[0])).toEqual(["Today", "Tomorrow", "Fri"]);
    expect(groups.map((g) => g.rows.map((r) => r[0]!.id))).toEqual([["a", "b"], ["c"], ["d"]]);
    expect(shown).toBe(4);
    expect(hidden).toBe(0);
  });

  it("stops at the cap and says how many are left for the calendar", () => {
    const many = Array.from({ length: 11 }, (_, i) => post(`p${i}`, `2026-11-${String(11 + (i % 3)).padStart(2, "0")}T0${i % 9}:00:00Z`));
    const sorted = [...many].sort((x, y) => Date.parse(x.scheduled_at!) - Date.parse(y.scheduled_at!));
    const r = groupUpcoming(rowsOf(...sorted), NOW, zoneOf, 8);
    expect(r.shown).toBe(8);
    expect(r.hidden).toBe(3);
    expect(r.groups.flatMap((g) => g.rows)).toHaveLength(8);
    // The first eight to go out, not any eight.
    expect(r.groups.flatMap((g) => g.rows.map((x) => x[0]!.id))).toEqual(sorted.slice(0, 8).map((p) => p.id));
  });

  it("puts an overdue post under Today", () => {
    const { groups } = groupUpcoming(rowsOf(post("late", "2026-11-09T08:00:00Z")), NOW, zoneOf, 8);
    expect(groups.map((g) => g.label)).toEqual(["Today"]);
  });

  it("gives each post the day of its own set's zone, and puts the days in day order", () => {
    // 20:30 on the 10th in Berlin, 01:30 on the 11th in Dhaka (tomorrow there), 14:30 on the 10th in New York (today there).
    const dhaka = post("dhaka", "2026-11-10T19:30:00Z", "Asia/Dhaka");
    const ny = post("ny", "2026-11-10T19:30:00Z", "America/New_York");
    const { groups } = groupUpcoming(rowsOf(dhaka, ny), NOW, zoneOf, 8);
    expect(groups.map((g) => g.label)).toEqual(["Today", "Tomorrow"]);
    expect(groups.map((g) => g.rows[0]![0]!.id)).toEqual(["ny", "dhaka"]);
  });

  it("is empty with no posts", () => {
    expect(groupUpcoming([], NOW, zoneOf, 8)).toEqual({ groups: [], shown: 0, hidden: 0 });
  });
});

describe("a post's first picture", () => {
  it("is the first image link of the post, through brain's image proxy", () => {
    const p = post("x", "2026-11-10T15:00:00Z", "d", { media: ["https://cdn.example.com/clip.mp4", "https://cdn.example.com/a.jpg", "https://cdn.example.com/b.png"] });
    const src = firstImage(p)!;
    expect(src).toContain("/v1/public/image?url=");
    expect(decodeURIComponent(src)).toContain("https://cdn.example.com/a.jpg");
  });

  it("is none for a post with no media, only a video, or a link that is not safe to load", () => {
    expect(firstImage(post("n", "2026-11-10T15:00:00Z"))).toBeNull();
    expect(firstImage(post("v", "2026-11-10T15:00:00Z", "d", { media: ["https://cdn.example.com/clip.mp4"] }))).toBeNull();
    expect(firstImage(post("h", "2026-11-10T15:00:00Z", "d", { media: ["http://cdn.example.com/a.jpg", "not a link"] }))).toBeNull();
  });
});

describe("what needs me", () => {
  const none: NeedsInput = { failed: [], approvals: 0, dms: 0, comments: 0, tasks: { overdue: 0, dueToday: 0 }, reconnect: 0, invitations: 0 };

  it("has no rows when nothing is waiting", () => {
    expect(needsMe(none)).toEqual([]);
  });

  it("has only the rows with a count above zero, each linking to the page where it is dealt with", () => {
    const rows = needsMe({
      failed: [{ platform: "tiktok", count: 3, error: "TikTok refused the video", ref: "f1" }],
      approvals: 2,
      dms: 1,
      comments: 7,
      tasks: { overdue: 2, dueToday: 1 },
      reconnect: 2,
      invitations: 1,
    });
    expect(rows.map((r) => [r.text, r.href])).toEqual([
      ["3 posts failed on TikTok", "/posts?status=failed&network=tiktok"],
      ["2 posts need approval", "/posts?approval=pending"],
      ["1 open message", "/inbox"],
      ["7 open comments", "/comments"],
      ["2 tasks overdue", "/tasks?due=overdue"],
      ["1 task due today", "/tasks?due=today"],
      ["2 accounts need reconnecting", "/connections"],
      ["1 pending invitation", "/team#invitations-heading"],
    ]);
    expect(rows.map((r) => r.count)).toEqual([3, 2, 1, 7, 2, 1, 2, 1]);
  });

  it("drops zero rows and unknown (null) counts", () => {
    const rows = needsMe({ ...none, dms: null, comments: 4, tasks: null, approvals: 0, reconnect: 1 });
    expect(rows.map((r) => r.text)).toEqual(["4 open comments", "1 account needs reconnecting"]);
  });

  it("links one failed post straight to it, and gives the reason", () => {
    const [row] = needsMe({ ...none, failed: [{ platform: "bluesky", count: 1, error: "Bluesky refused the image", ref: "p-fail" }] });
    expect(row).toMatchObject({ text: "1 post failed on Bluesky", href: "/posts/p-fail", detail: "Bluesky refused the image" });
  });

  it("says the network gave no reason when it gave none", () => {
    const [row] = needsMe({ ...none, failed: [{ platform: "bluesky", count: 2, error: null, ref: "p" }] });
    expect(row!.detail).toBe("The network gave no reason.");
  });

  it("keeps one row per network and reason", () => {
    const rows = needsMe({
      ...none,
      failed: [
        { platform: "tiktok", count: 3, error: "TikTok refused the video", ref: "f1" },
        { platform: "bluesky", count: 1, error: "Bluesky refused the image", ref: "f4" },
      ],
    });
    expect(rows.map((r) => r.id)).toEqual(["failed tiktok TikTok refused the video", "failed bluesky Bluesky refused the image"]);
  });

  it("tells a broken or negative count from a real one", () => {
    expect(needsMe({ ...none, dms: -3, comments: Number.NaN, approvals: 2.7 }).map((r) => r.text)).toEqual(["2 posts need approval"]);
  });
});

describe("best post of the week", () => {
  const withMetrics = (id: string, likes: number, comments = 0, shares = 0, platform = "bluesky") =>
    ({
      id,
      number: 1,
      platform,
      body: id,
      media: [],
      targets: [{ metrics: { likes, comments, shares, views: 9999, fetched_at: "2026-11-10T10:00:00Z" } }],
    }) as unknown as Post;

  it("is the post with the most likes, comments and shares together", () => {
    const best = bestPost([withMetrics("small", 10), withMetrics("big", 50, 5, 5, "instagram"), withMetrics("mid", 40)]);
    expect(best?.post.id).toBe("big");
    expect(best?.engagement).toBe(60);
    // Views do not count: a post with many views and no reactions is not the best.
    expect(bestPost([withMetrics("quiet", 0), withMetrics("loud", 1)])?.post.id).toBe("loud");
  });

  it("sums the accounts of a post", () => {
    const two = { ...withMetrics("two", 5), targets: [{ metrics: { likes: 5, comments: 0, shares: 0, views: null, fetched_at: "" } }, { metrics: { likes: 30, comments: 0, shares: 0, views: null, fetched_at: "" } }] } as unknown as Post;
    expect(bestPost([withMetrics("one", 20), two])?.engagement).toBe(35);
  });

  it("is the first of two posts that tie", () => {
    expect(bestPost([withMetrics("first", 5), withMetrics("second", 5)])?.post.id).toBe("first");
  });

  it("is none when no post has numbers, or all of them are zero", () => {
    expect(bestPost([])).toBeNull();
    expect(bestPost([{ id: "n", targets: [] } as unknown as Post])).toBeNull();
    expect(bestPost([withMetrics("zero", 0)])).toBeNull();
    expect(bestPost(undefined as unknown as Post[])).toBeNull();
  });
});

describe("account health", () => {
  const acct = (id: string, extra: Partial<Connection> = {}) =>
    ({ id, provider: "bluesky", external_id: id, handle: null, display_name: `Name ${id}`, avatar_url: null, token_expires_at: null, set_ids: ["d"], created_at: "2026-10-01T10:00:00Z", status: "ok", ...extra }) as unknown as Connection;

  it("has a state for each account, the ones needing a person first", () => {
    const list = accountHealth(
      [acct("a"), acct("b", { status: "reconnect" }), acct("c", { status: "expiring", token_expires_at: "2026-11-20T10:00:00Z" }), acct("d", { reconnect: true, status: undefined })],
      "",
    );
    expect(list.map((h) => [h.connection.id, h.state])).toEqual([["b", "reconnect"], ["d", "reconnect"], ["c", "expiring"], ["a", "ok"]]);
    expect(list.map((h) => h.problem)).toEqual([true, true, true, false]);
  });

  it("keeps the connected order among accounts of the same state", () => {
    expect(accountHealth([acct("z"), acct("a"), acct("m")], "").map((h) => h.connection.id)).toEqual(["z", "a", "m"]);
  });

  it("is only the picked set's accounts, every one for the default set", () => {
    const list = [acct("in", { set_ids: ["d", "s2"] }), acct("out", { set_ids: ["d"] })];
    expect(accountHealth(list, "s2").map((h) => h.connection.id)).toEqual(["in"]);
    expect(accountHealth(list, "").map((h) => h.connection.id)).toEqual(["in", "out"]);
  });

  it("words each state", () => {
    const [bad, soon, fine] = accountHealth([acct("a"), acct("b", { status: "reconnect" }), acct("c", { status: "expiring", token_expires_at: "2026-11-20T10:00:00Z" })], "");
    expect(bad!.text).toBe("Needs reconnecting");
    expect(soon!.text).toMatch(/^Stops working on /);
    expect(fine!.text).toBe("Connected");
  });
});
