// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerSettingGroup } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings/monitoring", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));
vi.mock("@/components/dialog", () => ({ ConfirmDialog: () => null }));

const api = vi.hoisted(() => ({ getServerSettings: vi.fn(), saveServerSettings: vi.fn(), removeServerSetting: vi.fn(), testErrorTracking: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));
const browserTest = vi.hoisted(() => ({ sendBrowserTestError: vi.fn() }));
vi.mock("@/lib/browser-test-error", () => browserTest);

import { AdminMonitoring, browserTestDsn, browserTestText, brainTestText } from "@/components/admin-monitoring";

const DSN = "https://abc123@o1.ingest.de.sentry.io/2";

const group = (over: Partial<ServerSettingGroup["settings"][number]> = {}, top: Partial<ServerSettingGroup> = {}): ServerSettingGroup => ({
  group: "monitoring",
  label: "Error tracking (Sentry)",
  help: "",
  configured: false,
  restart_pending: false,
  settings: [{ key: "monitoring.sentry_dsn", label: "Sentry DSN", help: "Paste it.", secret: false, env: "SENTRY_DSN", restart: true, source: "none", has_value: false, value: null, ...over }],
  ...top,
});
const on = (source: "saved" | "env" = "saved") => group({ source, has_value: true, value: DSN }, { configured: true, provider: "o1.ingest.de.sentry.io" });

beforeEach(() => {
  api.getServerSettings.mockReset();
  api.saveServerSettings.mockReset();
  api.testErrorTracking.mockReset();
  browserTest.sendBrowserTestError.mockReset();
});
afterEach(cleanup);

const open = async (g: ServerSettingGroup) => {
  api.getServerSettings.mockResolvedValue({ groups: [g] });
  render(<AdminMonitoring />);
  await screen.findByTestId("group-status");
};

describe("the error tracking page", () => {
  it("says plainly that it is off, and offers nothing to test", async () => {
    await open(group());
    expect(screen.getByTestId("group-status").textContent).toBe("Error tracking is off. Nothing is sent anywhere.");
    expect((screen.getByRole("button", { name: "Send a test error" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Nothing, until you save an address above/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /What is a DSN/ }).getAttribute("href")).toBe("https://docs.sentry.io/concepts/key-terms/dsn-explainer/");
    expect(api.testErrorTracking).not.toHaveBeenCalled();
    expect(browserTest.sendBrowserTestError).not.toHaveBeenCalled();
  });

  it("shows where reports go once a DSN is in force, and shows the DSN back as plain text", async () => {
    await open(on());
    expect(screen.getByTestId("group-status").textContent).toBe("On, reports go to o1.ingest.de.sentry.io");
    const box = screen.getByLabelText("Sentry DSN") as HTMLInputElement;
    expect(box.type).toBe("text");
    expect(box.value).toBe(DSN);
  });

  it("says the server's own setting is in use, and that saving replaces it", async () => {
    await open(on("env"));
    expect(screen.getByText(/The server's own setting is in use; saving a value here replaces it\./)).toBeTruthy();
  });

  it("sends a test from brain and from the browser, and says how each went", async () => {
    await open(on());
    api.testErrorTracking.mockResolvedValue({ ok: true, host: "o1.ingest.de.sentry.io", event_id: "e".repeat(32), running: true });
    browserTest.sendBrowserTestError.mockResolvedValue({ ok: true, eventId: "f".repeat(32) });
    fireEvent.click(screen.getByRole("button", { name: "Send a test error" }));
    await waitFor(() => expect(screen.getByTestId("browser-test").textContent).toBe(`The browser's test error was accepted by Sentry (id ${"f".repeat(32)}).`));
    expect(document.body.textContent).toContain(`The API server's test error was accepted by o1.ingest.de.sentry.io (id ${"e".repeat(32)}).`);
    expect(document.body.textContent).not.toContain("starts reporting its own errors after its next restart");
    // The browser is sent to the address saved here.
    expect(browserTest.sendBrowserTestError).toHaveBeenCalledWith(DSN);
  });

  it("still tries the browser when brain's half failed, and says what to check", async () => {
    await open(on());
    api.testErrorTracking.mockResolvedValue("sentry_failed");
    browserTest.sendBrowserTestError.mockResolvedValue({ ok: false, reason: "blocked" });
    fireEvent.click(screen.getByRole("button", { name: "Send a test error" }));
    await waitFor(() => expect(screen.getByTestId("browser-test").textContent).toMatch(/could not reach Sentry/));
    expect(document.body.textContent).toContain("Sentry did not take the test error.");
  });

  it("says a saved DSN waits for the API server to restart, not for the website", async () => {
    const waiting = on();
    waiting.restart_pending = true;
    await open(waiting);
    expect(screen.getByTestId("restart-pending").textContent).toMatch(/The website and browsers follow it within a minute\. The API server uses it after its next restart\./);
  });
});

describe("the words of the test", () => {
  it("says the API server starts reporting after a restart when it is not using the address yet", () => {
    expect(brainTestText({ ok: true, host: "h", event_id: "id", running: false })).toMatch(/after its next restart/);
    expect(brainTestText({ ok: true, host: "h", event_id: "id", running: true })).not.toMatch(/restart/);
  });

  it("says what to do for each way the browser's test can fail", () => {
    expect(browserTestText({ ok: false, reason: "off" })).toMatch(/Reload this page after saving/);
    expect(browserTestText({ ok: false, reason: "blocked" })).toMatch(/ad blocker .* security policy/);
    expect(browserTestText({ ok: false, reason: "refused", status: 403 })).toMatch(/answered 403/);
  });

  it("tests against the address just saved, else the one this page was given", () => {
    expect(browserTestDsn(on("saved"))).toBe(DSN);
    window.__SENTRY_DSN = "https://page@o9.ingest.sentry.io/9";
    expect(browserTestDsn(on("env"))).toBe("https://page@o9.ingest.sentry.io/9");
    expect(browserTestDsn(on("saved"))).toBe(DSN);
    window.__SENTRY_DSN = null;
    expect(browserTestDsn(on("env"))).toBe(DSN);
    expect(browserTestDsn(group())).toBeNull();
    delete (window as { __SENTRY_DSN?: unknown }).__SENTRY_DSN;
  });
});
