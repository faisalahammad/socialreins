// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerSetting, ServerSettingGroup, SocialApp } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));
vi.mock("@/components/app-shell", () => ({ useSession: () => ({ user: { email: "boss@example.com" } }) }));
// The confirm dialog is a modal of its own: here it is one button that confirms.
vi.mock("@/components/dialog", () => ({
  ConfirmDialog: ({ title, onConfirm }: { title: string; onConfirm: () => void }) => (
    <div role="dialog" aria-label={title}>
      <button onClick={onConfirm}>Yes, remove</button>
    </div>
  ),
}));

const api = vi.hoisted(() => ({
  getServerSettings: vi.fn(),
  saveServerSettings: vi.fn(),
  removeServerSetting: vi.fn(),
  listSocialApps: vi.fn(),
  saveSocialApp: vi.fn(),
  removeSocialApp: vi.fn(),
}));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { AdminEmail } from "@/components/admin-email";
import { AdminApps } from "@/components/admin-apps";

const setting = (over: Partial<ServerSetting>): ServerSetting => ({
  key: "x",
  label: "X",
  help: "",
  secret: false,
  env: "X",
  restart: false,
  source: "none",
  has_value: false,
  value: null,
  masked: null,
  ...over,
});

const aiGroup = (key?: Partial<ServerSetting>): ServerSettingGroup => ({
  group: "ai",
  label: "AI",
  help: "",
  configured: true,
  settings: [
    setting({ key: "ai.anthropic_api_key", label: "Anthropic API key", secret: true, source: "saved", has_value: true, masked: "••••••••wxyz", ...key }),
    setting({ key: "ai.daily_cap", label: "AI calls a team may use each day", source: "saved", has_value: true, value: "50" }),
  ],
});

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
});
afterEach(cleanup);

const openGroup = async (g: ServerSettingGroup) => {
  api.getServerSettings.mockResolvedValue({ groups: [g] });
  render(<AdminSettingsGroup group={g.group} intro="Intro" />);
  await screen.findByRole("button", { name: "Save" });
};

