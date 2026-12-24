// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SocialApp } from "@/lib/admin";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin/settings/apps", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));
vi.mock("@/components/dialog", () => ({ ConfirmDialog: () => null }));

const api = vi.hoisted(() => ({
  listSocialApps: vi.fn(),
  saveSocialApp: vi.fn(),
  removeSocialApp: vi.fn(),
  saveSocialAppFlag: vi.fn(),
}));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminApps } from "@/components/admin-apps";
import { appDocsHref, newVerifyToken } from "@/lib/admin";

const meta = (over: Partial<SocialApp> = {}): SocialApp => ({
  provider: "meta",
  name: "Facebook and Instagram",
  configured: true,
  source: "saved",
  client_id: "123456789012345",
  has_secret: true,
  secret_masked: "••••••••0123",
  id_label: "App ID",
  secret_label: "App secret",
  redirect_uri: "https://api.example.com/connect/meta/callback",
  redirect_uris: ["https://api.example.com/connect/meta/callback"],
  docs_url: "https://developers.facebook.com/apps/",
  extra: [
    { name: "webhook_verify_token", label: "Webhook verify token", set: false, masked: null, required: true, in_use: false, help: "Required for the Inbox and automations." },
  ],
  webhook_uris: ["https://api.example.com/webhooks/meta"],
  scopes: ["pages_show_list", "pages_messaging"],
  notes: ["Until Meta approves these permissions through App Review, and the app is in Live mode, only people with a role on the app can connect."],
  flag: { label: "Meta approved the Human Agent feature", help: "Tick it once Meta approved your app for Human Agent.", on: false, source: "none" },
  ...over,
});

const linkedin = (over: Partial<SocialApp> = {}): SocialApp => ({
  ...meta(),
  provider: "linkedin-pages",
  name: "LinkedIn Pages",
  id_label: "Client ID",
  secret_label: "Client secret",
  redirect_uri: "https://api.example.com/connect/linkedin-pages/callback",
  redirect_uris: ["https://api.example.com/connect/linkedin-pages/callback"],
  extra: [],
  webhook_uris: [],
  scopes: ["rw_organization_admin", "w_organization_social"],
  notes: ["A second LinkedIn app, for Company Pages."],
  flag: { label: "LinkedIn approved the Community Management API", help: "Tick it only after LinkedIn approved it.", on: false, source: "none" },
  ...over,
});

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
});
afterEach(cleanup);

