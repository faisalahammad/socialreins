import { describe, expect, it } from "vitest";
import type { AdminList, ServerSettings, SocialApp } from "@/lib/admin";
import { readSkipped, setupLeft, setupSteps, SKIPPED_KEY, writeSkipped } from "@/lib/setup";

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
const mail = (provider: "resend" | "smtp" | "log", storage: "bucket" | "disk" = "disk", ai = false, site = false, monitoring = false): ServerSettings => ({
  groups: [
    { group: "email", label: "Email", help: "", configured: provider !== "log", provider, settings: [] },
    { group: "storage", label: "Media storage", help: "", provider: storage, restart_pending: false, settings: [] },
    { group: "ai", label: "AI", help: "", configured: ai, settings: [] },
    { group: "site", label: "Spam protection and contact", help: "", configured: site, restart_pending: false, settings: [] },
    { group: "monitoring", label: "Error tracking (Sentry)", help: "", configured: monitoring, restart_pending: false, settings: [] },
  ],
});

describe("set up your server", () => {
  it("lists the steps in order, each with the page that does it", () => {
    const steps = setupSteps(firstUser, [app(false)], mail("log"));
    expect(steps.map((s) => [s.id, s.href, s.required])).toEqual([
      ["admins", "/admin/admins", true],
      ["email", "/admin/settings/email", true],
      ["apps", "/admin/settings/apps", true],
      ["storage", "/admin/settings/storage", false],
      ["ai", "/admin/settings/ai", false],
      ["site", "/admin/settings/site", false],
      ["monitoring", "/admin/settings/monitoring", false],
    ]);
  });

  it("counts a step done once an admin is named, mail is set up and a network has an app", () => {
    expect(setupSteps(firstUser, [app(false)], mail("log")).map((s) => s.done)).toEqual([false, false, false, false, false, false, false]);
    expect(setupSteps(named, [app(false)], mail("log")).map((s) => s.done)).toEqual([true, false, false, false, false, false, false]);
    expect(setupSteps(firstUser, [app(false)], mail("resend")).map((s) => s.done)).toEqual([false, true, false, false, false, false, false]);
    expect(setupSteps(firstUser, [app(true), app(false)], mail("smtp")).map((s) => s.done)).toEqual([false, true, true, false, false, false, false]);
    expect(setupSteps(named, [app(true)], mail("resend")).map((s) => s.done)).toEqual([true, true, true, false, false, false, false]);
  });

  it("counts media storage done once a bucket is in use, and never requires it", () => {
    expect(setupSteps(named, [app(true)], mail("resend", "bucket")).find((s) => s.id === "storage")).toMatchObject({ done: true, required: false });
    expect(setupSteps(named, [app(true)], mail("resend", "disk")).find((s) => s.id === "storage")).toMatchObject({ done: false, required: false });
  });

  it("counts AI done once the server has a key, and never requires it", () => {
    expect(setupSteps(named, [app(true)], mail("resend", "disk", true)).find((s) => s.id === "ai")).toMatchObject({ done: true, required: false });
    expect(setupSteps(named, [app(true)], mail("resend")).find((s) => s.id === "ai")).toMatchObject({ done: false, required: false });
  });

  it("counts the bot check done once Turnstile is on, and never requires it", () => {
    expect(setupSteps(named, [app(true)], mail("resend", "disk", false, true)).find((s) => s.id === "site")).toMatchObject({ done: true, required: false });
    expect(setupSteps(named, [app(true)], mail("resend")).find((s) => s.id === "site")).toMatchObject({ done: false, required: false });
  });

  it("leaves only the required steps not done", () => {
    expect(setupLeft(setupSteps(firstUser, [app(false)], mail("log"))).map((s) => s.id)).toEqual(["admins", "email", "apps"]);
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend")))).toEqual([]);
    const optional = setupSteps(named, [app(false)], mail("log")).map((s) => ({ ...s, required: s.id === "admins" }));
    expect(setupLeft(optional)).toEqual([]);
  });

  it("lists error tracking as an optional step that is done only once a DSN is set", () => {
    const step = (monitoring: boolean, skipped: string[] = []) => setupSteps(named, [app(true)], mail("resend", "disk", false, false, monitoring), skipped).find((s) => s.id === "monitoring")!;
    expect(step(false)).toMatchObject({ title: "Error tracking (optional)", done: false, required: false, skippable: true, skipped: false });
    expect(step(true)).toMatchObject({ done: true, required: false });
    expect(step(false, ["monitoring"])).toMatchObject({ done: false, skipped: true, required: false });
  });

  it("never nags about error tracking: it is not counted whether it is done, skipped or neither", () => {
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend")))).toEqual([]);
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend"), ["monitoring"]))).toEqual([]);
    // Even a server missing everything else only counts the required steps.
    expect(setupLeft(setupSteps(firstUser, [app(false)], mail("log"))).map((s) => s.id)).not.toContain("monitoring");
  });

  it("keeps what an admin skipped in the browser, and survives a browser that will not keep it", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(readSkipped(storage)).toEqual([]);
    expect(writeSkipped(storage, "monitoring")).toEqual(["monitoring"]);
    expect(writeSkipped(storage, "monitoring")).toEqual(["monitoring"]);
    expect(readSkipped(storage)).toEqual(["monitoring"]);
    store.set(SKIPPED_KEY, "not json");
    expect(readSkipped(storage)).toEqual([]);
    store.set(SKIPPED_KEY, JSON.stringify(["a", 3, null]));
    expect(readSkipped(storage)).toEqual(["a"]);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readSkipped(broken)).toEqual([]);
    expect(writeSkipped(broken, "monitoring")).toEqual(["monitoring"]);
    expect(readSkipped(null)).toEqual([]);
  });
});
