import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ init: vi.fn(), close: vi.fn(async () => true), captureRequestError: vi.fn() }));
const loaded = vi.hoisted(() => ({ n: 0 }));
vi.mock("@sentry/nextjs", () => {
  loaded.n += 1;
  return sdk;
});

const dsn = vi.hoisted(() => ({ value: null as string | null }));
vi.mock("@/lib/error-tracking-runtime", () => ({ runtimeServerDsn: async () => dsn.value }));

const first = "https://a@o1.ingest.sentry.io/1";
const second = "https://b@o2.ingest.sentry.io/2";

// A fresh copy of the module each time: what it runs with is module state.
const fresh = async () => {
  vi.resetModules();
  return import("@/lib/error-tracking-server");
};

beforeEach(() => {
  dsn.value = null;
  loaded.n = 0;
  sdk.init.mockClear();
  sdk.close.mockClear();
  sdk.captureRequestError.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("error tracking on the web server", () => {
  it("is off by default: the SDK is not even loaded, and an error is not reported", async () => {
    const { syncServerErrorTracking, reportRequestError, runningDsn } = await fresh();
    await syncServerErrorTracking();
    await reportRequestError(new Error("boom"), { path: "/", method: "GET", headers: {} }, { routerKind: "App Router", routePath: "/", routeType: "render" });
    expect(runningDsn()).toBeNull();
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.captureRequestError).not.toHaveBeenCalled();
    expect(loaded.n).toBe(0);
  });

  it("starts with the DSN in force, once, and reports request errors", async () => {
    dsn.value = first;
    const { syncServerErrorTracking, reportRequestError, runningDsn } = await fresh();
    await syncServerErrorTracking();
    await syncServerErrorTracking();
    expect(runningDsn()).toBe(first);
    expect(loaded.n).toBe(1);
    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.init.mock.calls[0]?.[0]).toMatchObject({ dsn: first, sendDefaultPii: false, tracesSampleRate: 0, maxBreadcrumbs: 0 });
    const err = new Error("boom");
    await reportRequestError(err, { path: "/", method: "GET", headers: {} }, { routerKind: "App Router", routePath: "/", routeType: "render" });
    expect(sdk.captureRequestError).toHaveBeenCalledTimes(1);
  });

  it("follows a DSN saved later without a restart, and stops when it is taken away", async () => {
    const { syncServerErrorTracking, runningDsn } = await fresh();
    await syncServerErrorTracking();
    expect(sdk.init).not.toHaveBeenCalled();
    dsn.value = first;
    await syncServerErrorTracking();
    expect(runningDsn()).toBe(first);
    dsn.value = second;
    await syncServerErrorTracking();
    expect(sdk.close).toHaveBeenCalledTimes(1);
    expect(sdk.init).toHaveBeenCalledTimes(2);
    expect(runningDsn()).toBe(second);
    dsn.value = null;
    await syncServerErrorTracking();
    expect(sdk.close).toHaveBeenCalledTimes(2);
    expect(runningDsn()).toBeNull();
    expect(sdk.init).toHaveBeenCalledTimes(2);
  });

  it("watches on a timer, and never breaks the server when the SDK fails", async () => {
    vi.useFakeTimers();
    const { watchServerErrorTracking, runningDsn } = await fresh();
    watchServerErrorTracking();
    watchServerErrorTracking();
    await vi.advanceTimersByTimeAsync(0);
    expect(runningDsn()).toBeNull();
    dsn.value = first;
    sdk.init.mockImplementationOnce(() => {
      throw new Error("bad options");
    });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runningDsn()).toBeNull();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runningDsn()).toBe(first);
  });
});
