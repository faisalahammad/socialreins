import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsCsv, clickWords, hasClicks } from "@/lib/analytics";
import { httpAddress, isShortCode, isVisit, resolveShortLink, shortLinkPage } from "@/lib/short-link-redirect";
import { shortCodeIn } from "@/lib/admin";
import { commentOut, shortened, shortLinksOut, shortLinkText, textMeasured, textOut } from "@/lib/short-links";
import { forgetWalls } from "@/lib/wall-address";
import { proxy } from "@/proxy";

// Error tracking is read from brain at run time (tests/unit/proxy-error-tracking.test.ts); here it is off, so the calls counted below are the short link's.
vi.mock("@/lib/error-tracking-runtime", () => ({ runtimeBrowserDsn: async () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("isShortCode, as brain makes a code", () => {
  it("takes 7 characters of the alphabet with a capital", () => {
    expect(isShortCode("Ab3dEf9")).toBe(true);
    expect(isShortCode("ABCDEFG")).toBe(true);
    expect(isShortCode("abcdefG")).toBe(true);
  });
  it("is never a link in bio handle: lower case alone is no code", () => {
    expect(isShortCode("acmecaf")).toBe(false);
    expect(isShortCode("2345678")).toBe(false);
  });
  it("refuses another length and the look-alikes brain leaves out", () => {
    expect(isShortCode("Ab3dEf")).toBe(false);
    expect(isShortCode("Ab3dEf9x")).toBe(false);
    for (const c of ["0", "O", "o", "1", "I", "i", "l", "-", "_", "é"]) expect(isShortCode(`Ab3dE${c}9`), c).toBe(false);
    expect(isShortCode("")).toBe(false);
  });
});

describe("isVisit", () => {
  const h = (init: Record<string, string> = {}) => new Headers(init);
  it("is a plain GET", () => {
    expect(isVisit("GET", h({ "user-agent": "Mozilla/5.0" }))).toBe(true);
  });
  it("is not a HEAD, a prefetch or a router request", () => {
    expect(isVisit("HEAD", h())).toBe(false);
    expect(isVisit("GET", h({ "sec-purpose": "prefetch;prerender" }))).toBe(false);
    expect(isVisit("GET", h({ purpose: "prefetch" }))).toBe(false);
    expect(isVisit("GET", h({ "x-moz": "prefetch" }))).toBe(false);
    expect(isVisit("GET", h({ "x-purpose": "preview" }))).toBe(false);
    expect(isVisit("GET", h({ "next-router-prefetch": "1" }))).toBe(false);
    expect(isVisit("GET", h({ rsc: "1" }))).toBe(false);
  });
});

describe("resolveShortLink", () => {
  it("asks brain's public route with the visitor's user agent and the web key, never kept", async () => {
    vi.stubEnv("WEB_SERVER_KEY", "k".repeat(32));
    const get = vi.fn(async () => Response.json({ url: "https://example.com/a?utm_source=x" }));
    expect(await resolveShortLink("Ab3dEf9", "http://brain", "Mozilla/5.0", get as unknown as typeof fetch)).toEqual({ to: "https://example.com/a?utm_source=x" });
    const [url, init] = get.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("http://brain/v1/public/short-links/Ab3dEf9");
    expect(init.cache).toBe("no-store");
    expect(init.headers).toEqual({ "x-web-key": "k".repeat(32), "x-visitor-user-agent": "Mozilla/5.0" });
  });
  it("leaves the user agent out for a request that must not be counted", async () => {
    const get = vi.fn(async () => Response.json({ url: "https://example.com/" }));
    await resolveShortLink("Ab3dEf9", "http://brain", null, get as unknown as typeof fetch);
    expect((get.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers).toEqual({});
  });
  it("tells none, gone and an answer it cannot act on apart", async () => {
    const answer = (res: () => Response | Promise<Response>) => resolveShortLink("Ab3dEf9", "http://brain", null, vi.fn(async () => res()) as unknown as typeof fetch);
    expect(await answer(() => Response.json({ error: "not_found" }, { status: 404 }))).toBe("none");
    expect(await answer(() => Response.json({ error: "gone" }, { status: 410 }))).toBe("gone");
    expect(await answer(() => Response.json({ error: "rate_limited" }, { status: 429 }))).toBe("error");
    expect(await answer(() => new Response("oops", { status: 500 }))).toBe("error");
    expect(await answer(() => Promise.reject(new Error("down")))).toBe("error");
    expect(await answer(() => new Response("not json"))).toBe("error");
    // Only an http or https address is ever a destination.
    expect(await answer(() => Response.json({ url: "javascript:alert(1)" }))).toBe("error");
    expect(await answer(() => Response.json({ url: "/login" }))).toBe("error");
    expect(await answer(() => Response.json({}))).toBe("error");
  });
  it("reads an address as a browser would", () => {
    expect(httpAddress("https://example.com/a b")).toBe("https://example.com/a%20b");
    expect(httpAddress("http://example.com")).toBe("http://example.com/");
    expect(httpAddress("ftp://example.com/")).toBeNull();
    expect(httpAddress("data:text/html,hi")).toBeNull();
    expect(httpAddress("nonsense")).toBeNull();
  });
  it("has a page for a link that is gone and one for a link that could not be read", () => {
    expect(shortLinkPage("gone")).toMatchObject({ status: 410 });
    expect(shortLinkPage("gone").html).toContain("<h1>This link was switched off</h1>");
    expect(shortLinkPage("gone").html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(shortLinkPage("error")).toMatchObject({ status: 503 });
    expect(shortLinkPage("error").html).toContain('<html lang="en">');
  });
});

describe("proxy and /l/<code>", () => {
  const run = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) => proxy(new NextRequest(`http://localhost:3000${path}`, init));
  const urls = (get: ReturnType<typeof vi.fn>) => get.mock.calls.map((c) => String((c as unknown[])[0]));
  const sentAgent = (get: ReturnType<typeof vi.fn>) => ((get.mock.calls[0] as unknown[])[1] as { headers: Record<string, string> }).headers["x-visitor-user-agent"];

  it("redirects a code with a 302 that is never kept or indexed, and hands brain the visitor's user agent", async () => {
    const get = vi.fn(async () => Response.json({ url: "https://example.com/landing?utm_source=x" }));
    vi.stubGlobal("fetch", get);
    const res = await run("/l/Ab3dEf9", { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" } });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://example.com/landing?utm_source=x");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(res.headers.get("Content-Security-Policy")).toMatch(/frame-ancestors 'none'/);
    expect(urls(get)).toEqual(["http://localhost:8080/v1/public/short-links/Ab3dEf9"]);
    expect(sentAgent(get)).toBe("Mozilla/5.0 (Macintosh)");
  });

  it("redirects a HEAD and a prefetch too, without the user agent, so brain counts nothing", async () => {
    const quiet: { method?: string; headers: Record<string, string> }[] = [{ method: "HEAD", headers: { "user-agent": "Mozilla/5.0" } }, { headers: { "user-agent": "Mozilla/5.0", "sec-purpose": "prefetch" } }];
    for (const init of quiet) {
      const get = vi.fn(async () => Response.json({ url: "https://example.com/" }));
      vi.stubGlobal("fetch", get);
      const res = await run("/l/Ab3dEf9", init);
      expect(res.status).toBe(302);
      expect(sentAgent(get)).toBeUndefined();
    }
  });

  it("answers a link that was switched off with a 410 page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "gone" }, { status: 410 })));
    const res = await run("/l/Ab3dEf9");
    expect(res.status).toBe(410);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(res.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(await res.text()).toContain("This link was switched off");
  });

  it("answers with an error page, never a redirect or the bio page, when brain cannot be asked", async () => {
    forgetWalls();
    const get = vi.fn(async () => Promise.reject(new Error("down")));
    vi.stubGlobal("fetch", get);
    const res = await run("/l/Ab3dEf9");
    expect(res.status).toBe(503);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).toContain("This link couldn't be opened");
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("falls back to the link in bio page, lower-cased, for a code brain does not know", async () => {
    forgetWalls();
    const get = vi.fn(async (url: string) => (url.includes("/short-links/") ? Response.json({ error: "not_found" }, { status: 404 }) : Response.json({ handle: "acmecaf", title: "Acme", bio: "", avatar_url: null, links: [] })));
    vi.stubGlobal("fetch", get);
    const res = await run("/l/AcmeCaf");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(urls(get)).toEqual(["http://localhost:8080/v1/public/short-links/AcmeCaf", "http://localhost:8080/v1/public/bio/acmecaf"]);
  });

  it("never asks about a short link for a handle: lower case, another length, or a character no code has", async () => {
    for (const handle of ["acmecaf", "acme-coffee", "ACME", "Acme-Co", "AcmeOil"]) {
      forgetWalls();
      const get = vi.fn(async () => Response.json({ handle: "x", title: "X", bio: "", avatar_url: null, links: [] }));
      vi.stubGlobal("fetch", get);
      const res = await run(`/l/${handle}`);
      expect(res.status, handle).toBe(200);
      expect(urls(get), handle).toEqual([`http://localhost:8080/v1/public/bio/${handle.toLowerCase()}`]);
    }
  });
});

describe("a post's short links setting", () => {
  it("is sent only when the switch was moved from where it started", () => {
    // A new post under a team with short links off or on: brain takes the team's.
    expect(shortLinksOut(false, false)).toBeUndefined();
    expect(shortLinksOut(true, true)).toBeUndefined();
    expect(shortLinksOut(true, false)).toBe(true);
    expect(shortLinksOut(false, true)).toBe(false);
  });
  it("shows a short link without its scheme", () => {
    expect(shortLinkText("https://socialreins.com/l/Ab3dEf9")).toBe("socialreins.com/l/Ab3dEf9");
  });
});

describe("the text with short links in it, before there are any codes", () => {
  const base = "https://sr.example";
  const short = (text: string) => shortened(text, "0000000", base);
  it("swaps each web link and leaves the punctuation around it", () => {
    expect(short("see https://example.com/a?x=1#top, (https://two.example/b) and http://three.example.")).toBe(`see ${base}/l/0000000, (${base}/l/0000000) and ${base}/l/0000000.`);
    expect(short("https://example.com/a https://example.com/b")).toBe(`${base}/l/0000000 ${base}/l/0000000`);
    expect(short("\u898b\u3066 https://example.com/b\u3002\u6b21")).toBe(`\u898b\u3066 ${base}/l/0000000\u3002\u6b21`);
  });
  it("leaves what brain leaves: short links, our own, one cut at its own bracket and one inside a word", () => {
    for (const text of ["https://bit.ly/x", "https://go.bit.ly/x", `${base}/l/Ab3dEf9`, "https://en.wikipedia.org/wiki/Foo_(bar)", "xhttps://example.com", "no link", `https://example.com/${"p".repeat(2100)}`]) expect(short(text), text).toBe(text);
  });
  const long = `${"a".repeat(250)} https://example.com/${"p".repeat(200)}`;
  it("is measured short where that fits, and only with the switch on", () => {
    expect(textMeasured("bluesky", long, true)).toMatch(/\/l\/0000000$/);
    expect(textMeasured("bluesky", long, false)).toBe(long);
    expect(textOut("bluesky", "see https://example.com/a", true)).toMatch(/\/l\/\u2022{7}$/);
  });
  it("stays as written where the short link does not fit", () => {
    const tight = `${"a".repeat(287)} https://e.co`;
    expect(textOut("bluesky", tight, true)).toBe(tight);
    const over = `${"a".repeat(400)} https://example.com/a`;
    expect(textOut("bluesky", over, true)).toBe(over);
  });
  it("measures a first comment by its own limit", () => {
    const comment = `${"a".repeat(1200)} https://example.com/${"p".repeat(200)}`;
    expect([...commentOut("linkedin", comment, true)].length).toBeLessThan(1250);
    expect(commentOut("linkedin", comment, false)).toBe(comment);
  });
});

describe("the short link an admin pastes", () => {
  it("is read as a whole link, without its scheme, or as the code", () => {
    for (const t of ["https://socialreins.com/l/Ab3dEf9", "socialreins.com/l/Ab3dEf9", " Ab3dEf9 ", "https://socialreins.com/l/Ab3dEf9?x=1"]) expect(shortCodeIn(t), t).toBe("Ab3dEf9");
    for (const t of ["", "Ab3dEf", "https://example.com/Ab3dEf9", "Ab3dEf9x"]) expect(shortCodeIn(t), t).toBeNull();
  });
});

describe("clicks in analytics", () => {
  const zero = { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 };
  const m = { likes: 12, comments: 3, shares: null, views: null, fetched_at: "2026-11-10T10:00:00Z" };
  const report = (clicks: boolean) =>
    ({
      supported: ["bluesky"],
      totals: { ...zero, posts: 3, ...(clicks && { clicks: 41 }) },
      by_day: [
        { date: "2026-11-08", posts: 2, likes: 12, comments: 3, shares: null, views: null, ...(clicks && { clicks: 41 }) },
        { date: "2026-11-09", ...zero, posts: 1, ...(clicks && { clicks: null }) },
      ],
      by_platform: [
        { platform: "bluesky", posts: 1, likes: 12, comments: 3, shares: null, views: null, supported: true, ...(clicks && { clicks: 40 }) },
        { platform: "linkedin", ...zero, posts: 1, supported: false, ...(clicks && { clicks: 1 }) },
        { platform: "x", ...zero, posts: 1, supported: false, ...(clicks && { clicks: null }) },
      ],
      top_posts: [
        { body: "Launch", platform: "bluesky", published_at: "2026-11-08T08:00:00Z", targets: [{ remote_url: "https://bsky.app/p/1", metrics: m }], ...(clicks && { clicks: 40 }) },
        { body: "Quiet", platform: "x", published_at: null, targets: [{ remote_url: null, metrics: null }], ...(clicks && { clicks: null }) },
      ],
    }) as unknown as Parameters<typeof analyticsCsv>[0];

  it("are there only when some number is one", () => {
    expect(hasClicks(report(false))).toBe(false);
    expect(hasClicks(report(true))).toBe(true);
    // null everywhere is a team whose posts have no short link.
    expect(hasClicks({ ...report(false), totals: { ...zero, clicks: null } } as unknown as Parameters<typeof hasClicks>[0])).toBe(false);
    // 0 is a count: a short link nobody opened yet.
    expect(hasClicks({ ...report(false), totals: { ...zero, clicks: 0 } } as unknown as Parameters<typeof hasClicks>[0])).toBe(true);
  });
  it("are worded like the other numbers", () => {
    expect(clickWords(1)).toBe("1 click");
    expect(clickWords(1500)).toBe("1.5K clicks");
    expect(clickWords(0)).toBe("0 clicks");
    expect(clickWords(null)).toBe("");
    expect(clickWords(undefined)).toBe("");
  });
  it("leave the CSV as it was for a team without short links", () => {
    expect(analyticsCsv(report(false)).split("\r\n")[0]).toBe("date,posts,likes,comments,shares,views");
    expect(analyticsCsv(report(false))).not.toContain("clicks");
  });
  it("end each CSV block in a clicks column, empty where no post has a short link", () => {
    expect(analyticsCsv(report(true)).split("\r\n")).toEqual([
      "date,posts,likes,comments,shares,views,clicks",
      "2026-11-08,2,12,3,,,41",
      "2026-11-09,1,0,0,0,0,",
      "",
      "network,posts,likes,comments,shares,views,clicks",
      "bluesky,1,12,3,,,40",
      // brain counts clicks itself, so a network without stats still has them.
      "linkedin,1,,,,,1",
      "x,1,,,,,",
      "",
      "top_post,network,published_at,url,likes,comments,shares,views,clicks",
      "Launch,bluesky,2026-11-08T08:00:00Z,https://bsky.app/p/1,12,3,,,40",
      "Quiet,x,,,,,,,",
      "",
    ]);
  });
});
