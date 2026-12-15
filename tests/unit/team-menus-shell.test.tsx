// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let role = "owner";
let path = "/t/acme22/home";

vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  getMe: async () => ({ user: { id: "u1", email: "me@example.com", name: "Me", username: null, is_admin: false, current_team: { id: "t1", name: "Acme", code: "acme22", slug: null, role, nav_counts: true } } }),
  termsGate: () => null,
}));
vi.mock("@/lib/billing", async (original) => ({ ...(await original<typeof import("@/lib/billing")>()), loadBilling: async () => ({ kind: "error" }) }));

import { AppShell } from "@/components/app-shell";
import { TeamArea } from "@/components/team-tabs";
import type { TeamMenuId } from "@/lib/team-menus";

beforeEach(() => {
  role = "owner";
  path = "/t/acme22/home";
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  HTMLElement.prototype.scrollIntoView ??= () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sidebar = () => screen.getByRole("navigation", { name: "App" });
const links = () => within(sidebar()).getAllByRole("link").map((a) => a.textContent?.trim());
const entry = (name: string) => within(sidebar()).queryByRole("link", { name });
// current: wait until the sidebar marks a page as current (not so for a member on a menu they have no entry for).
async function shell(at: string, as: string, menu?: TeamMenuId, current = true) {
  path = `/t/acme22${at}`;
  role = as;
  render(<AppShell>{menu ? <TeamArea menu={menu}>page</TeamArea> : "page"}</AppShell>);
  await waitFor(() => expect(entry("Team") ?? entry("Publishing rules") ?? entry("Accounts")).toBeTruthy());
  if (current) await waitFor(() => expect(sidebar().querySelector("[aria-current]")).toBeTruthy());
}

describe("the sidebar", () => {
  it("lists Accounts right after Posts, and the three team menus in Workspace", async () => {
    await shell("/posts", "owner");
    const l = links();
    expect(l.slice(0, 4)).toEqual(["Home", "Posts", "Accounts", "Calendar"]);
    const ws = l.indexOf("Sets");
    expect(l.slice(ws, ws + 4)).toEqual(["Sets", "Team", "Publishing rules", "Developers"]);
    expect(l.filter((x) => x === "Accounts")).toHaveLength(1);
  });

  it("points each menu at its first page the role can open, and drops a menu with none", async () => {
    await shell("/posts", "owner");
    expect(entry("Team")?.getAttribute("href")).toBe("/t/acme22/team");
    expect(entry("Publishing rules")?.getAttribute("href")).toBe("/t/acme22/team/approvals");
    expect(entry("Developers")?.getAttribute("href")).toBe("/t/acme22/team/tokens");
    cleanup();
    await shell("/posts", "member");
    expect(entry("Team")?.getAttribute("href")).toBe("/t/acme22/team");
    expect(entry("Publishing rules")?.getAttribute("href")).toBe("/t/acme22/review");
    expect(entry("Developers")).toBeNull();
    expect(links()).not.toContain("Developers");
  });

  it.each([
    ["/team", "Team"],
    ["/team/members", "Team"],
    ["/billing", "Team"],
    ["/team/danger", "Team"],
    ["/team/approvals", "Publishing rules"],
    ["/review", "Publishing rules"],
    ["/ai", "Publishing rules"],
    ["/team/automations", "Publishing rules"],
    ["/team/tokens", "Developers"],
    ["/team/webhooks", "Developers"],
    ["/team/chat", "Developers"],
    ["/connections", "Accounts"],
  ])("holds %s under %s alone", async (at, current) => {
    await shell(at, "owner");
    const on = [...sidebar().querySelectorAll('a[aria-current="page"]')].map((a) => a.textContent?.trim());
    expect(on).toEqual([current]);
  });
});

describe("a menu's tabs", () => {
  const tabs = (menu: string) => within(screen.getByRole("navigation", { name: menu })).getAllByRole("link").map((a) => a.textContent);

  it("show only that menu's own pages", async () => {
    await shell("/team/members", "owner", "team");
    expect(tabs("Team")).toEqual(["General", "Members", "Google Drive", "Plans", "Danger zone"]);
    expect(screen.queryByRole("navigation", { name: "Publishing rules" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Developers" })).toBeNull();
    expect(within(screen.getByRole("navigation", { name: "Team" })).getByRole("link", { name: "Members" }).getAttribute("aria-current")).toBe("page");
  });

  it("show a member no managers' tabs, and no Danger zone", async () => {
    await shell("/team/approvals", "member", "publishing");
    expect(tabs("Publishing rules")).toEqual(["Client review", "AI"]);
    cleanup();
    await shell("/team", "admin", "team");
    expect(tabs("Team")).toEqual(["General", "Members", "Google Drive", "Plans"]);
  });

  it("draw no tab row at all for a menu a member has no page of", async () => {
    await shell("/team/tokens", "member", "developers", false);
    expect(screen.getByText("page")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Developers" })).toBeNull();
  });
});
