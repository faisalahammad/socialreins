import { describe, expect, it } from "vitest";
import type { AdminList, SocialApp } from "@/lib/admin";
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

describe("set up your server", () => {
  it("lists the steps in order, each with the page that does it", () => {
    const steps = setupSteps(firstUser, [app(false)]);
    expect(steps.map((s) => [s.id, s.href, s.required])).toEqual([
      ["admins", "/admin/admins", true],
      ["apps", "/admin/settings/apps", true],
    ]);
  });

  it("counts a step done once an admin is named and a network has an app", () => {
    expect(setupSteps(firstUser, [app(false)]).map((s) => s.done)).toEqual([false, false]);
    expect(setupSteps(named, [app(false)]).map((s) => s.done)).toEqual([true, false]);
    expect(setupSteps(firstUser, [app(true), app(false)]).map((s) => s.done)).toEqual([false, true]);
    expect(setupSteps(named, [app(true)]).map((s) => s.done)).toEqual([true, true]);
  });

  it("leaves only the required steps not done", () => {
    expect(setupLeft(setupSteps(firstUser, [app(false)])).map((s) => s.id)).toEqual(["admins", "apps"]);
    expect(setupLeft(setupSteps(named, [app(true)]))).toEqual([]);
    const optional = setupSteps(named, [app(false)]).map((s) => ({ ...s, required: s.id === "admins" }));
    expect(setupLeft(optional)).toEqual([]);
  });
});
