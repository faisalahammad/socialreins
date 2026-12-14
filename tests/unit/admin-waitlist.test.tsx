// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Signup, Waitlist } from "@/lib/admin";

let search = new URLSearchParams();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => search,
  usePathname: () => "/admin/waitlist",
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/team-link", () => ({
  TeamLink: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({
  listWaitlist: vi.fn(),
  getOverview: vi.fn(),
  approveSignup: vi.fn(),
  removeSignup: vi.fn(),
  previewInvites: vi.fn(),
  inviteSignups: vi.fn(),
}));
vi.mock("@/lib/admin", async (orig) => ({ ...(await orig<typeof import("@/lib/admin")>()), ...api }));

import { Admin } from "@/components/admin";

const signup = (n: number, over: Partial<Signup> = {}): Signup => ({
  id: `w${n}`,
  email: ["harun@gmail.com", "jessica.alvarez@fastmail.org", "bob+news@example.com", "mia@proton.me", "someone@acme.io"][n - 1] ?? `person${n}@example.com`,
  source: "web",
  name: null,
  created_at: "2026-11-01T09:00:00Z",
  verified_at: "2026-11-02T09:00:00Z",
  approved_at: null,
  ...over,
});
const EMAILS = [1, 2, 3].map((n) => signup(n).email);
const page = (signups: Signup[], matched = signups.length): Waitlist => ({ total: 120, verified: 80, matched, signups });
const on = (path = "") => {
  search = new URLSearchParams(path);
};
const body = () => document.body.innerHTML;
const leaks = () => EMAILS.filter((e) => body().includes(e) || (document.body.textContent ?? "").includes(e));

