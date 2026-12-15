// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }));
const loaded = vi.hoisted(() => ({ n: 0 }));
vi.mock("@sentry/nextjs", () => {
  loaded.n += 1;
  return sdk;
});

const dsn = "https://a@o1.ingest.sentry.io/1";
const set = (v: string | null | undefined) => {
  if (v === undefined) delete (window as { __SENTRY_DSN?: unknown }).__SENTRY_DSN;
  else window.__SENTRY_DSN = v;
};
const later = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.resetModules();
  loaded.n = 0;
  sdk.init.mockClear();
  sdk.captureException.mockClear();
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
});
afterEach(() => {
  set(undefined);
  vi.unstubAllEnvs();
});

describe("the browser and error tracking", () => {
  it("loads no Sentry code and starts nothing while the page was handed no DSN", async () => {
    set(null);
    await import("@/instrumentation-client");
    const { reportError } = await import("@/lib/report-error");
    reportError(new Error("boom"));
    await later();
    expect(loaded.n).toBe(0);
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it("starts the SDK, after the page is up, with the DSN the page was handed", async () => {
    set(dsn);
    await import("@/instrumentation-client");
    await later();
    expect(loaded.n).toBe(1);
    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.init.mock.calls[0]?.[0]).toMatchObject({ dsn, sendDefaultPii: false, tracesSampleRate: 0, maxBreadcrumbs: 0 });
  });

  it("reports an error from an error page only with a DSN", async () => {
    set(dsn);
    const { reportError } = await import("@/lib/report-error");
    const err = new Error("boom");
    reportError(err);
    await later();
    expect(sdk.captureException).toHaveBeenCalledWith(err);
  });

  it("uses only what /config.js handed the page: a build's NEXT_PUBLIC_SENTRY_DSN is not read any more", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", dsn);
    const { browserDsn } = await import("@/lib/error-tracking-browser");
    set(undefined);
    expect(browserDsn()).toBeNull();
    set(null);
    expect(browserDsn()).toBeNull();
    set("https://b@o2.ingest.sentry.io/2");
    expect(browserDsn()).toBe("https://b@o2.ingest.sentry.io/2");
    set("junk");
    expect(browserDsn()).toBeNull();
  });
});
