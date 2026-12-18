// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const me = (is_admin: boolean) => ({
  user: { id: "u1", email: "me@example.com", name: "Me", username: null, is_admin, current_team: { id: "t1", name: "Acme", code: "acme22", slug: null, role: "owner", nav_counts: true } },
});
let signedIn = me(true);
let path = "/t/acme22/home";

vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  getMe: async () => signedIn,
  termsGate: () => null,
}));
vi.mock("@/lib/billing", async (original) => ({ ...(await original<typeof import("@/lib/billing")>()), loadBilling: async () => ({ kind: "error" }) }));

import { AppShell } from "@/components/app-shell";
import { siteCommands } from "@/lib/palette";

beforeEach(() => {
  signedIn = me(true);
  path = "/t/acme22/home";
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// The foot of the sidebar (and of the phone menu, which is the same element): Install app, the two links, the account.
const foot = () => document.querySelector<HTMLElement>("#app-menu > div:last-child")!;
const names = () => [...foot().querySelectorAll<HTMLElement>("a, button")].map((e) => e.getAttribute("aria-label") || e.textContent?.replace(/\s+/g, " ").trim());
async function shell(at: string, admin = false) {
  path = at;
  render(<AppShell admin={admin}>page</AppShell>);
  await waitFor(() => expect(foot().querySelector("[data-account]")).toBeTruthy());
}
const link = (name: string) => within(foot()).queryByRole("link", { name });

describe("the sidebar foot", () => {
  it("in the app shows Install app, Admin console, Home page, then the account, in that order, to an admin", async () => {
    await shell("/t/acme22/home");
    expect(names().slice(0, 3)).toEqual(["Install app", "Admin console", "Home page"]);
    // The account comes after both links.
    expect(link("Home page")!.compareDocumentPosition(foot().querySelector("[data-account]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link("Admin console")?.getAttribute("href")).toBe("/admin");
    expect(link("Home page")?.getAttribute("href")).toBe("/");
    expect(link("Back to the app")).toBeNull();
  });

  it("in the admin console says Back to the app, to the team's home, in the same place", async () => {
    await shell("/admin", true);
    expect(names().slice(0, 3)).toEqual(["Install app", "Back to the app", "Home page"]);
    expect(link("Back to the app")?.getAttribute("href")).toBe("/t/acme22/home");
    expect(link("Admin console")).toBeNull();
    // Not a page of the nav: nothing in the foot is marked as the current page, inside the admin console either.
    expect(foot().querySelector("[aria-current]")).toBeNull();
  });

  it("shows a person who is not an admin no admin link, in the app or the admin console", async () => {
    signedIn = me(false);
    await shell("/t/acme22/home");
    expect(link("Admin console")).toBeNull();
    expect(link("Back to the app")).toBeNull();
    expect(names().slice(0, 2)).toEqual(["Install app", "Home page"]);
  });

  it("gives everyone the Home page link, to the landing page, in the same tab", async () => {
    signedIn = me(false);
    await shell("/t/acme22/home");
    const home = link("Home page")!;
    expect(home.getAttribute("href")).toBe("/");
    expect(home.getAttribute("target")).toBeNull();
  });

  it("gives each link an icon, and never marks either as the current page", async () => {
    await shell("/t/acme22/home");
    for (const name of ["Admin console", "Home page"]) {
      expect(link(name)!.querySelector("svg")).toBeTruthy();
      expect(link(name)!.hasAttribute("aria-current")).toBe(false);
    }
    // They look like the Install app button: same height, and on a phone a 44px target.
    expect(link("Home page")!.className).toContain("h-8");
    expect(link("Home page")!.className).toContain("max-md:min-h-11");
  });

  it("keeps their names and a tooltip on the icon rail", async () => {
    localStorage.setItem("sidebar-collapsed", "1");
    await shell("/t/acme22/home");
    await waitFor(() => expect(link("Home page")?.getAttribute("data-tip")).toBe("Home page"));
    expect(link("Admin console")?.getAttribute("data-tip")).toBe("Admin console");
    // The text stays for assistive tech.
    expect(link("Admin console")!.textContent).toBe("Admin console");
  });

  it("keeps the admin bar's link and the account menu's own entries, without a second admin link", async () => {
    await shell("/admin", true);
    expect(screen.getByRole("link", { name: "Leave the admin console" }).getAttribute("href")).toBe("/t/acme22/home");
    const menu = document.querySelector<HTMLElement>(".account-menu")!;
    expect(menu).toBeTruthy();
    expect(within(menu).queryByText(/Back to the app/)).toBeNull();
    expect(within(menu).queryByText(/Admin console/)).toBeNull();
    expect(within(menu).getByText("Keyboard shortcuts")).toBeTruthy();
  });
});

describe("the command palette entries for the site", () => {
  it("lists Home page for everyone, and Admin console only for an admin in the app", () => {
    expect(siteCommands(false, false).map((c) => c.label)).toEqual(["Home page"]);
    expect(siteCommands(true, false).map((c) => c.label)).toEqual(["Admin console", "Home page"]);
    expect(siteCommands(true, false).map((c) => c.href)).toEqual(["/admin", "/"]);
  });

  it("lists Back to the app instead in the admin console, and never to a non-admin", () => {
    expect(siteCommands(true, true).map((c) => [c.label, c.href])).toEqual([["Back to the app", "/home"], ["Home page", "/"]]);
    expect(siteCommands(false, true).map((c) => c.label)).toEqual(["Home page"]);
  });

  it("gives every entry its own id, none of them a nav page's", () => {
    const ids = [...siteCommands(true, false), ...siteCommands(true, true)].map((c) => c.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids.every((id) => !id.startsWith("p-/"))).toBe(true);
  });
});
