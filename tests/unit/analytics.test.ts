import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsCsv, compact, engagement, getAnalytics, getBestTimes, hasStats, nextSlot, parseRange, postTotals, rangeDates, refreshMetrics, slotName, statWords } from "@/lib/analytics";
import { toZoneInput } from "@/lib/posts";
import { apiUrl } from "@/lib/waitlist";

afterEach(() => vi.unstubAllGlobals());
const m = (likes: number | null, comments: number | null, shares: number | null, views: number | null) => ({ likes, comments, shares, views, fetched_at: "2026-11-10T10:00:00Z" });
const post = (...metrics: (ReturnType<typeof m> | null)[]) => ({ targets: metrics.map((x) => ({ metrics: x })) }) as unknown as Parameters<typeof postTotals>[0][number];

describe("numbers", () => {
  it("shortens large numbers", () => {
    expect(compact(0)).toBe("0");
    expect(compact(999)).toBe("999");
    expect(compact(1234)).toBe("1.2K");
    expect(compact(15_000)).toBe("15K");
    expect(compact(2_500_000)).toBe("2.5M");
  });

  it("sums the accounts' numbers and keeps null where no network gives one", () => {
    expect(postTotals([post(null), { targets: [] }])).toBeNull();
    expect(postTotals([post(m(3, 1, 2, null)), post(m(4, 0, null, null), null)])).toEqual({ likes: 7, comments: 1, shares: 2, views: null });
    expect(postTotals([post(m(1, 1, null, 900))])).toEqual({ likes: 1, comments: 1, shares: null, views: 900 });
  });

  it("words only the numbers a network gives", () => {
    expect(statWords({ likes: 1200, comments: 1, shares: null, views: 0 })).toBe("1.2K likes, 1 comment, 0 views");
    expect(statWords({ likes: 5, comments: 2, shares: 9, views: 9 }, ["likes", "comments"])).toBe("5 likes, 2 comments");
    expect(statWords({ likes: null, comments: null, shares: null, views: null })).toBe("");
    expect(engagement({ likes: 5, comments: null, shares: 2, views: 100 })).toBe(7);
  });

  it("knows which networks have stats", () => {
    expect(["bluesky", "facebook", "instagram", "mastodon", "pinterest", "threads", "youtube"].every(hasStats)).toBe(true);
    expect(["linkedin", "x", "tiktok"].some(hasStats)).toBe(false);
  });
});

describe("requests", () => {
  it("reads the range from the address, 30 days by default", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange(null)).toBe(30);
    expect(parseRange("365")).toBe(30);
    expect(rangeDates(7, Date.parse("2026-11-10T12:00:00Z"))).toEqual({ from: "2026-11-04", to: "2026-11-10" });
  });

  it("asks brain for the set and the dates, and refreshes one post", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: "refreshed_recently" }), { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    await getAnalytics("s1", 30, Date.parse("2026-11-10T12:00:00Z"));
    await getAnalytics("", 7, Date.parse("2026-11-10T12:00:00Z"));
    expect(await refreshMetrics("p 1")).toBe("refreshed_recently");
    const calls = fetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map((c) => c[0].replace(apiUrl, ""))).toEqual([
      "/v1/analytics?social_set_id=s1&from=2026-10-12&to=2026-11-10",
      "/v1/analytics?from=2026-11-04&to=2026-11-10",
      "/v1/posts/p%201/metrics/refresh",
    ]);
    expect(calls[2]![1].method).toBe("POST");
  });

  it("narrows to one label when asked", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await getAnalytics("s1", 7, Date.parse("2026-11-10T12:00:00Z"), "l 1");
    const calls = fetch.mock.calls as unknown as [string][];
    expect(calls[0]![0].replace(apiUrl, "")).toBe("/v1/analytics?social_set_id=s1&label_id=l+1&from=2026-11-04&to=2026-11-10");
  });
});

describe("nextSlot", () => {
  // Wed 2026-12-02 12:00 UTC.
  const now = Date.UTC(2026, 11, 2, 12, 0);
  it("is today when the hour is still ahead in the zone, else next week", () => {
    expect(nextSlot(3, 15, "UTC", now)).toBe("2026-12-02T15:00:00.000Z");
    expect(nextSlot(3, 12, "UTC", now)).toBe("2026-12-09T12:00:00.000Z");
  });
  it("reads the weekday and hour in the zone, not UTC", () => {
    // Tuesday 08:00 in Tokyo (UTC+9) is Monday 23:00 UTC.
    expect(nextSlot(2, 8, "Asia/Tokyo", now)).toBe("2026-12-07T23:00:00.000Z");
  });
});