describe("a settings page shows a saved secret only as its mask", () => {
  it("shows the mask read-only and offers Replace, with nothing that reveals the secret", async () => {
    await openGroup(aiGroup());
    const box = screen.getByLabelText("Anthropic API key") as HTMLInputElement;
    expect(box.value).toBe("••••••••wxyz");
    expect(box.readOnly).toBe(true);
    expect(document.querySelectorAll('input[type="password"]').length).toBe(0);
    expect(screen.getByRole("button", { name: "Replace Anthropic API key" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /show|reveal|copy/i })).toBeNull();
  });

  it("keeps the saved secret when Save is pressed with the box shut", async () => {
    await openGroup(aiGroup());
    api.saveServerSettings.mockResolvedValue({ groups: [aiGroup()] });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalled());
    // The plain setting goes; the secret is not in the body at all.
    expect(api.saveServerSettings).toHaveBeenCalledWith({ "ai.daily_cap": "50" });
  });

  it("keeps it when Replace was opened and nothing was typed, and Cancel closes it again", async () => {
    await openGroup(aiGroup());
    api.saveServerSettings.mockResolvedValue({ groups: [aiGroup()] });
    fireEvent.click(screen.getByRole("button", { name: "Replace Anthropic API key" }));
    expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledWith({ "ai.daily_cap": "50" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace Anthropic API key" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep the saved Anthropic API key" }));
    expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).value).toBe("••••••••wxyz");
  });

  it("sends a new secret once it is typed, then shows the new mask in a shut box", async () => {
    await openGroup(aiGroup());
    api.saveServerSettings.mockResolvedValue({ groups: [aiGroup({ masked: "••••••••9999" })] });
    fireEvent.click(screen.getByRole("button", { name: "Replace Anthropic API key" }));
    fireEvent.change(screen.getByLabelText("Anthropic API key"), { target: { value: " sk-ant-new-key-9999 " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledWith({ "ai.anthropic_api_key": "sk-ant-new-key-9999", "ai.daily_cap": "50" }));
    await waitFor(() => expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).value).toBe("••••••••9999"));
    expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).readOnly).toBe(true);
    // What was typed is not left anywhere on the page.
    expect(document.body.innerHTML).not.toContain("sk-ant-new-key");
  });

  it("removes the saved secret after a confirmation", async () => {
    await openGroup(aiGroup());
    api.removeServerSetting.mockResolvedValue({ groups: [aiGroup({ source: "none", has_value: false, masked: null })] });
    fireEvent.click(screen.getByRole("button", { name: "Remove the saved anthropic api key" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yes, remove" }));
    await waitFor(() => expect(api.removeServerSetting).toHaveBeenCalledWith("ai.anthropic_api_key"));
    // Nothing saved now: an open password box, no mask.
    await waitFor(() => expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).type).toBe("password"));
  });

  it("is an open password box while nothing is set", async () => {
    await openGroup(aiGroup({ source: "none", has_value: false, masked: null }));
    const box = screen.getByLabelText("Anthropic API key") as HTMLInputElement;
    expect(box.type).toBe("password");
    expect(box.readOnly).toBe(false);
  });

  it("masks a secret that comes from the server's own settings, and says so", async () => {
    await openGroup(aiGroup({ source: "env" }));
    expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).value).toBe("••••••••wxyz");
    expect(document.body.textContent).toContain("set in the server's settings");
    // The server's own setting is not saved here, so there is nothing to remove.
    expect(screen.queryByRole("button", { name: /Remove the saved anthropic/ })).toBeNull();
  });

  it("falls back to dots when an older brain sends no mask", async () => {
    await openGroup(aiGroup({ masked: undefined }));
    expect((screen.getByLabelText("Anthropic API key") as HTMLInputElement).value).toBe("••••••••");
  });
});

describe("an identifier that looks like a key is shortened with an eye", () => {
  const dsn = "https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/2";
  const monitoring: ServerSettingGroup = {
    group: "monitoring",
    label: "Error tracking",
    help: "",
    settings: [setting({ key: "monitoring.sentry_dsn", label: "Sentry DSN", source: "saved", has_value: true, value: dsn })],
  };

  it("shows the DSN shortened, reveals it on the eye, and saves it whole either way", async () => {
    await openGroup(monitoring);
    const box = screen.getByLabelText("Sentry DSN") as HTMLInputElement;
    expect(box.value).toBe("https://0123…cdef@o1.ingest.sentry.io/2");
    expect(document.body.innerHTML).not.toContain("456789abcdef0123");
    api.saveServerSettings.mockResolvedValue({ groups: [monitoring] });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledWith({ "monitoring.sentry_dsn": dsn }));
    fireEvent.click(screen.getByRole("button", { name: "Show Sentry DSN" }));
    expect(box.value).toBe(dsn);
  });
});

