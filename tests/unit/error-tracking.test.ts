import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { dsnOf, ignoredErrors, ingestOrigin, plainUrl, redactPath, scrubEvent, sentryOptions } from "@/lib/error-tracking";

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
    expect(dsnOf(` ${dsn} `)).toBe(dsn);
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