describe("nextSlot edges", () => {
  it("keeps 5 minutes of lead, measured from the moment it is asked", () => {
    expect(nextSlot(3, 12, "UTC", Date.UTC(2026, 11, 2, 11, 54))).toBe("2026-12-02T12:00:00.000Z");
    expect(nextSlot(3, 12, "UTC", Date.UTC(2026, 11, 2, 11, 55))).toBe("2026-12-02T12:00:00.000Z");
    expect(nextSlot(3, 12, "UTC", Date.UTC(2026, 11, 2, 11, 56))).toBe("2026-12-09T12:00:00.000Z");
  });
  it("moves an hour the clocks skip to the first one after the gap", () => {
    // Berlin, Sunday 28 March 2027: 02:00 does not exist, 03:00 CEST is 01:00 UTC.
    const iso = nextSlot(7, 2, "Europe/Berlin", Date.UTC(2027, 2, 25, 12))!;
    expect(iso).toBe("2027-03-28T01:00:00.000Z");
    expect(toZoneInput(iso, "Europe/Berlin").slice(11)).toBe("03:00");
  });
  it("takes the first of an hour the clocks repeat", () => {
    // Berlin, Sunday 31 October 2027: 02:00 happens twice; the first is CEST, 00:00 UTC.
    const iso = nextSlot(7, 2, "Europe/Berlin", Date.UTC(2027, 9, 28, 12))!;
    expect(iso).toBe("2027-10-31T00:00:00.000Z");
    expect(toZoneInput(iso, "Europe/Berlin").slice(11)).toBe("02:00");
  });
  it("finds the day in zones far ahead of UTC", () => {
    // 20:00 UTC on Wed 2 Dec is Thu 3 Dec 09:00 in Auckland (UTC+13): Thursday 18:00 there is 05:00 UTC the same day.
    expect(nextSlot(4, 18, "Pacific/Auckland", Date.UTC(2026, 11, 2, 20))).toBe("2026-12-03T05:00:00.000Z");
  });
});

describe("best times", () => {
  it("asks for one network in the picker's zone and set", async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ posts: 0, suggestions: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await getBestTimes("facebook", "Asia/Dhaka", "set-1");
    const calls = fetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]![0].replace(apiUrl, "")).toBe("/v1/analytics/best-times?platform=facebook&tz=Asia%2FDhaka&social_set_id=set-1");
    await getBestTimes("facebook", "UTC", "", undefined, true);
    expect(calls[1]![0].replace(apiUrl, "")).toBe("/v1/analytics/best-times?platform=facebook&tz=UTC&grid=true");
  });
  it("names a slot", () => {
    expect(slotName({ weekday: 2, hour: 9, posts: 3, median: 4 })).toBe("Tuesday 9 AM");
    expect(slotName({ weekday: 7, hour: 18, posts: 3, median: 4 })).toBe("Sunday 6 PM");
  });
});

describe("analyticsCsv", () => {
  it("writes the days, networks and top posts as three blocks, with empty cells for what a network does not give", () => {
    const zero = { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 };
    const top = { body: " Launch, day \"one\" ", platform: "bluesky", published_at: "2026-11-08T08:00:00Z", targets: [{ remote_url: "https://bsky.app/p/1", metrics: m(12, 3, null, null) }] };
    const unread = { body: "=SUM(A1)", platform: "linkedin", published_at: null, targets: [{ remote_url: null, metrics: null }] };
    const csv = analyticsCsv({
      supported: ["bluesky"],
      totals: { ...zero, posts: 2 },
      by_day: [{ date: "2026-11-08", posts: 2, likes: 12, comments: 3, shares: null, views: null }],
      by_platform: [
        { platform: "bluesky", posts: 1, likes: 12, comments: 3, shares: null, views: null, supported: true },
        { platform: "linkedin", ...zero, posts: 1, supported: false },
      ],
      top_posts: [top, unread],
    } as unknown as Parameters<typeof analyticsCsv>[0]);
    expect(csv.split("\r\n")).toEqual([
      "date,posts,likes,comments,shares,views",
      "2026-11-08,2,12,3,,",
      "",
      "network,posts,likes,comments,shares,views",
      "bluesky,1,12,3,,",
      "linkedin,1,,,,",
      "",
      "top_post,network,published_at,url,likes,comments,shares,views",
      '"Launch, day ""one""",bluesky,2026-11-08T08:00:00Z,https://bsky.app/p/1,12,3,,',
      // A cell a spreadsheet would run as a formula is quoted off.
      "'=SUM(A1),linkedin,,,,,,",
      "",
    ]);
  });
});