describe("the Social apps cards", () => {
  it("show the webhook address with a copy button, the permissions to ask for and the review caveat", async () => {
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    const card = (await screen.findByRole("heading", { name: "Facebook and Instagram" })).closest("section") as HTMLElement;
    expect(within(card).getByText("https://api.example.com/webhooks/meta")).toBeTruthy();
    expect(within(card).getByRole("button", { name: "Copy the webhook address https://api.example.com/webhooks/meta" })).toBeTruthy();
    expect(within(card).getByText("pages_messaging")).toBeTruthy();
    expect(within(card).getByRole("button", { name: "Copy the permissions" })).toBeTruthy();
    expect(card.textContent).toContain("App Review");
    expect(card.textContent).toContain("Live mode");
    // The redirect address is still there, with its copy button.
    expect(within(card).getByRole("button", { name: "Copy the redirect URL https://api.example.com/connect/meta/callback" })).toBeTruthy();
    // And a link to the matching part of the guide.
    const guide = within(card).getByRole("link", { name: /guide/i }) as HTMLAnchorElement;
    expect(guide.getAttribute("href")).toBe("/docs/self-hosted/apps#facebook-and-instagram");
  });

  it("copies the webhook address to the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy the webhook address https://api.example.com/webhooks/meta" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://api.example.com/webhooks/meta"));
  });

  it("marks the verify token as needed for Meta and warns while none is set", async () => {
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    await screen.findByLabelText("Webhook verify token");
    expect(screen.getByText("Needed")).toBeTruthy();
    const warn = screen.getByRole("status", { name: "Verify token missing" });
    expect(warn.textContent).toContain("comments and messages");
  });

  it("does not warn when a token is already in use, and calls an optional one optional", async () => {
    api.listSocialApps.mockResolvedValue([
      meta({ extra: [{ name: "webhook_verify_token", label: "Webhook verify token", set: true, masked: "••••••••abcd", required: true, in_use: true, help: "x" }] }),
    ]);
    render(<AdminApps />);
    await screen.findByLabelText("Webhook verify token");
    expect(screen.queryByRole("status", { name: "Verify token missing" })).toBeNull();
  });

  it("generates a verify token, shows it once with a copy button, and saves it masked", async () => {
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    fireEvent.click(await screen.findByRole("button", { name: "Generate a verify token" }));
    const shown = screen.getByTestId("generated-token");
    const token = shown.textContent ?? "";
    expect(token).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(screen.getByRole("button", { name: "Copy the verify token" })).toBeTruthy();
    // Saved with the app, in the same call.
    api.saveSocialApp.mockResolvedValue(
      meta({ extra: [{ name: "webhook_verify_token", label: "Webhook verify token", set: true, masked: `••••••••${token.slice(-4)}`, required: true, in_use: true, help: "x" }] }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveSocialApp).toHaveBeenCalledWith("meta", { client_id: "123456789012345", extra: token }));
    // After the save the token is gone from the page: only its end shows.
    await waitFor(() => expect(screen.queryByTestId("generated-token")).toBeNull());
    expect(document.body.textContent).not.toContain(token);
    expect((screen.getByLabelText("Webhook verify token") as HTMLInputElement).value).toBe(`••••••••${token.slice(-4)}`);
  });

  it("makes a different token each time", () => {
    const a = newVerifyToken();
    const b = newVerifyToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("saves the Human Agent tick at once and says so", async () => {
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    const box = (await screen.findByRole("checkbox", { name: "Meta approved the Human Agent feature" })) as HTMLInputElement;
    expect(box.checked).toBe(false);
    api.saveSocialAppFlag.mockResolvedValue(meta({ flag: { label: "Meta approved the Human Agent feature", help: "x", on: true, source: "saved" } }));
    fireEvent.click(box);
    await waitFor(() => expect(api.saveSocialAppFlag).toHaveBeenCalledWith("meta", true));
    await waitFor(() => expect((screen.getByRole("checkbox", { name: "Meta approved the Human Agent feature" }) as HTMLInputElement).checked).toBe(true));
    expect(await screen.findByText(/Saved\./)).toBeTruthy();
  });

  it("keeps a generated token that is not saved yet when the tick is pressed", async () => {
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    fireEvent.click(await screen.findByRole("button", { name: "Generate a verify token" }));
    const token = screen.getByTestId("generated-token").textContent;
    api.saveSocialAppFlag.mockResolvedValue(meta({ flag: { label: "Meta approved the Human Agent feature", help: "x", on: true, source: "saved" } }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Meta approved the Human Agent feature" }));
    await screen.findByText(/It is on\./);
    expect(screen.getByTestId("generated-token").textContent).toBe(token);
  });

  it("shows a tick that comes from the server's settings as ticked, and says where it came from", async () => {
    api.listSocialApps.mockResolvedValue([linkedin({ flag: { label: "LinkedIn approved the Community Management API", help: "x", on: true, source: "env" } })]);
    render(<AdminApps />);
    const box = (await screen.findByRole("checkbox", { name: "LinkedIn approved the Community Management API" })) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(document.body.textContent).toContain("the server's own settings");
  });

  it("puts the tick back and says why when brain refuses", async () => {
    api.listSocialApps.mockResolvedValue([linkedin()]);
    api.saveSocialAppFlag.mockResolvedValue("forbidden");
    render(<AdminApps />);
    const box = (await screen.findByRole("checkbox", { name: "LinkedIn approved the Community Management API" })) as HTMLInputElement;
    fireEvent.click(box);
    await screen.findByText("You don't have access to the admin panel.");
    expect((screen.getByRole("checkbox", { name: "LinkedIn approved the Community Management API" }) as HTMLInputElement).checked).toBe(false);
  });

  it("says that Bluesky, Mastodon and Telegram need no app", async () => {
    api.listSocialApps.mockResolvedValue([meta()]);
    render(<AdminApps />);
    await screen.findByRole("heading", { name: "Facebook and Instagram" });
    expect(document.body.textContent).toContain("Bluesky, Mastodon and Telegram need no app");
  });

  it("still draws a card from an older brain that sends none of the new fields", async () => {
    const old = meta();
    const bare = { ...old } as Partial<SocialApp>;
    for (const k of ["webhook_uris", "scopes", "notes", "flag"] as const) delete bare[k];
    bare.extra = [{ name: "webhook_verify_token", label: "Webhook verify token (optional)", set: false, masked: null }];
    api.listSocialApps.mockResolvedValue([bare]);
    render(<AdminApps />);
    await screen.findByLabelText("Webhook verify token (optional)");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText("Needed")).toBeNull();
  });

  it("links each network to its own part of the guide", () => {
    expect(appDocsHref("meta")).toBe("/docs/self-hosted/apps#facebook-and-instagram");
    expect(appDocsHref("google")).toBe("/docs/self-hosted/apps#youtube");
    expect(appDocsHref("x")).toBe("/docs/self-hosted/apps#x");
    expect(appDocsHref("threads")).toBe("/docs/self-hosted/apps#threads");
    expect(appDocsHref("unknown")).toBe("/docs/self-hosted/apps");
  });
});
