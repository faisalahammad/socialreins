import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetErrorTracking } from "@/lib/error-tracking-runtime";

vi.mock("next/server", () => ({ connection: async () => {} }));

import { GET } from "@/app/config.js/route";

const saved = "https://saved@o2.ingest.sentry.io/2";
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

// The script the browser runs first: it sets window.__SENTRY_DSN, which decides whether any Sentry code is loaded.
const script = async () => {
  const res = await GET();
  const window: Record<string, unknown> = {};
  new Function("window", await res.text())(window);
  return { window, res };
};

describe("/config.js and error tracking", () => {
  it("says there is no DSN by default, so the browser loads no Sentry code", async () => {
    vi.stubGlobal("fetch", brain(null));
    const { window, res } = await script();
    expect(window.__SENTRY_DSN).toBeNull();
    expect(window.__BRAIN_URL).toBe("https://api.example.com");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("hands over the DSN an admin saved, as it is now", async () => {
    vi.stubGlobal("fetch", brain({ dsn: saved, saved: true }));
    expect((await script()).window.__SENTRY_DSN).toBe(saved);
  });

  it("hands over the build's NEXT_PUBLIC_SENTRY_DSN while nothing is saved", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://web@o4.ingest.sentry.io/4");
    vi.stubGlobal("fetch", brain(null));
    expect((await script()).window.__SENTRY_DSN).toBe("https://web@o4.ingest.sentry.io/4");
  });
});