beforeEach(() => {
  on();
  api.listWaitlist.mockResolvedValue(page([signup(1), signup(2), signup(3)]));
  api.getOverview.mockResolvedValue({ waitlist: { total: 120, verified: 80, approved: 4, signed_up: 2 } });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function shown() {
  render(<Admin />);
  await screen.findByRole("table");
}
const row = (email: string) => screen.getByRole("row", { name: new RegExp(email.replace(/[*+.]/g, "\\$&")) });

describe("the waitlist hides emails until the eye is clicked", () => {
  it("shows every address masked, and the full address nowhere in the page", async () => {
    await shown();
    expect(screen.getByText("ha***@gm***.com")).toBeTruthy();
    expect(screen.getByText("je***@fa***.org")).toBeTruthy();
    // A plus tag is left out of the mask.
    expect(screen.getByText("b***@ex***.com")).toBeTruthy();
    expect(leaks()).toEqual([]);
    expect(body()).not.toMatch(/bob\+news/);
    expect(screen.getAllByRole("button", { name: "Show email" })).toHaveLength(3);
    for (const eye of screen.getAllByRole("button", { name: "Show email" })) expect(eye.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the address out of every label, tooltip and attribute while hidden", async () => {
    await shown();
    for (const el of document.body.querySelectorAll("*")) {
      for (const attr of el.getAttributeNames()) {
        for (const e of EMAILS) expect(el.getAttribute(attr), `${el.tagName} ${attr}`).not.toContain(e);
      }
    }
    expect(screen.getByRole("button", { name: "Actions for ha***@gm***.com" })).toBeTruthy();
    expect(document.querySelector("a[href^='mailto:']")).toBeNull();
  });

  it("shows one address when its eye is clicked, and hides it again on the next click", async () => {
    await shown();
    const eye = within(row("ha***@gm***.com")).getByRole("button", { name: "Show email" });
    fireEvent.click(eye);
    expect(within(screen.getByRole("row", { name: /harun@gmail\.com/ })).getByText("harun@gmail.com")).toBeTruthy();
    expect(body()).toContain("harun@gmail.com");
    // Only that one: the others stay masked.
    expect(body()).not.toContain("jessica.alvarez@fastmail.org");
    const hide = screen.getByRole("button", { name: "Hide email" });
    expect(hide.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByRole("button", { name: "Show email" })).toHaveLength(2);
    fireEvent.click(hide);
    expect(leaks()).toEqual([]);
    expect(screen.getByText("ha***@gm***.com")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Show email" })).toHaveLength(3);
  });

  it("keeps the eye next to the address, outside the actions menu, and reachable by keyboard", async () => {
    await shown();
    const eye = within(row("ha***@gm***.com")).getByRole("button", { name: "Show email" });
    expect(eye.tagName).toBe("BUTTON");
    expect(eye.getAttribute("type")).toBe("button");
    expect(eye.getAttribute("tabindex")).toBeNull();
    expect(eye.closest("th")).toBeTruthy();
    expect(eye.closest("[role='menu']")).toBeNull();
  });

  it("masks every address again on a new page, and never stores what was revealed", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { rerender } = render(<Admin />);
    await screen.findByRole("table");
    fireEvent.click(screen.getAllByRole("button", { name: "Show email" })[0]);
    expect(body()).toContain("harun@gmail.com");
    on("offset=50");
    api.listWaitlist.mockResolvedValue(page([signup(1), signup(2), signup(3)], 120));
    rerender(<Admin />);
    await waitFor(() => expect(api.listWaitlist).toHaveBeenLastCalledWith(null, "", false, { limit: 50, offset: 50 }));
    await screen.findByText("Showing 51 to 53 of 120");
    expect(leaks()).toEqual([]);
    expect(setItem).not.toHaveBeenCalled();
    // Back on the first page, it is still masked: the choice was not kept for it.
    on("");
    rerender(<Admin />);
    await waitFor(() => expect(api.listWaitlist).toHaveBeenLastCalledWith(null, "", false, { limit: 50, offset: 0 }));
    await screen.findByText("Showing 1 to 3 of 120");
    expect(leaks()).toEqual([]);
    expect(sessionStorage.length + localStorage.length).toBe(0);
    expect(window.location.search).toBe("");
    setItem.mockRestore();
  });

  it("masks the address in the actions menu, the confirmation, and the messages, unless it was revealed", async () => {
    api.removeSignup.mockResolvedValue("ok");
    await shown();
    const actions = screen.getByRole("button", { name: "Actions for ha***@gm***.com" });
    fireEvent.click(actions);
    expect(screen.getByRole("menu", { name: "Actions for ha***@gm***.com" })).toBeTruthy();
    expect(leaks()).toEqual([]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    expect(screen.getByText(/Remove ha\*\*\*@gm\*\*\*\.com from the waitlist\?/)).toBeTruthy();
    expect(leaks()).toEqual([]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    });
    expect(await screen.findByText("Removed ha***@gm***.com from the waitlist.")).toBeTruthy();
    expect(leaks()).toEqual([]);
  });

  it("names a revealed address in the confirmation and the message", async () => {
    api.removeSignup.mockResolvedValue("ok");
    await shown();
    fireEvent.click(within(row("ha***@gm***.com")).getByRole("button", { name: "Show email" }));
    fireEvent.click(screen.getByRole("button", { name: "Actions for harun@gmail.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    expect(screen.getByText(/Remove harun@gmail\.com from the waitlist\?/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    });
    expect(await screen.findByText("Removed harun@gmail.com from the waitlist.")).toBeTruthy();
  });

  it("masks the approval message too", async () => {
    api.approveSignup.mockResolvedValue({ signup: signup(1, { approved_at: "2026-12-01T00:00:00Z" }), mail: "sent" });
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Approve" }));
    });
    expect(await screen.findByText("Approved ha***@gm***.com. An email telling them they can sign up was sent.")).toBeTruthy();
    expect(leaks()).toEqual([]);
  });

  it("masks the people an invite would reach, each with its own eye", async () => {
    api.previewInvites.mockResolvedValue({ eligible: 3, left_today: 90, selected: [signup(1), signup(2)] });
    await shown();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    });
    const list = await screen.findByRole("list");
    expect(within(list).getByText("ha***@gm***.com")).toBeTruthy();
    expect(leaks()).toEqual([]);
    fireEvent.click(within(list).getAllByRole("button", { name: "Show email" })[0]);
    expect(within(list).getByText("harun@gmail.com")).toBeTruthy();
    expect(within(list).queryByText("jessica.alvarez@fastmail.org")).toBeNull();
  });
});

describe("the Name column hides a name that is an address", () => {
  const withName = (name: string | null) => api.listWaitlist.mockResolvedValue(page([signup(1, { name }), signup(2, { name: "Jessica Alvarez" }), signup(3)]));

  it("masks a typed name that is an email, and leaves a name that is not one as it is", async () => {
    withName("typed.name@example.org");
    await shown();
    const r = row("ha***@gm***.com");
    expect(within(r).getByText("ty***@ex***.org")).toBeTruthy();
    expect(document.body.textContent).not.toContain("typed.name@example.org");
    expect(body()).not.toContain("typed.name");
    expect(screen.getByText("Jessica Alvarez")).toBeTruthy();
    // The name's eye is only where the name is an address: the row has two, the others one.
    expect(within(r).getAllByRole("button", { name: "Show email" })).toHaveLength(2);
    expect(within(row("je***@fa***.org")).getAllByRole("button", { name: "Show email" })).toHaveLength(1);
  });

  it("masks an address inside a longer name and keeps the words", async () => {
    withName("Harun (harun@home.net)");
    await shown();
    expect(screen.getByText("Harun (ha***@ho***.net)")).toBeTruthy();
    expect(document.body.textContent).not.toContain("harun@home.net");
  });

  it("shows the name with the row's address on its eye, and hides both again", async () => {
    withName("typed.name@example.org");
    await shown();
    const r = row("ha***@gm***.com");
    fireEvent.click(within(r).getAllByRole("button", { name: "Show email" })[1]);
    expect(document.body.textContent).toContain("typed.name@example.org");
    expect(document.body.textContent).toContain("harun@gmail.com");
    // Only that row.
    expect(document.body.textContent).not.toContain("jessica.alvarez@fastmail.org");
    fireEvent.click(within(screen.getByRole("row", { name: /harun@gmail\.com/ })).getAllByRole("button", { name: "Hide email" })[0]);
    expect(document.body.textContent).not.toContain("typed.name@example.org");
    expect(document.body.textContent).not.toContain("harun@gmail.com");
  });

  it("shows no eye and no change for a missing name or one with a plain @", async () => {
    withName(null);
    await shown();
    expect(screen.getAllByRole("button", { name: "Show email" })).toHaveLength(3);
    cleanup();
    withName("meet @ 3pm");
    await shown();
    expect(screen.getByText("meet @ 3pm")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Show email" })).toHaveLength(3);
  });
});

describe("the waitlist pages", () => {
  it("asks brain for the first page and says which rows show, of how many", async () => {
    api.listWaitlist.mockResolvedValue(page([signup(1), signup(2), signup(3)], 120));
    await shown();
    expect(api.listWaitlist).toHaveBeenCalledWith(null, "", false, { limit: 50, offset: 0 });
    expect(screen.getByText("Showing 1 to 3 of 120")).toBeTruthy();
  });

  it("links to the next page, with the filter, the search and the page size kept, and no Previous on the first", async () => {
    on("verified=true&hide_stale=true&q=an&limit=3");
    api.listWaitlist.mockResolvedValue(page([signup(1), signup(2), signup(3)], 8));
    await shown();
    expect(api.listWaitlist).toHaveBeenCalledWith(true, "an", true, { limit: 3, offset: 0 });
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).getByRole("link", { name: "Next" }).getAttribute("href")).toBe("/admin/waitlist?verified=true&hide_stale=true&q=an&limit=3&offset=3");
    expect(within(pages).queryByRole("link", { name: "Previous" })).toBeNull();
  });

  it("links back from a later page, and ends at the last page", async () => {
    on("limit=3&offset=6");
    api.listWaitlist.mockResolvedValue(page([signup(1), signup(2)], 8));
    await shown();
    expect(screen.getByText("Showing 7 to 8 of 8")).toBeTruthy();
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).getByRole("link", { name: "Previous" }).getAttribute("href")).toBe("/admin/waitlist?limit=3&offset=3");
    expect(within(pages).queryByRole("link", { name: "Next" })).toBeNull();
  });

  it("has no page links when everything fits on one page", async () => {
    await shown();
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });

  it("starts again at the first page when the filter or the search changes, keeping the page size", async () => {
    on("limit=3&offset=6");
    api.listWaitlist.mockResolvedValue(page([signup(1)], 8));
    await shown();
    const filter = screen.getByRole("navigation", { name: "Filter" });
    expect(within(filter).getByRole("link", { name: "Verified" }).getAttribute("href")).toBe("/admin/waitlist?verified=true&limit=3");
    expect(screen.getByRole("link", { name: "Hide stale entries" }).getAttribute("href")).toBe("/admin/waitlist?hide_stale=true&limit=3");
    fireEvent.submit(screen.getByRole("search"));
    expect(push).toHaveBeenCalledWith("/admin/waitlist?limit=3");
  });

  it("shows loading while a page comes, and not the rows of the one before", async () => {
    let finish: (w: Waitlist) => void = () => {};
    api.listWaitlist.mockReturnValue(new Promise<Waitlist>((r) => (finish = r)));
    render(<Admin />);
    expect(screen.getByRole("status").textContent).toBe("Loading the waitlist...");
    expect(screen.queryByRole("table")).toBeNull();
    await act(async () => finish(page([signup(1)])));
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("says plainly when there is nobody, or nobody matches", async () => {
    api.listWaitlist.mockResolvedValue(page([], 0));
    const { unmount } = render(<Admin />);
    expect(await screen.findByText("No signups here yet.")).toBeTruthy();
    expect(screen.getByText("Showing 0 of 0")).toBeTruthy();
    unmount();
    on("q=zzz");
    render(<Admin />);
    expect(await screen.findByText('No signups match "zzz".')).toBeTruthy();
  });

  it("offers the way back from a page past the end", async () => {
    on("offset=100");
    api.listWaitlist.mockResolvedValue(page([], 53));
    render(<Admin />);
    expect(await screen.findByText("Showing 0 of 53")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "Previous" }).getAttribute("href")).toBe("/admin/waitlist?offset=50");
  });

  it("asks for the page again after a removal, so the next page's first row fills the gap", async () => {
    on("limit=3");
    api.listWaitlist.mockResolvedValue(page([signup(1), signup(2), signup(3)], 8));
    api.removeSignup.mockResolvedValue("ok");
    await shown();
    expect(api.listWaitlist).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    api.listWaitlist.mockResolvedValue(page([signup(2), signup(3), signup(4)], 7));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    });
    await waitFor(() => expect(api.listWaitlist).toHaveBeenCalledTimes(2));
    await screen.findByText("Showing 1 to 3 of 7");
  });
});

