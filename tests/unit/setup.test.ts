import { describe, expect, it } from "vitest";
import type { AdminList, ServerSettings, SocialApp } from "@/lib/admin";
import { setupLeft, setupSteps } from "@/lib/setup";

const named: AdminList = { admins: [{ email: "boss@example.com", source: "saved", removable: true }], notice: null };
const firstUser: AdminList = { admins: [{ email: "first@example.com", source: "first_user", removable: false }], notice: "first_user" };
const app = (configured: boolean): SocialApp => ({
  provider: "x",
  name: "X",
  configured,
  source: configured ? "saved" : "none",
  client_id: configured ? "id" : null,
  has_secret: configured,
  id_label: "Client ID",
  secret_label: "Client secret",
  redirect_uri: "https://api.example.com/connect/x/callback",
  redirect_uris: ["https://api.example.com/connect/x/callback"],
  docs_url: "https://developer.x.com",
  extra: [],
});
const mail = (provider: "resend" | "smtp" | "log"): ServerSettings => ({
  groups: [{ group: "email", label: "Email", help: "", configured: provider !== "log", provider, settings: [] }],
});

describe("set up your server", () => {
  it("lists the steps in order, each with the page that does it", () => {
    const steps = setupSteps(firstUser, [app(false)], mail("log"));
    expect(steps.map((s) => [s.id, s.href, s.required])).toEqual([
      ["admins", "/admin/admins", true],
      ["email", "/admin/settings/email", true],
      ["apps", "/admin/settings/apps", true],
    ]);
  });

  it("counts a step done once an admin is named, mail is set up and a network has an app", () => {
    expect(setupSteps(firstUser, [app(false)], mail("log")).map((s) => s.done)).toEqual([false, false, false]);
    expect(setupSteps(named, [app(false)], mail("log")).map((s) => s.done)).toEqual([true, false, false]);
    expect(setupSteps(firstUser, [app(false)], mail("resend")).map((s) => s.done)).toEqual([false, true, false]);
    expect(setupSteps(firstUser, [app(true), app(false)], mail("smtp")).map((s) => s.done)).toEqual([false, true, true]);
    expect(setupSteps(named, [app(true)], mail("resend")).map((s) => s.done)).toEqual([true, true, true]);
  });

  it("leaves only the required steps not done", () => {
    expect(setupLeft(setupSteps(firstUser, [app(false)], mail("log"))).map((s) => s.id)).toEqual(["admins", "email", "apps"]);
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend")))).toEqual([]);
    const optional = setupSteps(named, [app(false)], mail("log")).map((s) => ({ ...s, required: s.id === "admins" }));
    expect(setupLeft(optional)).toEqual([]);
  });
});
