import { describe, expect, it } from "vitest";
import type { AdminList, ServerSettings, SignupSettings, SocialApp } from "@/lib/admin";
import { forgetSkipped, mergeSkipped, readSkipped, setupLeft, setupSteps, SKIPPED_KEY } from "@/lib/setup";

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
const mail = (provider: "resend" | "smtp" | "log", storage: "bucket" | "disk" = "disk", ai = false, site = false, monitoring = false, server = false): ServerSettings => ({
  groups: [
    { group: "email", label: "Email", help: "", configured: provider !== "log", provider, settings: [] },
    { group: "storage", label: "Media storage", help: "", provider: storage, restart_pending: false, settings: [] },
    { group: "ai", label: "AI", help: "", configured: ai, settings: [] },
    { group: "site", label: "Spam protection and contact", help: "", configured: site, restart_pending: false, settings: [] },
    { group: "monitoring", label: "Error tracking (Sentry)", help: "", configured: monitoring, restart_pending: false, settings: [] },
    { group: "server", label: "Server", help: "", configured: server, restart_pending: false, settings: [] },
  ],
});

describe("set up your server", () => {
  it("lists the steps in order, each with the page that does it", () => {
    const steps = setupSteps(firstUser, [app(false)], mail("log"), [], { signup: signup("env") });
    expect(steps.map((s) => [s.id, s.href, s.required])).toEqual([
      ["admins", "/admin/admins", true],
      ["signup", "/admin/settings", true],
      ["email", "/admin/settings/email", true],
      ["apps", "/admin/settings/apps", true],
      ["storage", "/admin/settings/storage", false],
      ["ai", "/admin/settings/ai", false],
      ["site", "/admin/settings/site", false],
      ["server", "/admin/settings/server", false],
      ["backup", "/docs/self-hosted/operate", false],
      ["monitoring", "/admin/settings/monitoring", false],
      ["diagnostics", "/admin/settings/diagnostics", false],
    ]);
  });

  it("counts a step done once an admin is named, mail is set up and a network has an app", () => {
    const doneIds = (steps: ReturnType<typeof setupSteps>) => steps.filter((s) => s.done).map((s) => s.id);
    expect(doneIds(setupSteps(firstUser, [app(false)], mail("log")))).toEqual([]);
    expect(doneIds(setupSteps(named, [app(false)], mail("log")))).toEqual(["admins"]);
    expect(doneIds(setupSteps(firstUser, [app(false)], mail("resend")))).toEqual(["email"]);
    expect(doneIds(setupSteps(firstUser, [app(true), app(false)], mail("smtp")))).toEqual(["email", "apps"]);
    expect(doneIds(setupSteps(named, [app(true)], mail("resend")))).toEqual(["admins", "email", "apps"]);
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

  it("lists the Server page as an optional step that is done once the Terms and Privacy Policy are sorted, and never counts it", () => {
    const step = (server: boolean, skipped: string[] = []) => setupSteps(named, [app(true)], mail("resend", "disk", false, false, false, server), skipped).find((s) => s.id === "server")!;
    expect(step(false)).toMatchObject({ title: "Terms, retention and upload size (optional)", href: "/admin/settings/server", done: false, required: false, skippable: true, skipped: false });
    expect(step(true)).toMatchObject({ done: true, required: false });
    expect(step(false, ["server"])).toMatchObject({ done: false, skipped: true });
    expect(setupLeft(setupSteps(firstUser, [app(false)], mail("log"))).map((s) => s.id)).not.toContain("server");
    // An older brain that has no such group: the step is simply not done.
    const old = mail("resend");
    old.groups = old.groups.filter((g) => g.group !== "server");
    expect(setupSteps(named, [app(true)], old).find((s) => s.id === "server")).toMatchObject({ done: false });
  });

  it("never nags about error tracking: it is not counted whether it is done, skipped or neither", () => {
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend")))).toEqual([]);
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend"), ["monitoring"]))).toEqual([]);
    // Even a server missing everything else only counts the required steps.
    expect(setupLeft(setupSteps(firstUser, [app(false)], mail("log"))).map((s) => s.id)).not.toContain("monitoring");
  });

  it("reads what an older version kept in the browser, once, and survives a browser that will not let it be read", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => void store.delete(k) };
    expect(readSkipped(storage)).toEqual([]);
    store.set(SKIPPED_KEY, JSON.stringify(["monitoring"]));
    expect(readSkipped(storage)).toEqual(["monitoring"]);
    forgetSkipped(storage);
    expect(store.has(SKIPPED_KEY)).toBe(false);
    store.set(SKIPPED_KEY, "not json");
    expect(readSkipped(storage)).toEqual([]);
    store.set(SKIPPED_KEY, JSON.stringify(["a", 3, null]));
    expect(readSkipped(storage)).toEqual(["a"]);
    const broken = { getItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(readSkipped(broken)).toEqual([]);
    expect(() => forgetSkipped(broken)).not.toThrow();
    expect(readSkipped(null)).toEqual([]);
  });

  it("merges two lists without repeats, the first list first", () => {
    expect(mergeSkipped(["email"], ["apps", "email"])).toEqual(["email", "apps"]);
    expect(mergeSkipped([], [])).toEqual([]);
  });
});


const signup = (source: "env" | "saved", env_set?: boolean): SignupSettings => ({ mode: "closed", domains: [], source, ...(env_set === undefined ? {} : { env_set }) });
const step = (steps: ReturnType<typeof setupSteps>, id: string) => steps.find((s) => s.id === id)!;

describe("a network counts as set up when an account is connected, or the admin needs no app (S5)", () => {
  it("is done once any account is connected, with or without an app saved here", () => {
    expect(step(setupSteps(named, [app(false)], mail("resend"), [], { accounts: 1 }), "apps")).toMatchObject({ done: true, required: true });
    expect(step(setupSteps(named, [app(false)], mail("resend"), [], { accounts: 0 }), "apps").done).toBe(false);
    expect(step(setupSteps(named, [app(false)], mail("resend"), [], { accounts: null }), "apps").done).toBe(false);
    expect(step(setupSteps(named, [app(false)], mail("resend")), "apps").done).toBe(false);
  });

  it("can be ticked 'I only use networks that need no app', and then stops counting", () => {
    const open = step(setupSteps(named, [app(false)], mail("resend")), "apps");
    expect(open).toMatchObject({ skippable: true, skipped: false, skipLabel: "I only use networks that need no app" });
    expect(open.text).toMatch(/Bluesky, Mastodon and Telegram/);
    const ticked = setupSteps(named, [app(false)], mail("resend"), ["apps"]);
    expect(step(ticked, "apps")).toMatchObject({ done: false, skipped: true });
    expect(setupLeft(ticked)).toEqual([]);
  });
});

describe("email can be skipped for a private trial that only uses the log", () => {
  it("offers 'I only use the log' and stops counting the step once it is chosen", () => {
    expect(step(setupSteps(named, [app(true)], mail("log")), "email")).toMatchObject({ required: true, skippable: true, skipped: false, skipLabel: "I only use the log" });
    expect(setupLeft(setupSteps(named, [app(true)], mail("log"))).map((s) => s.id)).toEqual(["email"]);
    expect(setupLeft(setupSteps(named, [app(true)], mail("log"), ["email"]))).toEqual([]);
  });

  it("does not hide the admins step: naming who runs the server stays required", () => {
    expect(step(setupSteps(firstUser, [app(true)], mail("resend"), ["email", "apps", "admins"]), "admins").skippable).toBeFalsy();
    expect(setupLeft(setupSteps(firstUser, [app(true)], mail("resend"), ["admins"])).map((s) => s.id)).toEqual(["admins"]);
  });
});

describe("decide who can sign up", () => {
  it("is a required step after the admins, done once a policy is saved, and left out when brain would not say", () => {
    const ids = (steps: ReturnType<typeof setupSteps>) => steps.map((s) => s.id);
    const open = setupSteps(named, [app(true)], mail("resend"), [], { signup: signup("env") });
    expect(ids(open).slice(0, 3)).toEqual(["admins", "signup", "email"]);
    expect(step(open, "signup")).toMatchObject({ title: "Decide who can sign up", href: "/admin/settings", required: true, done: false, skippable: true, skipLabel: "My .env already decides this" });
    expect(step(setupSteps(named, [app(true)], mail("resend"), [], { signup: signup("saved") }), "signup").done).toBe(true);
    expect(ids(setupSteps(named, [app(true)], mail("resend"), [], { signup: null }))).not.toContain("signup");
    expect(ids(setupSteps(named, [app(true)], mail("resend")))).not.toContain("signup");
  });

  it("keeps the banner up until it is saved or skipped", () => {
    const left = (skipped: string[], source: "env" | "saved") => setupLeft(setupSteps(named, [app(true)], mail("resend"), skipped, { signup: signup(source) })).map((s) => s.id);
    expect(left([], "env")).toEqual(["signup"]);
    expect(left([], "saved")).toEqual([]);
    expect(left(["signup"], "env")).toEqual([]);
  });

  it("is done, and says the .env decides, when the server's environment sets the rules (even to the default)", () => {
    const decided = step(setupSteps(named, [app(true)], mail("resend"), [], { signup: signup("env", true) }), "signup");
    expect(decided).toMatchObject({ done: true, href: "/admin/settings", required: true });
    expect(decided.text).toContain("Your server's .env decides this");
    // The link still opens the sign-up page, so the choice can be moved here.
    expect(decided.skipped).toBe(false);
  });

  it("is still open on a server where nothing is set or saved, or when an older brain does not say", () => {
    for (const signupFacts of [signup("env", false), signup("env")]) {
      const open = step(setupSteps(named, [app(true)], mail("resend"), [], { signup: signupFacts }), "signup");
      expect(open.done).toBe(false);
      expect(open.text).not.toContain("Your server's .env decides this");
    }
  });

  it("does not count towards the banner once the environment decides", () => {
    const left = (facts: SignupSettings) => setupLeft(setupSteps(named, [app(true)], mail("resend"), [], { signup: facts })).map((s) => s.id);
    expect(left(signup("env", true))).toEqual([]);
    expect(left(signup("env", false))).toEqual(["signup"]);
    expect(left(signup("saved", false))).toEqual([]);
    expect(left(signup("saved", true))).toEqual([]);
  });
});

describe("back up your server", () => {
  it("is an optional step that opens the Operate guide, can be skipped, and is never counted", () => {
    const backup = step(setupSteps(named, [app(true)], mail("resend")), "backup");
    expect(backup).toMatchObject({ title: "Back up your server", href: "/docs/self-hosted/operate", required: false, skippable: true, skipped: false, done: false, skipLabel: "I already back up" });
    expect(backup.text).toMatch(/restore/i);
    expect(step(setupSteps(named, [app(true)], mail("resend"), ["backup"]), "backup").skipped).toBe(true);
    expect(setupLeft(setupSteps(firstUser, [app(false)], mail("log"))).map((s) => s.id)).not.toContain("backup");
  });

  it("offers the diagnostics page as an optional step that is never done by itself and can be skipped", () => {
    const steps = setupSteps(named, [app(true)], mail("resend"));
    const check = steps.find((s) => s.id === "diagnostics")!;
    expect(check).toMatchObject({ title: "Check your setup", href: "/admin/settings/diagnostics", required: false, done: false, skippable: true, skipped: false, action: "Run the checks", skipLabel: "I have checked" });
    expect(setupSteps(named, [app(true)], mail("resend"), ["diagnostics"]).find((s) => s.id === "diagnostics")!.skipped).toBe(true);
    // It never keeps the banner up.
    expect(setupLeft(setupSteps(named, [app(true)], mail("resend"))).map((s) => s.id)).not.toContain("diagnostics");
  });
});
