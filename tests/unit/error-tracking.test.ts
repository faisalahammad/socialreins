import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { brainErrorTracking, dsnOf, ignoredErrors, ingestOrigin, pickDsn, plainUrl, redactPath, scrubEvent, sentryOptions } from "@/lib/error-tracking";

const ev = (e: object) => e as ErrorEvent;
const dsn = "https://abc123@o42.ingest.de.sentry.io/7";

describe("error tracking", () => {
  it("is off without a usable https DSN", () => {
    expect(dsnOf(undefined)).toBeNull();
    expect(dsnOf("")).toBeNull();
    expect(dsnOf("  ")).toBeNull();
    expect(dsnOf("not a url")).toBeNull();
    expect(dsnOf("http://abc@host/1")).toBeNull();
    expect(dsnOf("https://host/1")).toBeNull();
    expect(dsnOf("https://abc@host/not-a-number")).toBeNull();
    expect(dsnOf("https://abc@host/")).toBeNull();
    expect(dsnOf("https://abc@host/sentry/17")).toBe("https://abc@host/sentry/17");
    expect(dsnOf(` ${dsn} `)).toBe(dsn);
  });

  it("takes plain http only for this machine, where a local Sentry-compatible server may run", () => {
    expect(dsnOf("http://abc@127.0.0.1:9000/1")).toBe("http://abc@127.0.0.1:9000/1");
    expect(dsnOf("http://abc@localhost/1")).toBe("http://abc@localhost/1");
    expect(dsnOf("http://abc@o1.ingest.sentry.io/1")).toBeNull();
    expect(dsnOf("ftp://abc@127.0.0.1/1")).toBeNull();
  });

  it("uses the DSN saved in the admin panel over its own environment, and its own environment otherwise", () => {
    const own = "https://own@o1.ingest.sentry.io/1";
    const saved = { dsn: "https://saved@o2.ingest.sentry.io/2", saved: true };
    expect(pickDsn(own, saved)).toBe(saved.dsn);
    expect(pickDsn(undefined, saved)).toBe(saved.dsn);
    // Brain's own environment is brain's business: the web server keeps its own DSN, and turns on only for a saved one.
    expect(pickDsn(own, { ...saved, saved: false })).toBe(own);
    expect(pickDsn(undefined, { ...saved, saved: false })).toBeNull();
    expect(pickDsn(own, null)).toBe(own);
    expect(pickDsn(own, undefined)).toBe(own);
    expect(pickDsn(undefined, null)).toBeNull();
    expect(pickDsn("junk", null)).toBeNull();
    expect(pickDsn(own, { dsn: "junk", saved: true })).toBe(own);
  });

  it("reads what brain says defensively: anything but a usable DSN is off", () => {
    expect(brainErrorTracking({ error_tracking: { dsn, saved: true } })).toEqual({ dsn, saved: true });
    expect(brainErrorTracking({ error_tracking: { dsn, saved: false } })).toEqual({ dsn, saved: false });
    expect(brainErrorTracking({ error_tracking: { dsn } })).toEqual({ dsn, saved: false });
    for (const body of [null, undefined, {}, { error_tracking: null }, { error_tracking: { dsn: 5 } }, { error_tracking: { dsn: "junk", saved: true } }, "text"]) {
      expect(brainErrorTracking(body), JSON.stringify(body)).toBeNull();
    }
  });

  it("names the origin events go to, for the CSP, and none without a DSN", () => {
    expect(ingestOrigin(dsn)).toBe("https://o42.ingest.de.sentry.io");
    expect(ingestOrigin(undefined)).toBeNull();
    expect(ingestOrigin("junk")).toBeNull();
  });

  it("keeps an address's origin and route, drops its query and fragment, and redacts token segments", () => {
    expect(plainUrl("https://socialreins.com/t/acme/posts?q=secret&token=x#top")).toBe("https://socialreins.com/t/acme/posts");
    expect(plainUrl("/relative?q=1")).toBe("/relative");
    expect(plainUrl("https://socialreins.com/r/abc123?x=1")).toBe("https://socialreins.com/r/{token}");
  });

  it("redacts every path that carries a token or a private capability", () => {
    for (const [path, safe] of [
      ["/r/abc123", "/r/{token}"],
      ["/invitations/abc123", "/invitations/{token}"],
      ["/p/abc123", "/p/{code}"],
      ["/brain-proxy/auth/magic/abc123", "/brain-proxy/auth/magic/{token}"],
      ["/brain-proxy/v1/invitations/abc123", "/brain-proxy/v1/invitations/{token}"],
      ["/brain-proxy/review-login/abc123", "/brain-proxy/review-login/{token}"],
      ["/brain-proxy/v1/public/review/abc123/posts/1/decision", "/brain-proxy/v1/public/review/{token}"],
      ["/brain-proxy/v1/public/pages/abc123", "/brain-proxy/v1/public/pages/{code}"],
      ["/brain-proxy/mcp/sr_team_live_abc123", "/brain-proxy/mcp/{token}"],
      ["/brain-proxy/media/abc123.png", "/brain-proxy/media/{name}"],
      ["/t/acme/posts", "/t/acme/posts"],
      ["/profile", "/profile"],
    ]) {
      expect(redactPath(path), path).toBe(safe);
    }
  });

  it("takes the request details, the person, the server and the breadcrumbs off an event", () => {
    const out = scrubEvent(ev({
      message: "boom",
      request: { url: "https://socialreins.com/inbox?item=1", cookies: { s: "1" }, headers: { authorization: "x" }, data: "a private comment", query_string: "item=1" },
      user: { email: "a@b.test", ip_address: "1.2.3.4" },
      server_name: "host",
      breadcrumbs: [{ message: "click" }],
    }));
    expect(out.message).toBe("boom");
    expect(out.request).toEqual({ url: "https://socialreins.com/inbox" });
    expect(out.user).toBeUndefined();
    expect(out.server_name).toBeUndefined();
    expect(out.breadcrumbs).toBeUndefined();
    expect(scrubEvent(ev({ message: "x" })).request).toBeUndefined();
  });

  it("takes the token and the query out of the path the server SDK adds", () => {
    const token = "a".repeat(64);
    const out = scrubEvent(ev({ contexts: { os: { name: "linux" }, nextjs: { request_path: `/r/${token}?x=1`, router_path: "/r/[token]" } } }));
    expect(out.contexts).toEqual({ os: { name: "linux" }, nextjs: { request_path: "/r/{token}", router_path: "/r/[token]" } });
    expect(scrubEvent(ev({ message: "x" })).contexts).toBeUndefined();
  });

  it("sends no traces, breadcrumbs or personal data, and tags the release", () => {
    const o = sentryOptions(dsn, "abc1234");
    expect(o).toMatchObject({ dsn, release: "abc1234", sendDefaultPii: false, tracesSampleRate: 0, maxBreadcrumbs: 0 });
    expect(sentryOptions(dsn, "").release).toBeUndefined();
    expect(o.beforeBreadcrumb()).toBeNull();
  });

  it("ignores a stale chunk after a deploy and a browser that went offline, not a real error", () => {
    const ignored = (m: string) => ignoredErrors.some((r) => r.test(m));
    expect(ignored("ChunkLoadError: Loading chunk 123 failed.")).toBe(true);
    expect(ignored("TypeError: Failed to fetch")).toBe(true);
    expect(ignored("TypeError: Failed to parse body as FormData.")).toBe(true);
    expect(ignored("TypeError: Cannot read properties of undefined (reading 'id')")).toBe(false);
  });
});
