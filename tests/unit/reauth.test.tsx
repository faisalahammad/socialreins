// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getMe: vi.fn(),
  sendMeLink: vi.fn(),
  setReauth: vi.fn(),
  signInWithPasskey: vi.fn(),
  getProviders: vi.fn(),
}));
vi.mock("@/lib/auth", () => auth);

import { confirmIdentity } from "@/components/reauth";

// jsdom has no <dialog> methods: showModal and close open and close the element, and close tells the page.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  auth.getProviders.mockReset();
  auth.sendMeLink.mockReset();
});
afterEach(async () => {
  // Cancel what a test left open: one confirmation at a time is shared, so the next test would wait for it.
  await act(async () => document.querySelectorAll("dialog").forEach((d) => d.close()));
  cleanup();
  document.body.innerHTML = "";
});

// Asks for a confirmation and leaves it open: the answer is never awaited, the dialog is only read.
async function ask(call: string, mail: boolean | null) {
  auth.getProviders.mockResolvedValue({ google: false, turnstileSiteKey: null, signup: null, mail });
  void confirmIdentity(call, async () => "ok");
  await screen.findByRole("heading", { name: "Confirm it's you" });
  await act(async () => {});
}

const buttons = () => [...document.querySelectorAll("dialog button")].map((b) => b.textContent);

describe("the confirm it's you dialog", () => {
  it("names an admin action by what it does, not as 'continue'", async () => {
    await ask("PUT /v1/admin/server-settings", true);
    expect(document.body.textContent).toContain("Confirm it's you to save this setting.");
  });

  it.each([
    ["DELETE /v1/admin/server-settings/storage.s3_bucket", "remove this setting"],
    ["PUT /v1/admin/settings/apps/meta", "save this social app"],
    ["DELETE /v1/admin/settings/apps/meta", "remove this social app"],
    ["PUT /v1/admin/settings/signup", "change who can sign up"],
    ["POST /v1/admin/admins", "add an admin"],
    ["DELETE /v1/admin/admins/a%40b.co", "remove an admin"],
    ["PUT /v1/admin/teams/ab12/plan", "give this team a plan"],
    ["POST /v1/admin/anything-else", "make this admin change"],
    ["PUT /v1/team/webhook", "save the webhook"],
  ])("%s asks to %s", async (call, what) => {
    await ask(call, true);
    expect(document.body.textContent).toContain(`Confirm it's you to ${what}.`);
  });

  it("offers an emailed link, passkey first, when the server sends mail", async () => {
    await ask("PUT /v1/admin/server-settings", true);
    expect(buttons()).toEqual(["Use passkey", "Email me a link", "Cancel"]);
    expect(document.body.textContent).not.toContain("server's log");
  });

  it("says the link is in the server's log, and keeps the passkey first, when the server has no mail", async () => {
    await ask("PUT /v1/admin/server-settings", false);
    expect(buttons()[0]).toBe("Use passkey");
    expect(buttons()).not.toContain("Email me a link");
    expect(buttons()).toContain("Get a link from the log");
    const text = document.body.textContent ?? "";
    expect(text).toContain("No email is set up on this server");
    expect(text).toContain("not emailed: it is in the server's log");
    expect(text).toContain("docker compose logs brain | grep -o 'http[^ \"\\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1");
  });

  it("after the link is made, does not claim it was emailed and still puts the passkey first", async () => {
    auth.sendMeLink.mockResolvedValue("ok");
    await ask("PUT /v1/admin/server-settings", false);
    const button = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === "Get a link from the log")!;
    await act(async () => button.click());
    await waitFor(() => expect(auth.sendMeLink).toHaveBeenCalled());
    const text = document.body.textContent ?? "";
    expect(text).toContain("The sign-in link is in the server's log");
    expect(text).not.toContain("We emailed you");
    expect(buttons().slice(0, 2)).toEqual(["Use passkey", "I opened the link"]);
  });

  it("keeps saying 'emailed' while brain cannot say whether it sends mail", async () => {
    auth.sendMeLink.mockResolvedValue("ok");
    await ask("PUT /v1/team/webhook", null);
    const button = [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === "Email me a link")!;
    await act(async () => button.click());
    await waitFor(() => expect(document.body.textContent).toContain("We emailed you a sign-in link."));
  });
});
