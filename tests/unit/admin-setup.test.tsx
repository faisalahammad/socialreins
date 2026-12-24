// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminList, ConfigWarningItem, Overview, ServerSettings, SignupSettings, SocialApp } from "@/lib/admin";

const api = vi.hoisted(() => ({ listAdmins: vi.fn(), listSocialApps: vi.fn(), getServerSettings: vi.fn(), getOverview: vi.fn(), getSignupSettings: vi.fn(), getSetupState: vi.fn(), saveSetupState: vi.fn(), hideConfigWarning: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

const named: AdminList = { admins: [{ email: "boss@example.com", source: "saved", removable: true }], notice: null };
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
const settings = (mail: "resend" | "log"): ServerSettings => ({
  groups: [
    { group: "email", label: "Email", help: "", configured: mail !== "log", provider: mail, settings: [] },
    { group: "storage", label: "Media storage", help: "", provider: "disk", restart_pending: false, settings: [] },
    { group: "ai", label: "AI", help: "", configured: false, settings: [] },
    { group: "site", label: "Spam protection and contact", help: "", configured: false, restart_pending: false, settings: [] },
    { group: "monitoring", label: "Error tracking (Sentry)", help: "", configured: false, restart_pending: false, settings: [] },
  ],
});
const signup = (source: "env" | "saved", env_set?: boolean): SignupSettings => ({ mode: "closed", domains: [], source, ...(env_set === undefined ? {} : { env_set }) });
const overview = (accounts: number, config_warnings?: string[], config_warning_items?: ConfigWarningItem[]): Overview => ({ users: 1, new_users_7d: 0, teams: 1, accounts: { total: accounts, by_provider: {} }, posts: {}, waitlist: { total: 0, verified: 0, approved: 0, signed_up: 0 }, config_warnings, config_warning_items });
const warn = (id: string, text: string, hidden = false): ConfigWarningItem => ({ id, text, hidden });
// What brain answers to a hide or an undo: the whole list again, the older field leaving out the hidden ones.
const answer = (items: ConfigWarningItem[]) => ({ config_warnings: items.filter((i) => !i.hidden).map((i) => i.text), config_warning_items: items });
// What brain keeps: the same list for every page and browser.
let server: string[] = [];

// The module keeps the steps it read: a new copy for every "page".
async function pages() {
  vi.resetModules();
  return import("@/components/admin-setup");
}

beforeEach(() => {
  window.localStorage.clear();
  api.listAdmins.mockResolvedValue(named);
  api.listSocialApps.mockResolvedValue([app(false)]);
  api.getServerSettings.mockResolvedValue(settings("log"));
  api.getSignupSettings.mockResolvedValue(signup("env"));
  api.getOverview.mockResolvedValue(overview(0));
  server = [];
  api.getSetupState.mockImplementation(async () => ({ skipped: server }));
  api.saveSetupState.mockImplementation(async (skipped: string[]) => ((server = skipped), { skipped }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the setup banner", () => {
  it("counts the three open required steps on a trial server", async () => {
    const { SetupBanner } = await pages();
    render(<SetupBanner />);
    expect((await screen.findByTestId("setup-banner")).textContent).toContain("3 steps left.");
  });

  it("stops counting email and the network once they are skipped, on every page, and goes away with the last one", async () => {
    let { SetupChecklist, SetupBanner } = await pages();
    const first = render(<SetupChecklist />);
    fireEvent.click(await screen.findByRole("button", { name: "Skip: Set up email" }));
    fireEvent.click(await screen.findByRole("button", { name: "Skip: Set up a social network" }));
    first.unmount();
    // A later page of the same browser: a fresh module reads the same storage.
    ({ SetupChecklist, SetupBanner } = await pages());
    render(<SetupBanner />);
    expect((await screen.findByTestId("setup-banner")).textContent).toContain("1 step left.");
    cleanup();
    ({ SetupChecklist, SetupBanner } = await pages());
    render(
      <>
        <SetupBanner />
        <SetupChecklist />
      </>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Skip: Decide who can sign up" }));
    await waitFor(() => expect(screen.queryByTestId("setup-banner")).toBeNull());
    expect((screen.getByTestId("setup-checklist")).textContent).toContain("Everything this server needs is set up.");
  });

  it("does not count the sign-up step on a server whose .env sets the rules, and says so in the checklist", async () => {
    api.getSignupSettings.mockResolvedValue(signup("env", true));
    const { SetupBanner, SetupChecklist } = await pages();
    render(
      <>
        <SetupBanner />
        <SetupChecklist />
      </>,
    );
    // Email and the network are left; sign-up is decided.
    expect((await screen.findByTestId("setup-banner")).textContent).toContain("2 steps left.");
    const item = screen.getByText("Decide who can sign up").closest("li")!;
    expect(item.textContent).toContain("Done");
    expect(item.textContent).toContain("Your server's .env decides this");
    expect(within(item).queryByRole("button")).toBeNull();
    expect(within(item).getByRole("link", { name: "Open: Decide who can sign up" }).getAttribute("href")).toBe("/admin/settings");
  });

  it("still counts the sign-up step when nothing is set in the .env and nothing is saved", async () => {
    api.getSignupSettings.mockResolvedValue(signup("env", false));
    const { SetupBanner, SetupChecklist } = await pages();
    render(
      <>
        <SetupBanner />
        <SetupChecklist />
      </>,
    );
    expect((await screen.findByTestId("setup-banner")).textContent).toContain("3 steps left.");
    expect(screen.getByText("Decide who can sign up").closest("li")!.textContent).toContain("Needs setup");
  });

  it("is gone with one step left when only the .env-decided sign-up step was open", async () => {
    api.getSignupSettings.mockResolvedValue(signup("env", true));
    api.getServerSettings.mockResolvedValue(settings("resend"));
    api.getOverview.mockResolvedValue(overview(1));
    const { SetupBanner } = await pages();
    render(<SetupBanner />);
    await waitFor(() => expect(api.getOverview).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("setup-banner")).toBeNull();
  });

  it("is not shown for a server whose signup rules are saved, mail is set up and an account is connected", async () => {
    api.getSignupSettings.mockResolvedValue(signup("saved"));
    api.getServerSettings.mockResolvedValue(settings("resend"));
    api.getOverview.mockResolvedValue(overview(2));
    const { SetupBanner } = await pages();
    render(<SetupBanner />);
    await waitFor(() => expect(api.getOverview).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("setup-banner")).toBeNull();
  });
});

describe("what the checklist asks brain", () => {
  it("reads the overview only when no network app is saved", async () => {
    api.listSocialApps.mockResolvedValue([app(true)]);
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    await screen.findByTestId("setup-checklist");
    expect(api.getOverview).not.toHaveBeenCalled();
  });

  it("counts a connected account as the network step done", async () => {
    api.getOverview.mockResolvedValue(overview(1));
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const item = (await screen.findByText("Set up a social network")).closest("li")!;
    expect((item).textContent).toContain("Done");
    expect(item.querySelector("button")).toBeNull();
  });

  it("never nags on a read that failed: no overview means the step stays as it was, no sign-up rules means no sign-up step", async () => {
    api.getOverview.mockResolvedValue("forbidden");
    api.getSignupSettings.mockResolvedValue("network");
    const { SetupChecklist, SetupBanner } = await pages();
    render(
      <>
        <SetupBanner />
        <SetupChecklist />
      </>,
    );
    expect((await screen.findByTestId("setup-banner")).textContent).toContain("2 steps left.");
    expect(screen.queryByText("Decide who can sign up")).toBeNull();
  });

  it("shows nothing when the lists themselves cannot be read", async () => {
    api.listAdmins.mockResolvedValue("forbidden");
    const { SetupBanner } = await pages();
    render(<SetupBanner />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("setup-banner")).toBeNull();
  });
});

describe("the checklist's new steps", () => {
  it("offers 'I only use the log' and 'I only use networks that need no app', each saying why", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    expect((await screen.findByRole("button", { name: "Skip: Set up email" })).textContent).toContain("I only use the log");
    expect((screen.getByRole("button", { name: "Skip: Set up a social network" })).textContent).toContain("I only use networks that need no app");
    expect((screen.getByRole("button", { name: "Skip: Decide who can sign up" })).textContent).toContain("My .env already decides this");
  });

  it("opens the sign-up rules and the Operate guide from their steps", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    expect((await screen.findByRole("link", { name: "Set up: Decide who can sign up" })).getAttribute("href")).toBe("/admin/settings");
    expect((screen.getByRole("link", { name: "Read the guide: Back up your server" })).getAttribute("href")).toBe("/docs/self-hosted/operate");
  });

  it("calls the backup step optional, not 'needs setup', and lets it be skipped and taken back", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const item = (await screen.findByText("Back up your server")).closest("li")!;
    expect((item).textContent).toContain("Optional");
    fireEvent.click(screen.getByRole("button", { name: "Skip: Back up your server" }));
    await waitFor(() => expect(item.textContent).toContain("Skipped"));
    expect(screen.queryByRole("button", { name: "Skip: Back up your server" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Undo skip: Back up your server" }));
    await waitFor(() => expect(item.textContent).toContain("Optional"));
    expect(server).toEqual([]);
  });

  it("keeps the required steps that were not skipped as 'Needs setup'", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const item = (await screen.findByText("Set up email")).closest("li")!;
    expect((item).textContent).toContain("Needs setup");
    fireEvent.click(screen.getByRole("button", { name: "Skip: Set up email" }));
    await waitFor(() => expect(item.textContent).toContain("Skipped"));
  });
});

describe("skipped steps are kept on the server", () => {
  it("saves a skip for the server and shows it to another browser", async () => {
    let { SetupChecklist } = await pages();
    const first = render(<SetupChecklist />);
    fireEvent.click(await screen.findByRole("button", { name: "Skip: Set up email" }));
    await waitFor(() => expect(server).toEqual(["email"]));
    first.unmount();
    // Another browser: nothing in this one's storage, the same server.
    window.localStorage.clear();
    ({ SetupChecklist } = await pages());
    render(<SetupChecklist />);
    const item = (await screen.findByText("Set up email")).closest("li")!;
    expect(item.textContent).toContain("Skipped");
    fireEvent.click(screen.getByRole("button", { name: "Undo skip: Set up email" }));
    await waitFor(() => expect(server).toEqual([]));
  });

  it("keeps what another admin skipped since this page was read", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const skip = await screen.findByRole("button", { name: "Skip: Set up email" });
    server = ["backup"];
    fireEvent.click(skip);
    await waitFor(() => expect(server).toEqual(["backup", "email"]));
  });

  it("keeps both of two quick skips", async () => {
    const { skipSetupStep } = await pages();
    expect(await Promise.all([skipSetupStep("email"), skipSetupStep("backup")])).toEqual([true, true]);
    expect(server).toEqual(["email", "backup"]);
  });

  it("saves nothing when the server's list cannot be read first", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const skip = await screen.findByRole("button", { name: "Skip: Set up email" });
    api.getSetupState.mockResolvedValue("network");
    fireEvent.click(skip);
    expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
    expect(api.saveSetupState).not.toHaveBeenCalled();
  });

  it("takes over what this browser skipped before, once, and then forgets it", async () => {
    window.localStorage.setItem("sr-setup-skipped", JSON.stringify(["email", "backup"]));
    server = ["backup", "monitoring"];
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const item = (await screen.findByText("Set up email")).closest("li")!;
    expect(item.textContent).toContain("Skipped");
    expect(api.saveSetupState).toHaveBeenCalledTimes(1);
    expect(server).toEqual(["backup", "monitoring", "email"]);
    expect(window.localStorage.getItem("sr-setup-skipped")).toBeNull();
  });

  it("does not save again when the server already has everything this browser had", async () => {
    window.localStorage.setItem("sr-setup-skipped", JSON.stringify(["email"]));
    server = ["email"];
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    await screen.findByTestId("setup-checklist");
    expect(api.saveSetupState).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("sr-setup-skipped")).toBeNull();
  });

  it("keeps this browser's list, and still honours it, when the server will not take it yet", async () => {
    window.localStorage.setItem("sr-setup-skipped", JSON.stringify(["email"]));
    api.saveSetupState.mockResolvedValue("network");
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    const item = (await screen.findByText("Set up email")).closest("li")!;
    expect(item.textContent).toContain("Skipped");
    expect(window.localStorage.getItem("sr-setup-skipped")).toBe('["email"]');
  });

  it("says so, and changes nothing, when a skip cannot be saved", async () => {
    const { SetupChecklist } = await pages();
    render(<SetupChecklist />);
    api.saveSetupState.mockResolvedValue("network");
    fireEvent.click(await screen.findByRole("button", { name: "Skip: Set up email" }));
    expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
    expect((screen.getByText("Set up email").closest("li")!).textContent).toContain("Needs setup");
  });

  it("shows every step as open, and never nags, when the server's list cannot be read", async () => {
    api.getSetupState.mockResolvedValue("network");
    const { SetupBanner } = await pages();
    render(<SetupBanner />);
    expect((await screen.findByTestId("setup-banner")).textContent).toContain("3 steps left.");
  });
});

describe("what brain says is wrong with the server's settings", () => {
  it("shows each warning in a notice at the top of the admin home, with the guide's section on addresses", async () => {
    api.getOverview.mockResolvedValue(overview(0, ["BRAIN_URL is http but WEB_URL is https", "TRUST_PROXY is not true behind Railway's proxy"]));
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    const notice = await screen.findByTestId("config-warnings");
    expect(notice.textContent).toContain("2 settings on this server look wrong");
    expect(notice.textContent).toContain("BRAIN_URL is http but WEB_URL is https");
    expect(notice.textContent).toContain("TRUST_PROXY is not true");
    expect(screen.getByRole("link", { name: "how to put it on a domain" }).getAttribute("href")).toBe("/docs/self-hosted#domain");
  });

  it("says 'one setting' for one warning", async () => {
    api.getOverview.mockResolvedValue(overview(0, ["REVIEW_LOGIN_TOKEN is set"]));
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    expect((await screen.findByTestId("config-warnings")).textContent).toContain("One setting on this server looks wrong");
  });

  it.each([[overview(0, [])], [overview(0)], ["forbidden"]])("shows nothing when there is none, an older brain sends none, or the overview cannot be read", async (answer) => {
    api.getOverview.mockResolvedValue(answer);
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    await waitFor(() => expect(api.getOverview).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("config-warnings")).toBeNull();
  });

  it("reads the overview once for the notice and the checklist together", async () => {
    api.getOverview.mockResolvedValue(overview(0, ["x is wrong"]));
    const { ConfigWarnings, SetupChecklist } = await pages();
    render(
      <>
        <ConfigWarnings />
        <SetupChecklist />
      </>,
    );
    await screen.findByTestId("config-warnings");
    await screen.findByTestId("setup-checklist");
    expect(api.getOverview).toHaveBeenCalledTimes(1);
  });
});

describe("hiding a warning that is right for this server", () => {
  const stripe = warn("stripe_without_billing", "STRIPE_SECRET_KEY is set but BILLING_ENABLED is not");
  const review = warn("review_login_token", "REVIEW_LOGIN_TOKEN is set: remove it when the app review ends");

  it("offers 'Got it, hide this' on each warning and moves it under a collapsed 'hidden warnings' with Undo", async () => {
    api.getOverview.mockResolvedValue(overview(0, [stripe.text, review.text], [stripe, review]));
    api.hideConfigWarning.mockResolvedValue(answer([{ ...stripe, hidden: true }, review]));
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    const notice = await screen.findByTestId("config-warnings");
    expect(notice.textContent).toContain("2 settings on this server look wrong");
    expect(screen.queryByTestId("hidden-config-warnings")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Got it, hide this" })[0]);
    await waitFor(() => expect(screen.getByTestId("config-warnings").textContent).toContain("One setting on this server looks wrong"));
    expect(api.hideConfigWarning).toHaveBeenCalledWith("stripe_without_billing", true);
    expect(screen.getByTestId("config-warnings").textContent).not.toContain("STRIPE_SECRET_KEY");
    const hidden = screen.getByTestId("hidden-config-warnings") as HTMLDetailsElement;
    expect(hidden.open).toBe(false);
    expect(hidden.querySelector("summary")!.textContent).toBe("1 hidden warning");
    expect(hidden.textContent).toContain("STRIPE_SECRET_KEY is set but BILLING_ENABLED is not");
  });

  it("shows no yellow notice, only the collapsed list, when every warning is hidden, and brings one back with Undo", async () => {
    api.getOverview.mockResolvedValue(overview(0, [], [{ ...stripe, hidden: true }, { ...review, hidden: true }]));
    api.hideConfigWarning.mockResolvedValue(answer([stripe, { ...review, hidden: true }]));
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    const hidden = await screen.findByTestId("hidden-config-warnings");
    expect(screen.queryByTestId("config-warnings")).toBeNull();
    expect(hidden.querySelector("summary")!.textContent).toBe("2 hidden warnings");
    fireEvent.click(within(hidden).getAllByRole("button", { name: "Undo" })[0]);
    await waitFor(() => expect(screen.getByTestId("config-warnings").textContent).toContain("One setting on this server looks wrong"));
    expect(api.hideConfigWarning).toHaveBeenCalledWith("stripe_without_billing", false);
    expect(screen.getByTestId("hidden-config-warnings").querySelector("summary")!.textContent).toBe("1 hidden warning");
  });

  it("does not list or count a hidden warning in the notice", async () => {
    api.getOverview.mockResolvedValue(overview(0, [review.text], [{ ...stripe, hidden: true }, review]));
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    expect((await screen.findByTestId("config-warnings")).textContent).toContain("One setting on this server looks wrong");
    expect(screen.getAllByRole("button", { name: "Got it, hide this" })).toHaveLength(1);
  });

  it("says so, and changes nothing, when brain would not save the choice", async () => {
    api.getOverview.mockResolvedValue(overview(0, [stripe.text], [stripe]));
    api.hideConfigWarning.mockResolvedValue("network");
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    fireEvent.click(await screen.findByRole("button", { name: "Got it, hide this" }));
    expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
    expect(screen.getByTestId("config-warnings").textContent).toContain("STRIPE_SECRET_KEY");
    expect(screen.queryByTestId("hidden-config-warnings")).toBeNull();
  });

  it("keeps working with an older brain that sends only the lines: no buttons, nothing hidden", async () => {
    api.getOverview.mockResolvedValue(overview(0, ["TRUST_PROXY is not true"]));
    const { ConfigWarnings } = await pages();
    render(<ConfigWarnings />);
    expect((await screen.findByTestId("config-warnings")).textContent).toContain("TRUST_PROXY is not true");
    expect(screen.queryByRole("button", { name: "Got it, hide this" })).toBeNull();
    expect(screen.queryByTestId("hidden-config-warnings")).toBeNull();
  });

  it("keeps a hidden warning hidden when the admin home is opened again in the same session", async () => {
    api.getOverview.mockResolvedValue(overview(0, [stripe.text], [stripe]));
    api.hideConfigWarning.mockResolvedValue(answer([{ ...stripe, hidden: true }]));
    const { ConfigWarnings } = await pages();
    const first = render(<ConfigWarnings />);
    fireEvent.click(await screen.findByRole("button", { name: "Got it, hide this" }));
    await screen.findByTestId("hidden-config-warnings");
    first.unmount();
    render(<ConfigWarnings />);
    await screen.findByTestId("hidden-config-warnings");
    expect(screen.queryByTestId("config-warnings")).toBeNull();
  });
});
