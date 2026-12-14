// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminTeam, AdminUser, PageReport, SiteAdmin } from "@/lib/admin";

let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => search,
  usePathname: () => "/admin/users",
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/dialog", () => ({
  ConfirmDialog: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div role="dialog" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));
vi.mock("@/components/admin-setup", () => ({ setupChanged: vi.fn() }));

const api = vi.hoisted(() => ({
  listUsers: vi.fn(),
  listTeams: vi.fn(),
  listAdmins: vi.fn(),
  removeAdmin: vi.fn(),
  addAdmin: vi.fn(),
  listPageReports: vi.fn(),
}));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminTeamsList, AdminUsersList } from "@/components/admin-lists";
import { AdminAdmins } from "@/components/admin-admins";
import { AdminReports } from "@/components/admin-reports";

const REAL = ["harun@gmail.com", "jessica.alvarez@fastmail.org", "typed.name@example.org", "owner.person@acme.io", "team.name@example.net"];
const body = () => document.body.innerHTML + (document.body.textContent ?? "");
const leaks = (emails = REAL) => emails.filter((e) => body().includes(e));
const eyes = (scope: HTMLElement = document.body) => within(scope).queryAllByRole("button", { name: /^(Show|Hide) email$/ });
const rowOf = (text: string | RegExp) => screen.getByRole("row", { name: text });

const user = (n: number, over: Partial<AdminUser> = {}): AdminUser => ({
  id: `u${n}`,
  email: ["harun@gmail.com", "jessica.alvarez@fastmail.org"][n - 1] ?? `person${n}@example.com`,
  name: ["Harun", "Jessica Alvarez"][n - 1] ?? `Person ${n}`,
  is_admin: false,
  created_at: "2026-11-01T09:00:00Z",
  last_sign_in_at: null,
  teams: [],
  ...over,
});
const team = (n: number, over: Partial<AdminTeam> = {}): AdminTeam => ({
  id: `t${n}`,
  name: `Team ${n}`,
  created_at: "2026-11-01T09:00:00Z",
  members: 1,
  accounts: 0,
  posts: 0,
  owner_email: n === 1 ? "owner.person@acme.io" : n === 2 ? null : `owner${n}@example.com`,
  storage_used: 0,
  storage_budget: 0,
  storage_budget_override: null,
  ...over,
});

