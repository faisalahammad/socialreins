import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => {
  const state = { status: 200 as number | undefined, throws: false, options: undefined as unknown, listeners: [] as Array<(e: unknown, r: unknown) => void>, captured: [] as unknown[] };
  class BrowserClient {
    constructor(options: unknown) {
      state.options = options;
      if (state.throws) throw new Error("no fetch");
    }
    on(_name: string, f: (e: unknown, r: unknown) => void) {
      state.listeners.push(f);
    }
    init() {}
    captureException(e: unknown) {
      state.captured.push(e);
      return "0123456789abcdef0123456789abcdef";
    }
    async flush() {
      if (state.status !== undefined) for (const f of state.listeners) f({}, { statusCode: state.status });
      return true;
    }
    async close() {
      return true;
    }
  }
  return { state, BrowserClient, makeFetchTransport: () => ({}), defaultStackParser: () => [] };
});
vi.mock("@sentry/nextjs", () => sdk);

import { sendBrowserTestError } from "@/lib/browser-test-error";

const dsn = "https://a@o1.ingest.sentry.io/1";

beforeEach(() => {
  sdk.state.status = 200;
  sdk.state.throws = false;
  sdk.state.listeners = [];
  sdk.state.captured = [];
});

describe("the browser's test error", () => {
  it("sends a marked error to the DSN and says Sentry took it", async () => {
    expect(await sendBrowserTestError(dsn)).toEqual({ ok: true, eventId: "0123456789abcdef0123456789abcdef" });
    expect(String((sdk.state.captured[0] as Error).message)).toMatch(/SocialReins test error \(browser\)/);
    expect(sdk.state.options).toMatchObject({ dsn, sendDefaultPii: false, integrations: [] });
  });

  it("sends nothing without a usable DSN", async () => {
    for (const v of [null, undefined, "", "junk", "http://a@o1.ingest.sentry.io/1"]) {
      expect(await sendBrowserTestError(v)).toEqual({ ok: false, reason: "off" });
    }
    expect(sdk.state.captured).toEqual([]);
  });

  it("says when Sentry refused it, with the status", async () => {
    sdk.state.status = 403;
    expect(await sendBrowserTestError(dsn)).toEqual({ ok: false, reason: "refused", status: 403 });
  });

  it("says when the request got no answer at all (a blocker, the page's policy, no network)", async () => {
    sdk.state.status = undefined;
    expect(await sendBrowserTestError(dsn)).toEqual({ ok: false, reason: "blocked" });
    sdk.state.throws = true;
    expect(await sendBrowserTestError(dsn)).toEqual({ ok: false, reason: "blocked" });
  });
});
