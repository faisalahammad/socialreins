// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerSetting, ServerSettingGroup } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings/server", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));
// The dialog without the browser's <dialog>: its question and its two buttons.
vi.mock("@/components/dialog", () => ({
  ConfirmDialog: ({ title, children, action, onConfirm, onClose }: { title: string; children: React.ReactNode; action: [string, string]; onConfirm: () => void; onClose: () => void }) => (
    <div role="dialog" aria-label={title}>
      <p>{children}</p>
      <button type="button" onClick={onConfirm}>{action[0]}</button>
      <button type="button" onClick={onClose}>Cancel</button>
    </div>
  ),
}));

const api = vi.hoisted(() => ({ getServerSettings: vi.fn(), saveServerSettings: vi.fn(), removeServerSetting: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminServer, badgeText, legalState, retentionQuestion } from "@/components/admin-server";

const row = (key: string, label: string, env: string, over: Partial<ServerSetting> = {}): ServerSetting => ({
  key,
  label,
  help: `${label} help.`,
  secret: false,
  env,
  restart: false,
  source: "none",
  has_value: false,
  value: null,
  default: null,
  ...over,
});

// The Server group as brain answers it: `terms` is the switch's value in force and `over` changes single rows by key.
const group = (over: Record<string, Partial<ServerSetting>> = {}, top: Partial<ServerSettingGroup> = {}): ServerSettingGroup => ({
  group: "server",
  label: "Server",
  help: "",
  configured: false,
  restart_pending: false,
  settings: [
    row("server.terms_required", "Ask people to accept Terms and Privacy Policy when they sign up", "TERMS_REQUIRED", { default: "true", ...over["server.terms_required"] }),
    row("server.terms_url", "Your Terms of Service address", "TERMS_URL", over["server.terms_url"]),
    row("server.privacy_url", "Your Privacy Policy address", "PRIVACY_URL", over["server.privacy_url"]),
    row("server.inbox_retention_days", "Keep inbox items for this many days", "INBOX_RETENTION_DAYS", { default: "365", ...over["server.inbox_retention_days"] }),
    row("server.team_storage_bytes", "Upload storage each team may use", "TEAM_STORAGE_BYTES", { default: "5368709120", ...over["server.team_storage_bytes"] }),
    row("server.media_max_bytes", "Largest video a post may carry", "MEDIA_MAX_BYTES", { default: "1073741824", restart: true, ...over["server.media_max_bytes"] }),
  ],
  ...top,
});
const saved = (value: string): Partial<ServerSetting> => ({ source: "saved", has_value: true, value });
const own = { "server.terms_url": saved("https://example.com/terms"), "server.privacy_url": saved("https://example.com/privacy") };

beforeEach(() => {
  api.getServerSettings.mockReset();
  api.saveServerSettings.mockReset();
  api.removeServerSetting.mockReset();
});
afterEach(cleanup);

const open = async (g: ServerSettingGroup) => {
  api.getServerSettings.mockResolvedValue({ groups: [g] });
  render(<AdminServer />);
  await screen.findByTestId("group-status");
};
const box = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const termsSwitch = () => screen.getByRole("checkbox", { name: /Ask people to accept Terms/ }) as HTMLInputElement;

describe("the Server page: Terms and Privacy Policy", () => {
  it("shows the switch on when nothing is set, because the default is on, and warns that the hosted texts are shown", async () => {
    await open(group());
    expect(termsSwitch().checked).toBe(true);
    expect(screen.getByTestId("group-status").textContent).toBe("Asked to accept, but showing the hosted SocialReins texts");
    const warning = screen.getByTestId("legal-warning");
    expect(warning.getAttribute("role")).toBe("alert");
    expect(warning.textContent).toContain("Terms of Service or Privacy Policy");
    expect(warning.textContent).toContain("the hosted SocialReins texts");
    expect(warning.textContent).toContain("do not describe how your server works");
  });

  it("names the one address still missing", async () => {
    await open(group({ "server.terms_url": saved("https://example.com/terms") }));
    const text = screen.getByTestId("legal-warning").textContent ?? "";
    expect(text).toContain("your own Privacy Policy");
    expect(text).not.toContain("Terms of Service or");
    expect(text).toContain("the hosted SocialReins text for it");
  });

  it("is quiet once both addresses are set, and says so", async () => {
    await open(group(own, { configured: true }));
    expect(screen.queryByTestId("legal-warning")).toBeNull();
    expect(screen.getByTestId("group-status").textContent).toBe("Asked to accept your own Terms and Privacy Policy");
    expect(box(/Your Terms of Service address/).value).toBe("https://example.com/terms");
    expect(box(/Your Privacy Policy address/).value).toBe("https://example.com/privacy");
  });

  it("does not warn on the hosted service, where brain says the texts are the right ones", async () => {
    await open(group({}, { configured: true }));
    expect(screen.queryByTestId("legal-warning")).toBeNull();
  });

  it("does not warn while nobody is asked, and shows the switch off from the server's own setting", async () => {
    await open(group({ "server.terms_required": { source: "env", has_value: true, value: "false" } }, { configured: true }));
    expect(termsSwitch().checked).toBe(false);
    expect(screen.queryByTestId("legal-warning")).toBeNull();
    expect(screen.getByTestId("group-status").textContent).toBe("Sign-up does not ask for Terms or a Privacy Policy");
  });

  it("saves the switch and the addresses together", async () => {
    await open(group());
    api.saveServerSettings.mockResolvedValue({ groups: [group({ ...own, "server.terms_required": saved("false") }, { configured: true })] });
    fireEvent.click(termsSwitch());
    fireEvent.change(box(/Your Terms of Service address/), { target: { value: " https://example.com/terms " } });
    fireEvent.change(box(/Your Privacy Policy address/), { target: { value: "https://example.com/privacy" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalled());
    const sent = api.saveServerSettings.mock.calls[0][0] as Record<string, string>;
    expect(sent["server.terms_required"]).toBe("false");
    expect(sent["server.terms_url"]).toBe("https://example.com/terms");
    expect(sent["server.privacy_url"]).toBe("https://example.com/privacy");
    await screen.findByText("Saved.");
  });

  it("says what is wrong when brain refuses a value", async () => {
    await open(group());
    api.saveServerSettings.mockResolvedValue("invalid_value");
    fireEvent.change(box(/Your Terms of Service address/), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(document.body.textContent).toContain("An address starts with https://"));
  });
});

describe("the Server page: retention, storage and video size", () => {
  it("shows each number in a unit people use, with what is in force and where it comes from", async () => {
    await open(group({ "server.inbox_retention_days": { source: "env", has_value: true, value: "90" }, "server.media_max_bytes": saved("52428800") }));
    expect(screen.getByLabelText("Keep inbox items for this many days (days)")).toBeTruthy();
    expect(box(/Keep inbox items/).value).toBe("90");
    expect(screen.getByTestId("in-use-server.inbox_retention_days").textContent).toBe("In use now: 90 days (set by the server's own settings).");
    // Nothing set: the box is empty (the default applies) and the line says the default.
    expect(box(/Upload storage each team may use/).value).toBe("");
    expect(screen.getByTestId("in-use-server.team_storage_bytes").textContent).toBe("In use now: 5 GB (the default).");
    // Bytes in, MB out.
    expect(box(/Largest video a post may carry/).value).toBe("50");
    expect(screen.getByTestId("in-use-server.media_max_bytes").textContent).toBe("In use now: 50 MB (saved here).");
  });

  it("says the video size waits for a restart, and the others do not", async () => {
    await open(group({ "server.media_max_bytes": saved("52428800") }, { restart_pending: true }));
    expect(screen.getByTestId("restart-pending").textContent).toContain("The API server uses it after its next restart. Everything else here already applies.");
    const media = screen.getByLabelText(/Largest video/).closest("div")!;
    expect(within(media).getByText(/Takes effect after the server restarts/)).toBeTruthy();
    const days = screen.getByLabelText(/Keep inbox items/).closest("div")!;
    expect(within(days).queryByText(/Takes effect after the server restarts/)).toBeNull();
  });

  it("sends the numbers the way brain keeps them", async () => {
    await open(group());
    api.saveServerSettings.mockResolvedValue({ groups: [group()] });
    fireEvent.change(box(/Keep inbox items/), { target: { value: "730" } });
    fireEvent.change(box(/Upload storage each team may use/), { target: { value: "2.5" } });
    fireEvent.change(box(/Largest video a post may carry/), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalled());
    const sent = api.saveServerSettings.mock.calls[0][0] as Record<string, string>;
    expect(sent["server.inbox_retention_days"]).toBe("730");
    expect(sent["server.team_storage_bytes"]).toBe("2684354560");
    expect(sent["server.media_max_bytes"]).toBe("524288000");
  });

  it("sends an empty box as empty, so the saved value goes and the default applies", async () => {
    await open(group({ "server.inbox_retention_days": saved("30") }));
    api.saveServerSettings.mockResolvedValue({ groups: [group()] });
    fireEvent.change(box(/Keep inbox items/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalled());
    expect((api.saveServerSettings.mock.calls[0][0] as Record<string, string>)["server.inbox_retention_days"]).toBe("");
  });

  it("sends an untouched number exactly as saved, though the box shows it rounded", async () => {
    await open(group({ "server.team_storage_bytes": saved("5000000000") }));
    api.saveServerSettings.mockResolvedValue({ groups: [group()] });
    expect(box(/Upload storage each team may use/).value).toBe("4.657");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalled());
    expect((api.saveServerSettings.mock.calls[0][0] as Record<string, string>)["server.team_storage_bytes"]).toBe("5000000000");
  });

  it("sends something that is not a number as typed, for brain to refuse", async () => {
    await open(group());
    api.saveServerSettings.mockResolvedValue("invalid_value");
    fireEvent.change(box(/Largest video a post may carry/), { target: { value: "huge" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalled());
    expect((api.saveServerSettings.mock.calls[0][0] as Record<string, string>)["server.media_max_bytes"]).toBe("huge");
  });

  it("states the limit of the reverse proxy and of the web app in the help for the video size", async () => {
    // brain's own help text is shown as it comes; the page adds nothing that could disagree with it
    const g = group();
    g.settings[5].help = "A reverse proxy or CDN in front of the server can refuse a bigger one.";
    await open(g);
    expect(screen.getByText(/reverse proxy or CDN in front of the server/)).toBeTruthy();
  });
});

describe("shortening how long inbox items are kept", () => {
  it("asks before the save, says what will be deleted, and sends nothing until the answer is yes", async () => {
    await open(group());
    api.saveServerSettings.mockResolvedValue({ groups: [group({ "server.inbox_retention_days": saved("30") })] });
    fireEvent.change(box(/Keep inbox items/), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("dialog", { name: "Save this change?" });
    expect(dialog.textContent).toContain("inbox items older than 30 days are deleted for good");
    expect(dialog.textContent).toContain("Today the limit is 365 days.");
    expect(dialog.textContent).toContain("This cannot be undone.");
    expect(api.saveServerSettings).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.saveServerSettings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Yes, save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledTimes(1));
    expect((api.saveServerSettings.mock.calls[0][0] as Record<string, string>)["server.inbox_retention_days"]).toBe("30");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("does not ask for a longer time, an unchanged one, or an unrelated save", async () => {
    await open(group({ "server.inbox_retention_days": saved("30") }));
    api.saveServerSettings.mockResolvedValue({ groups: [group({ "server.inbox_retention_days": saved("30") })] });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.change(box(/Keep inbox items/), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks the same before a removal, with what the server's own setting says", async () => {
    await open(group({ "server.inbox_retention_days": { ...saved("730"), fallback: "90" } }));
    fireEvent.click(screen.getByRole("button", { name: "Remove the saved keep inbox items for this many days" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("inbox items older than 90 days are deleted for good");
    expect(api.removeServerSetting).not.toHaveBeenCalled();
  });

  it("says nothing of deleting when a removal keeps items longer", async () => {
    await open(group({ "server.inbox_retention_days": { ...saved("30"), fallback: "365" } }));
    fireEvent.click(screen.getByRole("button", { name: "Remove the saved keep inbox items for this many days" }));
    expect((await screen.findByRole("dialog")).textContent).not.toContain("deleted for good");
  });

  it("reads an emptied box as the server's own setting, not the default", () => {
    const g = group({ "server.inbox_retention_days": { ...saved("0"), fallback: "30" } });
    expect(retentionQuestion(g, { "server.inbox_retention_days": "" })).toContain("older than 30 days");
  });

  it("works out when a save would delete more than it does today", () => {
    const g = (value: string | null, source: "saved" | "none" = "saved") => group({ "server.inbox_retention_days": value === null ? {} : { source, has_value: true, value } });
    const send = (days: string) => ({ "server.inbox_retention_days": days });
    // From the default of 365.
    expect(retentionQuestion(g(null), send("30"))).toContain("older than 30 days");
    expect(retentionQuestion(g(null), send("365"))).toBeNull();
    expect(retentionQuestion(g(null), send("730"))).toBeNull();
    expect(retentionQuestion(g(null), send(""))).toBeNull();
    // Keeping everything is the longest time there is.
    expect(retentionQuestion(g("0"), send("90"))).toContain("Today nothing is deleted.");
    expect(retentionQuestion(g("30"), send("0"))).toBeNull();
    // Clearing a saved shorter-than-default value goes back to 365, which is longer.
    expect(retentionQuestion(g("30"), send(""))).toBeNull();
    // Clearing a saved "keep everything" goes back to 365, which deletes.
    expect(retentionQuestion(g("0"), send(""))).toContain("older than 365 days");
    // Something that is not a number is left for brain to refuse.
    expect(retentionQuestion(g(null), send("lots"))).toBeNull();
  });
});

describe("what the page says of Terms and Privacy", () => {
  it("reads a switch with nothing set as on", () => {
    expect(legalState(group()).asked).toBe(true);
    expect(legalState(group({ "server.terms_required": saved("false") })).asked).toBe(false);
    expect(legalState(group({ "server.terms_required": { source: "env", has_value: true, value: "true" } })).asked).toBe(true);
  });

  it("lists the addresses still missing", () => {
    expect(legalState(group()).missing).toEqual(["Terms of Service", "Privacy Policy"]);
    expect(legalState(group(own)).missing).toEqual([]);
    expect(legalState(group({ "server.privacy_url": saved("https://example.com/privacy") })).missing).toEqual(["Terms of Service"]);
  });

  it("words the badge for each state", () => {
    expect(badgeText(group())).toEqual({ text: "Asked to accept, but showing the hosted SocialReins texts", on: false });
    expect(badgeText(group(own, { configured: true })).on).toBe(true);
    expect(badgeText(group({ "server.terms_required": saved("false") }, { configured: true })).on).toBe(false);
    // The hosted service: asked, no addresses, nothing wrong.
    expect(badgeText(group({}, { configured: true })).text).toBe("Asked to accept Terms and a Privacy Policy");
  });
});