describe("the row actions menu", () => {
  it("holds Approve and Remove, with no other button left in the row", async () => {
    await shown();
    const r = row("ha***@gm***.com");
    expect(within(r).queryByRole("button", { name: /^Approve/ })).toBeNull();
    expect(within(r).queryByRole("button", { name: /^Remove/ })).toBeNull();
    fireEvent.click(within(r).getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Approve", "Remove"]);
  });

  it("offers only Remove for an approved signup, and says when Approve is for an unverified one", async () => {
    api.listWaitlist.mockResolvedValue(page([signup(1, { approved_at: "2026-12-01T00:00:00Z" }), signup(2, { verified_at: null })]));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Remove"]);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Actions for je***@fa***.org" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Approve (not verified)", "Remove"]);
  });

  it("approves from the menu, and shows it is working while it waits", async () => {
    let finish: (r: unknown) => void = () => {};
    api.approveSignup.mockReturnValue(new Promise((r) => (finish = r)));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Approve" }));
    });
    expect(api.approveSignup).toHaveBeenCalledWith("w1");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }).textContent).toBe("Approving...");
    await act(async () => finish({ signup: signup(1, { approved_at: "2026-12-01T00:00:00Z" }), mail: "sent" }));
    expect(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }).textContent).toBe("Actions");
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Remove"]);
  });

  it("asks before it removes: the menu item only opens the question, and Cancel puts the focus back on Actions", async () => {
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    expect(api.removeSignup).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Yes, remove" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Yes, remove" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.removeSignup).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Yes, remove" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
  });

  it("says what removing an approved entry does", async () => {
    api.listWaitlist.mockResolvedValue(page([signup(1, { approved_at: "2026-12-01T00:00:00Z" })]));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    expect(screen.getByText(/It is approved: removing it takes the approval away/)).toBeTruthy();
  });

  it("removes only after the question is answered yes", async () => {
    api.removeSignup.mockResolvedValue("ok");
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    // What brain answers when the page is read again after the removal.
    api.listWaitlist.mockResolvedValue(page([signup(2), signup(3)]));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    });
    expect(api.removeSignup).toHaveBeenCalledWith("w1");
    await waitFor(() => expect(screen.queryByText("ha***@gm***.com")).toBeNull());
  });

  it("explains Approve in plain words next to the table", async () => {
    await shown();
    expect(screen.getByText(/Approve lets one person sign up, whatever the sign-up setting says, and emails them how to start\./)).toBeTruthy();
    expect(screen.getByText(/The box above does the same for the oldest verified signups in one batch\./)).toBeTruthy();
  });
});
