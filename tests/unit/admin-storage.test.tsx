// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServerSettingGroup } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings/storage", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));
vi.mock("@/components/dialog", () => ({ ConfirmDialog: () => null }));

const api = vi.hoisted(() => ({ getServerSettings: vi.fn(), saveServerSettings: vi.fn(), removeServerSetting: vi.fn(), testStorage: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminStorage } from "@/components/admin-storage";

const disk: ServerSettingGroup = { group: "storage", label: "Media storage", help: "", configured: false, restart_pending: false, settings: [] };

afterEach(cleanup);

describe("the media storage page", () => {
  it("says the disk must be kept between restarts, what fails when it is not, and the way out", async () => {
    api.getServerSettings.mockResolvedValue({ groups: [{ ...disk, provider: "disk" }] });
    render(<AdminStorage />);
    await screen.findByTestId("group-status");
    const intro = document.body.textContent ?? "";
    expect(intro).toContain("kept between restarts and upgrades");
    expect(intro).toContain("fails with a 404");
    expect(intro).toContain("media volume");
    expect(intro).toMatch(/bucket \(Cloudflare R2, Amazon S3/);
    // The old line that made a lost disk sound harmless.
    expect(intro).not.toContain("which is fine when");
  });
});
