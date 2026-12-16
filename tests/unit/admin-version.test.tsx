// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Overview, Running } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin", useSearchParams: () => new URLSearchParams() }));
const api = vi.hoisted(() => ({ getOverview: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminOverview } from "@/components/admin-overview";
import { runningLine, updateLine } from "@/lib/admin";

const running = (over: Partial<Running> = {}): Running => ({
  release: "v0.4.1",
  commit: "0123456789abcdef0123456789abcdef01234567",
  update_check: false,
  latest: null,
  latest_checked_at: null,
  update_available: false,
  ...over,
});

const overview = (r?: Running): Overview => ({
  users: 3,
  new_users_7d: 1,
  teams: 2,
  accounts: { total: 0, by_provider: {} },
  posts: { scheduled: 0, published: 0, failed: 0 },
  waitlist: { total: 0, verified: 0, approved: 0, signed_up: 0 },
  ...(r ? { running: r } : {}),
});

beforeEach(() => api.getOverview.mockReset());
afterEach(cleanup);

describe("the words about the running version", () => {
  it("names a release", () => {
    expect(runningLine(running())).toBe("Running v0.4.1");
  });
  it("says a build that is not a release is one, with its short commit", () => {
    expect(runningLine(running({ release: "dev" }))).toBe("Running a development build (0123456)");
    expect(runningLine(running({ release: "dev", commit: "dev" }))).toBe("Running a development build");
  });
  it("says the check is off", () => {
    expect(updateLine(running())).toBe("The check for new releases is off.");
  });
  it("says there is nothing newer, or what is", () => {
    expect(updateLine(running({ update_check: true, latest: "v0.4.1" }))).toBe("You are on the newest release (v0.4.1).");
    expect(updateLine(running({ update_check: true, latest: "v0.4.2", update_available: true }))).toBe("Latest release v0.4.2.");
  });
  it("says the check has not looked yet", () => {
    expect(updateLine(running({ update_check: true }))).toContain("not looked yet");
  });
});

describe("the admin overview version card", () => {
  it("shows the running release and that the check is off", async () => {
    api.getOverview.mockResolvedValue(overview(running()));
    render(<AdminOverview />);
    expect(await screen.findByText("Running v0.4.1")).toBeTruthy();
    expect(screen.getByText(/The check for new releases is off/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Turn it on" }).getAttribute("href")).toBe("/admin/settings/monitoring");
  });

  it("shows a newer release with a link to the release notes, and the statement of what is sent", async () => {
    api.getOverview.mockResolvedValue(overview(running({ update_check: true, latest: "v0.4.2", update_available: true, latest_checked_at: "2026-12-15T10:00:00+00:00" })));
    render(<AdminOverview />);
    expect(await screen.findByText("Latest release v0.4.2.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See what changed" }).getAttribute("href")).toBe("/changelog");
    expect(document.body.textContent).toContain("Only this one request is made to GitHub, once a day. Nothing about your install is sent.");
  });

  it("shows no card for a brain that does not say", async () => {
    api.getOverview.mockResolvedValue(overview());
    render(<AdminOverview />);
    await screen.findByText("Users");
    expect(screen.queryByText(/^Running/)).toBeNull();
  });
});

describe("the admin overview failed posts link", () => {
  it("points the Posts card to the list of failed posts, whatever the count", async () => {
    for (const failed of [0, 4]) {
      api.getOverview.mockResolvedValue({ ...overview(), posts: { scheduled: 0, published: 0, failed } });
      render(<AdminOverview />);
      expect((await screen.findByRole("link", { name: "See failed posts" })).getAttribute("href")).toBe("/admin/failed-posts");
      cleanup();
    }
  });
});
