// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FailedPost } from "@/lib/admin";

let search = new URLSearchParams();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => search,
  usePathname: () => "/admin/failed-posts",
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const api = vi.hoisted(() => ({ listFailedPosts: vi.fn() }));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { AdminFailedPosts } from "@/components/admin-failed-posts";

const TEAM_A = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const TEAM_B = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";

const post = (n: number, over: Partial<FailedPost> = {}): FailedPost => ({
  id: `p${n}`,
  team: { id: TEAM_A, name: "Acme Rockets" },
  platform: "bluesky",
  scheduled_at: "2026-12-15T12:00:00Z",
  failed_at: "2026-12-15T12:01:00Z",
  error: "The network refused the post.",
  accounts: [{ social_account_id: "a1", provider: "bluesky", handle: "acme.bsky.social", display_name: "Acme", error: "refused" }],
  ...over,
});

beforeEach(() => {
  search = new URLSearchParams();
  api.listFailedPosts.mockResolvedValue({ total: 1, posts: [post(1)] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the failed posts table", () => {
  it("shows team, network, account, scheduled time and the reason of each failed post", async () => {
    api.listFailedPosts.mockResolvedValue({
      total: 2,
      posts: [post(1), post(2, { team: { id: TEAM_B, name: "Beta Boats" }, platform: "mastodon", scheduled_at: null, error: "The connection expired.", accounts: [] })],
    });
    render(<AdminFailedPosts />);
    const table = await screen.findByRole("table", { name: /Failed posts, newest first/ });
    const first = within(table).getByRole("row", { name: /Acme Rockets/ });
    expect(first.textContent).toContain("Bluesky");
    expect(first.textContent).toContain("acme.bsky.social");
    expect(first.textContent).toContain("The network refused the post.");
    expect(first.textContent).toMatch(/Dec 15, 2026/);
    const second = within(table).getByRole("row", { name: /Beta Boats/ });
    expect(second.textContent).toContain("Mastodon");
    expect(second.textContent).toContain("The connection expired.");
    expect(second.textContent).toContain("Not scheduled");
    expect(api.listFailedPosts).toHaveBeenCalledWith({ team: "", network: "" }, { limit: 50, offset: 0 });
  });

  it("falls back to the failed account's own reason, and says when there is none", async () => {
    api.listFailedPosts.mockResolvedValue({
      total: 2,
      posts: [post(1, { error: null }), post(2, { error: null, accounts: [] })],
    });
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    expect(screen.getByText("refused")).toBeTruthy();
    expect(screen.getByText("No reason was recorded.")).toBeTruthy();
  });

  it("names an account that was disconnected since", async () => {
    api.listFailedPosts.mockResolvedValue({
      total: 1,
      posts: [post(1, { accounts: [{ social_account_id: null, provider: null, handle: null, display_name: null, error: "gone" }] })],
    });
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    expect(screen.getByText("Disconnected account")).toBeTruthy();
  });

  it("masks an address in a team name or a reason until its eye is pressed", async () => {
    api.listFailedPosts.mockResolvedValue({
      total: 1,
      posts: [post(1, { team: { id: TEAM_A, name: "jessica.alvarez@fastmail.org" }, error: "Rejected for typed.name@example.org: too long." })],
    });
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    const body = () => document.body.innerHTML + (document.body.textContent ?? "");
    expect(body()).not.toContain("jessica.alvarez@fastmail.org");
    expect(body()).not.toContain("typed.name@example.org");
    expect(screen.getByText("je***@fa***.org")).toBeTruthy();
    expect(screen.getByText(/Rejected for ty\*\*\*@ex\*\*\*\.org: too long\./)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Show email" })[0]);
    expect(body()).toContain("jessica.alvarez@fastmail.org");
  });

  it("says plainly when nothing failed", async () => {
    api.listFailedPosts.mockResolvedValue({ total: 0, posts: [] });
    render(<AdminFailedPosts />);
    expect(await screen.findByText("No post has failed to publish.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says no post matches when a filter leaves nothing", async () => {
    search = new URLSearchParams(`platform=tiktok&team_id=${TEAM_A}`);
    api.listFailedPosts.mockResolvedValue({ total: 0, posts: [] });
    render(<AdminFailedPosts />);
    expect(await screen.findByText("No failed post matches these filters.")).toBeTruthy();
    expect(api.listFailedPosts).toHaveBeenCalledWith({ team: TEAM_A, network: "tiktok" }, { limit: 50, offset: 0 });
  });

  it("shows loading, then a failure in words", async () => {
    api.listFailedPosts.mockResolvedValue("error");
    render(<AdminFailedPosts />);
    expect(screen.getByRole("status").textContent).toContain("Loading failed posts");
    expect((await screen.findByRole("alert")).textContent).toContain("The failed posts couldn't be loaded.");
  });

  it("shows brain's refusal to someone who is not an admin", async () => {
    api.listFailedPosts.mockResolvedValue("forbidden");
    render(<AdminFailedPosts />);
    expect((await screen.findByRole("alert")).textContent).toContain("You don't have access to the admin panel.");
  });
});

describe("the filters", () => {
  it("offers every network, with the chosen one selected, and applies it through the address", async () => {
    search = new URLSearchParams("platform=mastodon");
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    const select = screen.getByLabelText("Network") as HTMLSelectElement;
    expect(select.value).toBe("mastodon");
    expect(within(select).getByRole("option", { name: "All networks" })).toBeTruthy();
    expect(within(select).getByRole("option", { name: "Bluesky" })).toBeTruthy();
    fireEvent.change(select, { target: { value: "bluesky" } });
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(push).toHaveBeenCalledWith("/admin/failed-posts?platform=bluesky");
  });

  it("keeps the team when the network changes, and goes back to the first page", async () => {
    search = new URLSearchParams(`team_id=${TEAM_A}&offset=50`);
    api.listFailedPosts.mockResolvedValue({ total: 80, posts: [post(1)] });
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    fireEvent.change(screen.getByLabelText("Network"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(push).toHaveBeenCalledWith(`/admin/failed-posts?team_id=${TEAM_A}&platform=x`);
  });

  it("filters to one team from its row, and clears it again", async () => {
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: "All teams" })).toBeNull();
    expect(screen.getByRole("link", { name: "Only this team (Acme Rockets)" }).getAttribute("href")).toBe(`/admin/failed-posts?team_id=${TEAM_A}`);
    cleanup();
    search = new URLSearchParams(`team_id=${TEAM_A}&platform=bluesky`);
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: /^Only / })).toBeNull();
    expect(screen.getByText(/Showing one team/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "All teams" }).getAttribute("href")).toBe("/admin/failed-posts?platform=bluesky");
  });
});

describe("paging", () => {
  it("shows which rows, and links to the next page with the filters kept", async () => {
    search = new URLSearchParams(`platform=bluesky&limit=1`);
    api.listFailedPosts.mockResolvedValue({ total: 3, posts: [post(1)] });
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    expect(screen.getByText("Showing 1 to 1 of 3")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Next" }).getAttribute("href")).toBe("/admin/failed-posts?platform=bluesky&limit=1&offset=1");
    expect(screen.queryByRole("link", { name: "Previous" })).toBeNull();
  });

  it("links back from a later page", async () => {
    search = new URLSearchParams("limit=1&offset=1");
    api.listFailedPosts.mockResolvedValue({ total: 3, posts: [post(2)] });
    render(<AdminFailedPosts />);
    await screen.findByRole("table");
    expect(screen.getByRole("link", { name: "Previous" }).getAttribute("href")).toBe("/admin/failed-posts?limit=1");
    expect(api.listFailedPosts).toHaveBeenCalledWith({ team: "", network: "" }, { limit: 1, offset: 1 });
  });
});
