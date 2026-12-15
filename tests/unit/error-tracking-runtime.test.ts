import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetErrorTracking, runtimeBrowserDsn, runtimeServerDsn } from "@/lib/error-tracking-runtime";

const saved = "https://saved@o2.ingest.sentry.io/2";
const own = "https://own@o1.ingest.sentry.io/1";
const brainEnv = "https://brain@o3.ingest.sentry.io/3";

// What brain's GET /auth/providers says about error tracking.
const says = (error_tracking: { dsn: string; saved: boolean } | null) => Response.json({ google: false, error_tracking });
const urls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));

beforeEach(() => {
  forgetErrorTracking();
  vi.stubEnv("BRAIN_URL", "https://api.example.com");
  vi.stubEnv("SENTRY_DSN", "");
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("the DSN, read at run time", () => {
  it("is off by default: brain says nothing is set and nothing in the environment names one", async () => {
    const fetcher = vi.fn(async () => says(null));
    vi.stubGlobal("fetch", fetcher);
    expect(await runtimeServerDsn()).toBeNull();
    expect(await runtimeBrowserDsn()).toBeNull();
    expect(urls(fetcher)).toEqual(["https://api.example.com/auth/providers"]);
  });

  it("is on for both once an admin saved one, whatever the environment says", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => says({ dsn: saved, saved: true })));
    vi.stubEnv("SENTRY_DSN", own);
    expect(await runtimeServerDsn()).toBe(saved);
    expect(await runtimeBrowserDsn()).toBe(saved);
  });

  it("keeps SocialReins Cloud reporting with only SENTRY_DSN set (legacy fallback), for the server and for the browser", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => says({ dsn: brainEnv, saved: false })));
    vi.stubEnv("SENTRY_DSN", own);
    expect(await runtimeServerDsn()).toBe(own);
    expect(await runtimeBrowserDsn()).toBe(own);
  });

  it("no longer reads NEXT_PUBLIC_SENTRY_DSN: the browser follows the panel, else SENTRY_DSN", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => says(null)));
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://web@o4.ingest.sentry.io/4");
    expect(await runtimeBrowserDsn()).toBeNull();
  });

  it("does not turn on for the API server's own environment alone", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => says({ dsn: brainEnv, saved: false })));
    expect(await runtimeServerDsn()).toBeNull();
    expect(await runtimeBrowserDsn()).toBeNull();
  });

  it("asks brain once and then answers from memory", async () => {
    const fetcher = vi.fn(async () => says({ dsn: saved, saved: true }));
    vi.stubGlobal("fetch", fetcher);
    await Promise.all([runtimeServerDsn(), runtimeBrowserDsn(), runtimeServerDsn()]);
    await runtimeBrowserDsn();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("follows a change within the minute without making a request wait for it", async () => {
    vi.useFakeTimers();
    let answer = says({ dsn: saved, saved: true });
    const fetcher = vi.fn(async () => answer);
    vi.stubGlobal("fetch", fetcher);
    expect(await runtimeBrowserDsn()).toBe(saved);
    // An admin removed it. Memory is still fresh: the answer stays, and brain is not asked again.
    answer = says(null);
    vi.advanceTimersByTime(10_000);
    expect(await runtimeBrowserDsn()).toBe(saved);
    expect(fetcher).toHaveBeenCalledTimes(1);
    // Stale: the old answer is given at once and brain is asked in the background.
    vi.advanceTimersByTime(30_000);
    expect(await runtimeBrowserDsn()).toBe(saved);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(await runtimeBrowserDsn()).toBeNull();
  });

  it("is off, and does not throw, while brain cannot be reached, and does not turn off for a brain that restarts", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    expect(await runtimeBrowserDsn()).toBeNull();
    forgetErrorTracking();
    const fetcher = vi.fn(async () => says({ dsn: saved, saved: true }));
    vi.stubGlobal("fetch", fetcher);
    expect(await runtimeBrowserDsn()).toBe(saved);
    fetcher.mockImplementation(async () => new Response("bad gateway", { status: 502 }));
    vi.advanceTimersByTime(31_000);
    await runtimeBrowserDsn();
    await vi.advanceTimersByTimeAsync(0);
    expect(await runtimeBrowserDsn()).toBe(saved);
    // Back up: the next read after the retry delay sees it.
    fetcher.mockImplementation(async () => says(null));
    vi.advanceTimersByTime(6_000);
    await runtimeBrowserDsn();
    await vi.advanceTimersByTimeAsync(0);
    expect(await runtimeBrowserDsn()).toBeNull();
  });

  it("does not ask brain while the site is being built", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const fetcher = vi.fn(async () => says({ dsn: saved, saved: true }));
    vi.stubGlobal("fetch", fetcher);
    expect(await runtimeBrowserDsn()).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
