// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const me = (is_admin: boolean) => ({
  user: { id: "u1", email: "me@example.com", name: "Me", username: null, is_admin, current_team: { id: "t1", name: "Acme", code: "acme22", slug: null, role: "owner", nav_counts: true } },
});
let signedIn = me(true);
const replace = vi.fn();
let path = "/admin";

vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  getMe: async () => signedIn,
  termsGate: () => null,
}));
vi.mock("@/lib/billing", async (original) => ({ ...(await original<typeof import("@/lib/billing")>()), loadBilling: async () => ({ kind: "error" }) }));

import { AppShell, adminNav } from "@/components/app-shell";
import { AdminBar } from "@/components/admin-bar";

beforeEach(() => {
  signedIn = me(true);
  path = "/admin";
  replace.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the admin console's sidebar", () => {
  const items = adminNav.flatMap((g) => g.items);

  it("gives every item its own icon", () => {
    const icons = items.map((i) => i.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("lists the failed posts of every team", () => {
    expect(items.find((i) => i.href === "/admin/failed-posts")?.label).toBe("Failed posts");
  });

  it("gives every item its own address and name", () => {
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
    expect(new Set(items.map((i) => i.label)).size).toBe(items.length);
  });
});

describe("the admin warning bar", () => {
  it("says the changes are permanent and links to the app", () => {
    render(<AdminBar />);
    const bar = screen.getByRole("note", { name: "Admin console warning" });
    expect(bar.textContent).toMatch(/You are in the admin console\. Changes here apply to the whole server at once and are permanent\. Be careful\./);
    expect(screen.getByRole("link", { name: "Leave the admin console" }).getAttribute("href")).toMatch(/\/home$/);
    expect(bar.textContent).not.toContain(String.fromCharCode(8212));
  });

  it("has no way to dismiss it", () => {
    render(<AdminBar />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("publishes its height for the sidebar and the top bar, and takes it back on leaving", () => {
    const { unmount } = render(<AdminBar />);
    expect(document.documentElement.style.getPropertyValue("--admin-bar")).toMatch(/px$/);
    unmount();
    // Zero, not unset: the hidden admin shell keeps a `.admin-bar` in the page, and `html:has(.admin-bar)` would give the app a 2.25rem offset.
    expect(document.documentElement.style.getPropertyValue("--admin-bar")).toBe("0px");
  });

  it("shows on the admin shell", async () => {
    render(<AppShell admin>page</AppShell>);
    expect(screen.getByRole("note", { name: "Admin console warning" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("link", { name: "Waitlist" })).toBeTruthy());
    expect(screen.getByRole("note", { name: "Admin console warning" })).toBeTruthy();
  });

  it("does not show on the app shell", async () => {
    path = "/t/_/home";
    render(<AppShell>page</AppShell>);
    await waitFor(() => expect(screen.getAllByRole("link", { name: "Home" }).length).toBeGreaterThan(0));
    expect(screen.queryByRole("note", { name: "Admin console warning" })).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--admin-bar")).not.toMatch(/[1-9]/);
  });

  it("still sends a signed-in person who is not an admin to their team", async () => {
    signedIn = me(false);
    render(<AppShell admin>page</AppShell>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/t/_/home"));
  });
});
