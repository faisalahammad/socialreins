// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Check, Diagnostics } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings/diagnostics", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/app-shell", () => ({ useSession: () => ({ user: { email: "boss@example.com" } }) }));

const api = vi.hoisted(() => ({ runDiagnostics: vi.fn(), sendTestMail: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminDiagnostics } from "@/components/admin-diagnostics";
import { checksSummary, fixHref, fixLinkText, periodText } from "@/lib/admin";

const check = (over: Partial<Check> & Pick<Check, "id">): Check => ({ label: over.id, status: "ok", detail: `${over.id} is fine.`, fix: null, fix_link: null, ...over });

const report = (checks: Check[], loops: Diagnostics["loops"] = []): Diagnostics => ({ checked_at: "2026-12-16T10:00:00+00:00", checks, loops });

const sample = report(
  [
    check({ id: "database", label: "Database", detail: "Postgres answered in 4 ms." }),
    check({ id: "mail", label: "Email", detail: "Sign-in links go out through Resend." }),
    check({ id: "storage", label: "Media storage", status: "fail", detail: "Could not write a test file on the bucket.", fix: "Check the bucket name and the keys.", fix_link: "/admin/settings/storage" }),
    check({ id: "webhook", label: "Webhooks from the internet", status: "warn", detail: "This server could not open https://api.example.com.", fix: "Open the address from another computer.", fix_link: "/docs/self-hosted/start" }),
    check({ id: "backup", label: "Database backup", status: "skipped", detail: "No backup job has reported." }),
    check({ id: "scheduler", label: "Background jobs", detail: "All 2 background loops ran on time." }),
  ],
  [
    { name: "publish", period_seconds: 60, last_tick_at: "2026-12-16T09:59:30+00:00", stale: false },
    { name: "operator digest", period_seconds: 600, last_tick_at: null, stale: true },
  ],
);

beforeEach(() => {
  api.runDiagnostics.mockReset();
  api.sendTestMail.mockReset();
});
afterEach(cleanup);

const run = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Run checks" }));
  await screen.findByTestId("diagnostics-summary");
};

describe("the lib helpers", () => {
  it("sums the checks in one line, worst first, leaving out what is zero", () => {
    expect(checksSummary(sample.checks)).toBe("1 broken, 1 to look at, 3 fine, 1 not checked.");
    expect(checksSummary([check({ id: "a" }), check({ id: "b" })])).toBe("2 fine.");
    expect(checksSummary([])).toBe("");
  });

  it("follows only paths of this app: an admin page or a docs page", () => {
    expect(fixHref("/admin/settings/email")).toBe("/admin/settings/email");
    expect(fixHref("/docs/self-hosted/operate#backups")).toBe("/docs/self-hosted/operate#backups");
    for (const bad of ["https://evil.example", "//evil.example/admin/x", "/admin/../x", "javascript:alert(1)", "/t/team/home", "", null, undefined, "/admin/x?next=https://evil.example"]) {
      expect(fixHref(bad), String(bad)).toBeNull();
    }
    expect(fixLinkText("/docs/self-hosted/start")).toBe("Read the guide");
    expect(fixLinkText("/admin/settings/email")).toBe("Open the settings");
  });

  it("says how often a loop runs", () => {
    expect(periodText(60)).toBe("every minute");
    expect(periodText(600)).toBe("every 10 minutes");
    expect(periodText(3600)).toBe("every hour");
    expect(periodText(7200)).toBe("every 2 hours");
    expect(periodText(86_400)).toBe("every day");
    expect(periodText(45)).toBe("every 45 seconds");
  });
});

describe("the Check my setup page", () => {
  it("makes no call until Run checks is pressed, and then sends the address of this page", async () => {
    render(<AdminDiagnostics />);
    expect(api.runDiagnostics).not.toHaveBeenCalled();
    expect(screen.queryByRole("list")).toBeNull();
    api.runDiagnostics.mockResolvedValue(sample);
    await run();
    expect(api.runDiagnostics).toHaveBeenCalledTimes(1);
    expect(api.runDiagnostics).toHaveBeenCalledWith(window.location.origin);
  });

  it("shows one row per check with its state in words, what was found and what to do", async () => {
    api.runDiagnostics.mockResolvedValue(sample);
    render(<AdminDiagnostics />);
    await run();
    expect(screen.getByTestId("diagnostics-summary").textContent).toBe("1 broken, 1 to look at, 3 fine, 1 not checked.");
    const rows = screen.getAllByTestId(/^check-/);
    expect(rows.map((r) => r.getAttribute("data-status"))).toEqual(["ok", "ok", "fail", "warn", "skipped", "ok"]);
    const storage = screen.getByTestId("check-storage");
    expect(within(storage).getByText("Media storage")).toBeTruthy();
    expect(within(storage).getByText("Broken")).toBeTruthy();
    expect(within(storage).getByText("Could not write a test file on the bucket.")).toBeTruthy();
    expect(storage.textContent).toContain("Check the bucket name and the keys.");
    expect(within(storage).getByRole("link", { name: "Open the settings" }).getAttribute("href")).toBe("/admin/settings/storage");
    const hook = screen.getByTestId("check-webhook");
    expect(within(hook).getByText("Look at this")).toBeTruthy();
    expect(within(hook).getByRole("link", { name: "Read the guide" }).getAttribute("href")).toBe("/docs/self-hosted/start");
    expect(within(screen.getByTestId("check-backup")).getByText("Not checked")).toBeTruthy();
    expect(within(screen.getByTestId("check-database")).getByText("OK")).toBeTruthy();
    // A passing row has no "what to do".
    expect(within(screen.getByTestId("check-database")).queryByRole("link")).toBeNull();
  });

  it("never turns a link from the server into a link to another site", async () => {
    api.runDiagnostics.mockResolvedValue(report([check({ id: "urls", status: "warn", fix: "Fix it.", fix_link: "https://evil.example/login" }), check({ id: "x", status: "warn", fix: "Fix it too.", fix_link: "//evil.example" })]));
    render(<AdminDiagnostics />);
    await run();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByTestId("check-urls").textContent).toContain("Fix it.");
  });

  it("shows the scheduler's loops with when each last ran, and marks the stopped one", async () => {
    api.runDiagnostics.mockResolvedValue(sample);
    render(<AdminDiagnostics />);
    await run();
    const loops = within(screen.getByTestId("check-scheduler"));
    fireEvent.click(loops.getByText("Show the 2 loops"));
    const publish = loops.getByTestId("loop-publish");
    expect(publish.textContent).toContain("every minute");
    expect(publish.textContent).toContain("last ran");
    expect(publish.textContent).not.toContain("stopped");
    const stopped = loops.getByTestId("loop-operator digest");
    expect(stopped.textContent).toContain("every 10 minutes");
    expect(stopped.textContent).toContain("has not run yet");
    expect(stopped.textContent).toContain("stopped");
  });

  it("offers the test email on the email row, to the admin's own address, and says how it went", async () => {
    api.runDiagnostics.mockResolvedValue(sample);
    api.sendTestMail.mockResolvedValue({ ok: true });
    render(<AdminDiagnostics />);
    await run();
    const mail = within(screen.getByTestId("check-mail"));
    const to = mail.getByLabelText("Send a test email to") as HTMLInputElement;
    expect(to.value).toBe("boss@example.com");
    fireEvent.click(mail.getByRole("button", { name: "Send test email" }));
    await waitFor(() => expect(api.sendTestMail).toHaveBeenCalledWith("boss@example.com"));
    await screen.findByText("Test email sent to boss@example.com. Check that inbox (and the spam folder).");
  });

  it("explains a refused test email in plain words and keeps the report", async () => {
    api.runDiagnostics.mockResolvedValue(sample);
    api.sendTestMail.mockResolvedValue("mail_failed");
    render(<AdminDiagnostics />);
    await run();
    fireEvent.change(within(screen.getByTestId("check-mail")).getByLabelText("Send a test email to"), { target: { value: "other@example.com" } });
    fireEvent.click(within(screen.getByTestId("check-mail")).getByRole("button", { name: "Send test email" }));
    await screen.findByText(/did not take the test email/);
    expect(api.sendTestMail).toHaveBeenCalledWith("other@example.com");
    expect(screen.getAllByTestId(/^check-/)).toHaveLength(6);
  });

  it("offers no test email when mail is not set up", async () => {
    api.runDiagnostics.mockResolvedValue(report([check({ id: "mail", label: "Email", status: "warn", detail: "Mail is only written to the log.", fix: "Add a provider.", fix_link: "/admin/settings/email" })]));
    render(<AdminDiagnostics />);
    await run();
    expect(screen.queryByRole("button", { name: "Send test email" })).toBeNull();
    expect(screen.getByRole("link", { name: "Open the settings" }).getAttribute("href")).toBe("/admin/settings/email");
  });

  it("is busy while it checks, then runs again on request and replaces the old answer", async () => {
    let done!: (r: Diagnostics) => void;
    api.runDiagnostics.mockReturnValueOnce(new Promise<Diagnostics>((r) => (done = r)));
    render(<AdminDiagnostics />);
    fireEvent.click(screen.getByRole("button", { name: "Run checks" }));
    const busy = screen.getByRole("button", { name: "Checking..." }) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("Running the checks");
    await act(async () => done(sample));
    await screen.findByTestId("diagnostics-summary");
    api.runDiagnostics.mockResolvedValueOnce(report([check({ id: "database", label: "Database" })]));
    fireEvent.click(screen.getByRole("button", { name: "Run checks again" }));
    await waitFor(() => expect(screen.getAllByTestId(/^check-/)).toHaveLength(1));
    expect(screen.getByTestId("diagnostics-summary").textContent).toBe("1 fine.");
  });

  it("says plainly when the checks could not run, and lets the admin try again", async () => {
    api.runDiagnostics.mockResolvedValueOnce("network");
    render(<AdminDiagnostics />);
    fireEvent.click(screen.getByRole("button", { name: "Run checks" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("couldn't run");
    api.runDiagnostics.mockResolvedValueOnce(sample);
    fireEvent.click(screen.getByRole("button", { name: "Run checks" }));
    await screen.findByTestId("diagnostics-summary");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("tells a non-admin they have no access", async () => {
    api.runDiagnostics.mockResolvedValueOnce("forbidden");
    render(<AdminDiagnostics />);
    fireEvent.click(screen.getByRole("button", { name: "Run checks" }));
    expect((await screen.findByRole("alert")).textContent).toContain("don't have access to the admin panel");
  });
});
