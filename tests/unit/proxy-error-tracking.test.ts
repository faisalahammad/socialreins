import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetErrorTracking } from "@/lib/error-tracking-runtime";
import { proxy } from "@/proxy";

const saved = "https://saved@o2.ingest.sentry.io/2";

const connectSrc = async () => {
  const res = await proxy(new NextRequest("http://localhost:3000/pricing"));
  return res.headers.get("Content-Security-Policy")!.split("; ").find((d) => d.startsWith("connect-src "))!;
};
// brain's GET /auth/providers
const brain = (error_tracking: { dsn: string; saved: boolean } | null) => vi.fn(async () => Response.json({ google: false, error_tracking }));

beforeEach(() => {
  forgetErrorTracking();
  vi.stubEnv("BRAIN_URL", "https://api.example.com");
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the CSP and error tracking", () => {
  it("names no error tracking origin while it is off", async () => {
    vi.stubGlobal("fetch", brain(null));
    const src = await connectSrc();
    expect(src).toBe("connect-src 'self' https://api.example.com");
    expect(src).not.toMatch(/sentry/);
  });

  it("lets the browser send to the saved DSN's host, from the next request on and without a rebuild", async () => {
    vi.stubGlobal("fetch", brain({ dsn: saved, saved: true }));
    expect(await connectSrc()).toBe("connect-src 'self' https://api.example.com https://o2.ingest.sentry.io");
  });

  it("allows the host of the DSN the build was given (SocialReins Cloud) while nothing is saved", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://web@o4.ingest.sentry.io/4");
    vi.stubGlobal("fetch", brain(null));
    expect(await connectSrc()).toBe("connect-src 'self' https://api.example.com https://o4.ingest.sentry.io");
  });

  it("allows only the saved host when both are set, and none for the API server's own DSN alone", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://web@o4.ingest.sentry.io/4");
    vi.stubGlobal("fetch", brain({ dsn: saved, saved: true }));
    expect(await connectSrc()).toBe("connect-src 'self' https://api.example.com https://o2.ingest.sentry.io");
    forgetErrorTracking();
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    vi.stubGlobal("fetch", brain({ dsn: saved, saved: false }));
    expect(await connectSrc()).toBe("connect-src 'self' https://api.example.com");
  });

  it("still answers when brain cannot say", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    expect(await connectSrc()).toBe("connect-src 'self' https://api.example.com");
  });
});