beforeEach(() => {
  search = new URLSearchParams();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the Users table", () => {
  beforeEach(() => {
    api.listUsers.mockResolvedValue({ total: 2, users: [user(1), user(2)] });
  });

  it("shows each email masked with an eye, and the real address nowhere in the page", async () => {
    render(<AdminUsersList />);
    await screen.findByRole("table");
    expect(screen.getByText("ha***@gm***.com")).toBeTruthy();
    expect(screen.getByText("je***@fa***.org")).toBeTruthy();
    expect(eyes()).toHaveLength(2);
    for (const eye of eyes()) expect(eye.getAttribute("aria-pressed")).toBe("false");
    expect(leaks()).toEqual([]);
    for (const el of document.body.querySelectorAll("*")) for (const a of el.getAttributeNames()) expect(el.getAttribute(a)).not.toContain("harun@");
  });

  it("shows one row's address when its eye is pressed, and masks it again on the next press", async () => {
    render(<AdminUsersList />);
    await screen.findByRole("table");
    fireEvent.click(within(rowOf(/ha\*\*\*@gm\*\*\*\.com/)).getByRole("button", { name: "Show email" }));
    expect(body()).toContain("harun@gmail.com");
    expect(body()).not.toContain("jessica.alvarez@fastmail.org");
    const hide = screen.getByRole("button", { name: "Hide email" });
    expect(hide.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(hide);
    expect(leaks()).toEqual([]);
    expect(screen.getByText("ha***@gm***.com")).toBeTruthy();
  });

  it("masks a user's typed name that is an address, and the name of a team they belong to", async () => {
    api.listUsers.mockResolvedValue({
      total: 1,
      users: [user(1, { name: "typed.name@example.org", teams: [{ id: "t1", name: "team.name@example.net", role: "owner" }] })],
    });
    render(<AdminUsersList />);
    await screen.findByRole("table");
    expect(screen.getByText("ty***@ex***.org")).toBeTruthy();
    expect(screen.getByText("te***@ex***.net")).toBeTruthy();
    expect(leaks()).toEqual([]);
    // Email, name and team: three eyes, all on this one row's state.
    expect(eyes()).toHaveLength(3);
    fireEvent.click(eyes()[0]);
    expect(leaks(["harun@gmail.com", "typed.name@example.org", "team.name@example.net"])).toHaveLength(3);
  });

  it("leaves a plain name with no eye", async () => {
    render(<AdminUsersList />);
    await screen.findByRole("table");
    expect(screen.getByText("Harun")).toBeTruthy();
    expect(screen.getByText("Jessica Alvarez")).toBeTruthy();
    expect(eyes(rowOf(/Harun/))).toHaveLength(1);
  });

  it("searches on the real value: the search is sent as typed, and an empty search box holds no mask", async () => {
    search = new URLSearchParams("q=harun@gmail.com");
    render(<AdminUsersList />);
    await screen.findByRole("table");
    expect(api.listUsers).toHaveBeenCalledWith({ q: "harun@gmail.com", limit: 50, offset: 0 });
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("harun@gmail.com");
  });

  it("masks every address again on another page", async () => {
    render(<AdminUsersList />);
    await screen.findByRole("table");
    fireEvent.click(eyes()[0]);
    expect(body()).toContain("harun@gmail.com");
    cleanup();
    search = new URLSearchParams("offset=50");
    render(<AdminUsersList />);
    await screen.findByRole("table");
    expect(leaks()).toEqual([]);
  });
});

describe("the Teams table", () => {
  beforeEach(() => {
    api.listTeams.mockResolvedValue({ total: 2, teams: [team(1), team(2)] });
  });

  it("masks the owner's email, with an eye, and says No owner without one", async () => {
    render(<AdminTeamsList />);
    await screen.findByRole("table");
    expect(screen.getByText("ow***@ac***.io")).toBeTruthy();
    expect(screen.getByText("No owner")).toBeTruthy();
    expect(eyes()).toHaveLength(1);
    expect(leaks()).toEqual([]);
  });

  it("shows the owner when the eye is pressed, with the accessible names Show email and Hide email", async () => {
    render(<AdminTeamsList />);
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Show email" }));
    expect(within(rowOf(/Team 1/)).getByText("owner.person@acme.io")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide email" }));
    expect(leaks()).toEqual([]);
  });

  it("masks a team name that is an address", async () => {
    api.listTeams.mockResolvedValue({ total: 1, teams: [team(1, { name: "team.name@example.net" })] });
    render(<AdminTeamsList />);
    await screen.findByRole("table");
    expect(screen.getByText("te***@ex***.net")).toBeTruthy();
    expect(leaks()).toEqual([]);
    expect(eyes()).toHaveLength(2);
  });
});

describe("the Admins list", () => {
  const admins: SiteAdmin[] = [
    { email: "harun@gmail.com", source: "saved", removable: true },
    { email: "jessica.alvarez@fastmail.org", source: "env", removable: false },
  ];
  beforeEach(() => {
    api.listAdmins.mockResolvedValue({ admins, notice: null });
  });

  it("masks every admin, with an eye each, and keeps the address out of the labels", async () => {
    render(<AdminAdmins />);
    await screen.findByText("ha***@gm***.com");
    expect(screen.getByText("je***@fa***.org")).toBeTruthy();
    expect(eyes()).toHaveLength(2);
    expect(leaks()).toEqual([]);
    expect(screen.getByRole("button", { name: "Remove ha***@gm***.com" })).toBeTruthy();
  });

  it("shows one admin when its eye is pressed, and names it in the Remove label", async () => {
    render(<AdminAdmins />);
    await screen.findByText("ha***@gm***.com");
    fireEvent.click(eyes()[0]);
    expect(body()).toContain("harun@gmail.com");
    expect(body()).not.toContain("jessica.alvarez@fastmail.org");
    expect(screen.getByRole("button", { name: "Remove harun@gmail.com" })).toBeTruthy();
  });

  it("asks and answers about a removal with the mask, unless the address is shown", async () => {
    api.removeAdmin.mockResolvedValue({ admins: [admins[1]], notice: null });
    render(<AdminAdmins />);
    await screen.findByText("ha***@gm***.com");
    fireEvent.click(screen.getByRole("button", { name: "Remove ha***@gm***.com" }));
    expect(screen.getByRole("dialog", { name: "Remove ha***@gm***.com as an admin?" })).toBeTruthy();
    expect(leaks()).toEqual([]);
  });

  it("masks the address in the message after an admin is added, and sends the real one", async () => {
    api.addAdmin.mockResolvedValue({ admins: [...admins, { email: "typed.name@example.org", source: "saved", removable: true }], notice: null });
    render(<AdminAdmins />);
    await screen.findByText("ha***@gm***.com");
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "typed.name@example.org" } });
    fireEvent.click(screen.getByRole("button", { name: "Add admin" }));
    await waitFor(() => expect(screen.getByText("ty***@ex***.org is an admin now.")).toBeTruthy());
    expect(api.addAdmin).toHaveBeenCalledWith("typed.name@example.org");
    expect(body()).not.toContain("typed.name@example.org is an admin");
  });
});

describe("the Reports table", () => {
  const report = (over: Partial<PageReport> = {}): PageReport => ({
    id: "r1",
    kind: "page",
    target: "abc123",
    team_id: "t1",
    team: "Acme",
    reason: "spam",
    message: "Please look at this page",
    contact: "typed.name@example.org",
    created_at: "2026-11-01T09:00:00Z",
    reports: 1,
    taken_down: false,
    ...over,
  });

  it("masks a reporter's contact that is an address, and shows it for one eye", async () => {
    api.listPageReports.mockResolvedValue({ reports: [report()] });
    render(<AdminReports />);
    await screen.findByRole("table");
    expect(screen.getByText("ty***@ex***.org")).toBeTruthy();
    expect(leaks()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Show email" }));
    expect(screen.getByText("typed.name@example.org")).toBeTruthy();
  });

  it("masks an address in the message and keeps the other words", async () => {
    api.listPageReports.mockResolvedValue({ reports: [report({ message: "Mail me at harun@gmail.com about it", contact: null })] });
    render(<AdminReports />);
    await screen.findByRole("table");
    expect(screen.getByText("Mail me at ha***@gm***.com about it")).toBeTruthy();
    expect(leaks()).toEqual([]);
    expect(screen.getByText("Not given")).toBeTruthy();
  });

  it("leaves a contact that is not an address, and a plain message, with no eye", async () => {
    api.listPageReports.mockResolvedValue({ reports: [report({ contact: "@someone on Instagram" })] });
    render(<AdminReports />);
    await screen.findByRole("table");
    expect(screen.getByText("@someone on Instagram")).toBeTruthy();
    expect(eyes()).toHaveLength(0);
  });
});