describe("the email page", () => {
  const smtp = "smtps://mailer:••••@smtp.example.com:465";
  const email: ServerSettingGroup = {
    group: "email",
    label: "Email",
    help: "",
    configured: true,
    provider: "smtp",
    settings: [
      setting({ key: "mail.resend_api_key", label: "Resend API key", secret: true }),
      setting({ key: "mail.smtp_url", label: "SMTP address", secret: true, source: "saved", has_value: true, masked: smtp }),
      setting({ key: "mail.from", label: "Send mail from", source: "saved", has_value: true, value: "Hi <hi@example.com>" }),
    ],
  };

  it("shows the mail server address with its password hidden, and Replace opens an empty box", async () => {
    api.getServerSettings.mockResolvedValue({ groups: [email] });
    render(<AdminEmail />);
    await screen.findByRole("button", { name: "Save" });
    const details = document.querySelector("details")!;
    details.open = true;
    const box = screen.getByLabelText("SMTP address") as HTMLInputElement;
    expect(box.value).toBe(smtp);
    expect(box.readOnly).toBe(true);
    // The Resend key has nothing saved: an open box.
    expect((screen.getByLabelText("Resend API key") as HTMLInputElement).type).toBe("password");
    api.saveServerSettings.mockResolvedValue({ groups: [email] });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveServerSettings).toHaveBeenCalledWith({ "mail.from": "Hi <hi@example.com>" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace SMTP address" }));
    expect((screen.getByLabelText("SMTP address") as HTMLInputElement).value).toBe("");
  });
});

describe("the social apps page", () => {
  const app = (over: Partial<SocialApp> = {}): SocialApp => ({
    provider: "meta",
    name: "Facebook and Instagram",
    configured: true,
    source: "saved",
    client_id: "123456789012345",
    has_secret: true,
    secret_masked: "••••••••0123",
    id_label: "App ID",
    secret_label: "App secret",
    redirect_uri: "https://brain.example.com/connect/meta/callback",
    redirect_uris: ["https://brain.example.com/connect/meta/callback"],
    docs_url: "https://developers.facebook.com/apps/",
    extra: [{ name: "webhook_verify_token", label: "Webhook verify token (optional)", set: true, masked: "••••••••" }],
    ...over,
  });

  it("shows the app secret and the verify token as masks, the ID shortened, and keeps the secret on a plain Save", async () => {
    api.listSocialApps.mockResolvedValue([app()]);
    render(<AdminApps />);
    await screen.findByRole("button", { name: "Save" });
    expect((screen.getByLabelText("App secret") as HTMLInputElement).value).toBe("••••••••0123");
    expect((screen.getByLabelText("App secret") as HTMLInputElement).readOnly).toBe(true);
    expect((screen.getByLabelText("Webhook verify token (optional)") as HTMLInputElement).value).toBe("••••••••");
    expect((screen.getByLabelText("App ID") as HTMLInputElement).value).toBe("1234…2345");
    api.saveSocialApp.mockResolvedValue(app());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    // The ID goes whole; no secret and no token, so brain keeps both.
    await waitFor(() => expect(api.saveSocialApp).toHaveBeenCalledWith("meta", { client_id: "123456789012345" }));
  });

  it("sends the new secret once Replace was used, and Remove asks first", async () => {
    api.listSocialApps.mockResolvedValue([app()]);
    render(<AdminApps />);
    await screen.findByRole("button", { name: "Save" });
    fireEvent.click(screen.getByRole("button", { name: "Replace App secret" }));
    fireEvent.change(screen.getByLabelText("App secret"), { target: { value: "new-secret-value" } });
    api.saveSocialApp.mockResolvedValue(app({ secret_masked: "••••••••alue" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveSocialApp).toHaveBeenCalledWith("meta", { client_id: "123456789012345", client_secret: "new-secret-value" }));
    await waitFor(() => expect((screen.getByLabelText("App secret") as HTMLInputElement).value).toBe("••••••••alue"));

    api.removeSocialApp.mockResolvedValue(app({ source: "none", configured: false, has_secret: false, secret_masked: null, client_id: null, extra: [{ name: "webhook_verify_token", label: "Webhook verify token (optional)", set: false, masked: null }] }));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yes, remove" }));
    await waitFor(() => expect(api.removeSocialApp).toHaveBeenCalledWith("meta"));
  });

  it("asks for the secret while the app comes from the server's settings, and shows only its end", async () => {
    api.listSocialApps.mockResolvedValue([app({ source: "env", extra: [] })]);
    render(<AdminApps />);
    await screen.findByRole("button", { name: "Save" });
    const box = screen.getByLabelText("App secret") as HTMLInputElement;
    expect(box.type).toBe("password");
    expect(box.required).toBe(true);
    expect(box.value).toBe("");
    expect(document.body.textContent).toContain("(••••••••0123)");
  });
});
