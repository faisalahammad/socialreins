// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServerSettingGroup } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));
vi.mock("@/components/dialog", () => ({ ConfirmDialog: () => null }));

const api = vi.hoisted(() => ({ getServerSettings: vi.fn(), saveServerSettings: vi.fn(), removeServerSetting: vi.fn(), testStorage: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminBilling } from "@/components/admin-billing";
import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { AdminSite } from "@/components/admin-site";
import { AdminStorage } from "@/components/admin-storage";
import { RestartHow } from "@/components/restart-how";

afterEach(cleanup);

const group = (name: string, over: Partial<ServerSettingGroup> = {}): ServerSettingGroup => ({ group: name, label: name, help: "", configured: false, restart_pending: false, settings: [], ...over });
const count = (text: string, what: string) => text.split(what).length - 1;

describe("how to restart", () => {
  it("names each host once: Compose's command and Railway's Redeploy", () => {
    render(<RestartHow />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("docker compose restart brain");
    expect(text).toContain("Railway");
    expect(text).toContain("Redeploy");
  });

  it.each([
    ["storage", "Storage", AdminStorage],
    ["site", "Spam protection", AdminSite],
  ])("the %s page says how, once, in the step that asks for a restart", async (name, _label, Page) => {
    api.getServerSettings.mockResolvedValue({ groups: [group(name)] });
    render(<Page />);
    await screen.findByRole("heading", { name });
    const text = document.body.textContent ?? "";
    expect(count(text, "docker compose restart brain")).toBe(1);
    expect(count(text, "Redeploy")).toBe(1);
  });

  it("the billing page asks for no restart: a save counts at once", async () => {
    api.getServerSettings.mockResolvedValue({ groups: [group("billing")] });
    render(<AdminBilling />);
    await screen.findByRole("heading", { name: "billing" });
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/restart/i);
    expect(text).not.toContain("Redeploy");
  });

  it("a page with no steps says how in its restart note, which still says the settings wait for a restart", async () => {
    api.getServerSettings.mockResolvedValue({ groups: [group("plain", { restart_pending: true })] });
    render(<AdminSettingsGroup group="plain" intro="Intro." />);
    const note = await screen.findByTestId("restart-pending");
    expect(note.textContent).toContain("take effect when the server restarts");
    expect(note.textContent).toContain("docker compose restart brain");
  });

  it("a page with steps does not say it twice when the restart is pending", async () => {
    api.getServerSettings.mockResolvedValue({ groups: [group("storage", { restart_pending: true })] });
    render(<AdminStorage />);
    await screen.findByTestId("restart-pending");
    expect(count(document.body.textContent ?? "", "docker compose restart brain")).toBe(1);
  });
});
