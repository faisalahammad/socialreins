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
  resendInvite: vi.fn(),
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
  invite_sent_at: null,
  invite_unsure_at: null,
  ...over,
});
const APPROVED = "2026-12-01T00:00:00Z";
// Approved, and the invite mail went out the same day.
const invited = (n: number, over: Partial<Signup> = {}) => signup(n, { approved_at: APPROVED, invite_sent_at: APPROVED, ...over });
// Approved, but the invite mail did not go out.
const unsent = (n: number, over: Partial<Signup> = {}) => signup(n, { approved_at: APPROVED, invite_sent_at: null, ...over });
// Approved, and the invite mail may have gone out without confirmation.
const unsure = (n: number, over: Partial<Signup> = {}) => unsent(n, { invite_unsure_at: "2026-12-02T00:00:00Z", ...over });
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
      fireEvent.click(screen.getByRole("menuitem", { name: "Approve and send invite" }));
    });
    expect(await screen.findByText("Approved ha***@gm***.com and sent the invite email.")).toBeTruthy();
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
  it("holds Approve and send invite and Remove, with no other button left in the row", async () => {
    await shown();
    const r = row("ha***@gm***.com");
    expect(within(r).queryByRole("button", { name: /^Approve/ })).toBeNull();
    expect(within(r).queryByRole("button", { name: /^Remove/ })).toBeNull();
    fireEvent.click(within(r).getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Approve and send invite", "Remove"]);
  });

  it("offers Resend invite and Remove for an approved signup, and says when Approve is for an unverified one", async () => {
    api.listWaitlist.mockResolvedValue(page([invited(1), signup(2, { verified_at: null })]));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Resend invite", "Remove"]);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Actions for je***@fa***.org" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Approve and send invite (not verified)", "Remove"]);
  });

  it("approves from the menu, and shows it is working while it waits", async () => {
    let finish: (r: unknown) => void = () => {};
    api.approveSignup.mockReturnValue(new Promise((r) => (finish = r)));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Approve and send invite" }));
    });
    expect(api.approveSignup).toHaveBeenCalledWith("w1");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }).textContent).toBe("Sending invite...");
    await act(async () => finish({ signup: invited(1), mail: "sent" }));
    expect(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }).textContent).toBe("Actions");
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Resend invite", "Remove"]);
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

  it("explains Approve and send invite in plain words next to the table", async () => {
    await shown();
    expect(screen.getByText(/Approve and send invite lets one person sign up, whatever the sign-up setting says, and emails them how to start\./)).toBeTruthy();
    expect(screen.getByText(/Resend invite sends that email again\./)).toBeTruthy();
    expect(screen.getByText(/The box above does the same for the oldest verified signups in one batch\./)).toBeTruthy();
  });

  it("counts the approved as Invited, since approving sends the invite", async () => {
    await shown();
    expect(screen.getByText("Invited").nextElementSibling?.textContent).toBe("4");
    expect(screen.queryByText("Approved")).toBeNull();
  });
});

describe("the invite mail of an approved signup", () => {
  it("says when the invite went out, and that a waiting signup has no invite yet", async () => {
    api.listWaitlist.mockResolvedValue(page([invited(1), signup(2)]));
    await shown();
    const sent = within(row("ha***@gm***.com"));
    expect(sent.getByText(/^Approved /)).toBeTruthy();
    const badge = sent.getByText(/^Invite sent /);
    expect(badge.getAttribute("data-status")).toBe("sent");
    expect(sent.queryByText(/Invite email not sent/)).toBeNull();
    const waiting = within(row("je***@fa***.org"));
    expect(waiting.queryByText(/Invite sent/)).toBeNull();
    expect(waiting.queryByText(/Invite email not sent/)).toBeNull();
  });

  it("says plainly that the invite email was not sent, with where to look", async () => {
    api.listWaitlist.mockResolvedValue(page([unsent(1)]));
    await shown();
    const r = within(row("ha***@gm***.com"));
    expect(r.getByText("Invite email not sent").getAttribute("data-status")).toBe("failed");
    expect(r.queryByText(/^Invite sent/)).toBeNull();
    expect(r.getByText(/Email may not be set up/)).toBeTruthy();
    expect(r.getByRole("link", { name: "Email settings" }).getAttribute("href")).toBe("/admin/settings/email");
    expect(r.getByText(/then choose Resend invite/)).toBeTruthy();
  });

  it("resends at once when the invite never went out, with no question", async () => {
    api.listWaitlist.mockResolvedValue(page([unsent(1)]));
    let finish: (r: unknown) => void = () => {};
    api.resendInvite.mockReturnValue(new Promise((r) => (finish = r)));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    });
    expect(api.resendInvite).toHaveBeenCalledWith("w1");
    expect(screen.queryByText(/Send the invite email to/)).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }).textContent).toBe("Sending invite...");
    await act(async () => finish({ signup: invited(1, { invite_sent_at: "2026-12-02T00:00:00Z" }), mail: "sent" }));
    expect(await screen.findByText("Sent the invite email to ha***@gm***.com.")).toBeTruthy();
    // The row now says it went out, and the notice is gone.
    const r = within(row("ha***@gm***.com"));
    expect(r.getByText(/^Invite sent /)).toBeTruthy();
    expect(r.queryByText("Invite email not sent")).toBeNull();
    expect(leaks()).toEqual([]);
  });

  it("keeps saying not sent when the resend fails too, and says so", async () => {
    api.listWaitlist.mockResolvedValue(page([unsent(1)]));
    api.resendInvite.mockResolvedValue({ signup: unsent(1), mail: "failed" });
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    });
    expect(await screen.findByText(/The invite email to ha\*\*\*@gm\*\*\*\.com could not be sent/)).toBeTruthy();
    expect(within(row("ha***@gm***.com")).getByText("Invite email not sent")).toBeTruthy();
  });

  it("asks before it sends a second invite to someone who got one, and Cancel sends nothing", async () => {
    api.listWaitlist.mockResolvedValue(page([invited(1)]));
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    expect(api.resendInvite).not.toHaveBeenCalled();
    expect(screen.getByText(/Send the invite email to ha\*\*\*@gm\*\*\*\.com again\? They got one on /)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Yes, resend" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.resendInvite).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Yes, resend" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    expect(leaks()).toEqual([]);
  });

  it("resends after the question is answered yes, and updates the time", async () => {
    api.listWaitlist.mockResolvedValue(page([invited(1)]));
    api.resendInvite.mockResolvedValue({ signup: invited(1, { invite_sent_at: "2026-12-05T00:00:00Z" }), mail: "sent" });
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, resend" }));
    });
    expect(api.resendInvite).toHaveBeenCalledWith("w1");
    expect(await screen.findByText("Sent the invite email to ha***@gm***.com.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, resend" })).toBeNull();
    expect(within(row("ha***@gm***.com")).getByText(new RegExp(`^Invite sent ${new Date("2026-12-05T00:00:00Z").toLocaleDateString(undefined, { dateStyle: "medium" })}`))).toBeTruthy();
  });

  it("says an approval whose mail got no answer may have been sent, and asks before a resend", async () => {
    api.listWaitlist.mockResolvedValue(page([signup(1)]));
    api.approveSignup.mockResolvedValue({ signup: unsure(1), mail: "unsure" });
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Approve and send invite" }));
    });
    expect(await screen.findByText(/^Approved ha\*\*\*@gm\*\*\*\.com, so they can sign up\. The invite email may already have been sent/)).toBeTruthy();
    // The row does not claim the mail failed: it says nobody can tell, and what to check first.
    const r = within(row("ha***@gm***.com"));
    expect(r.getByText("Invite email unconfirmed").getAttribute("data-status")).toBe("unsure");
    expect(r.queryByText("Invite email not sent")).toBeNull();
    expect(r.getByText(/may have been sent.*Check their inbox or the mail provider's log before you choose Resend invite/)).toBeTruthy();
    expect(r.queryByText(/Email may not be set up/)).toBeNull();

    // A resend asks first, so one click cannot send the same invite twice.
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    expect(api.resendInvite).not.toHaveBeenCalled();
    expect(screen.getByText(/The invite email to ha\*\*\*@gm\*\*\*\.com may already have been sent\. Check their inbox or the mail provider's log first\. Send it again\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.resendInvite).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    api.resendInvite.mockResolvedValue({ signup: invited(1, { invite_sent_at: "2026-12-02T00:00:00Z" }), mail: "sent" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, resend" }));
    });
    expect(api.resendInvite).toHaveBeenCalledWith("w1");
    expect(await screen.findByText("Sent the invite email to ha***@gm***.com.")).toBeTruthy();
    const after = within(row("ha***@gm***.com"));
    expect(after.getByText(/^Invite sent /)).toBeTruthy();
    expect(after.queryByText("Invite email unconfirmed")).toBeNull();
    expect(leaks()).toEqual([]);
  });

  it("says a resend that got no answer may have been sent, and keeps asking before the next one", async () => {
    api.listWaitlist.mockResolvedValue(page([unsent(1)]));
    // An older brain omits the persisted field from its answer: the local mark still warns during this visit.
    const older = { ...unsent(1) } as Partial<Signup>;
    delete older.invite_unsure_at;
    api.resendInvite.mockResolvedValue({ signup: older, mail: "unsure" });
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    });
    expect(await screen.findByText(/^The invite email to ha\*\*\*@gm\*\*\*\.com may already have been sent: the mail service did not answer in time\. Check their inbox or the mail provider's log before you choose Resend invite again/)).toBeTruthy();
    expect(screen.queryByText(/could not be sent/)).toBeNull();
    expect(within(row("ha***@gm***.com")).getByText("Invite email unconfirmed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    expect(api.resendInvite).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Yes, resend" })).toBeTruthy();
  });

  it("keeps a signup whose invite mail may have gone out unconfirmed after a reload, and asks before a resend until one goes out", async () => {
    api.listWaitlist.mockResolvedValue(page([unsure(1)]));
    await shown();
    const r = within(row("ha***@gm***.com"));
    expect(r.getByText("Invite email unconfirmed").getAttribute("data-status")).toBe("unsure");
    expect(r.queryByText("Invite email not sent")).toBeNull();
    expect(r.getByText(/may have been sent.*Check their inbox or the mail provider's log before you choose Resend invite/)).toBeTruthy();
    // The unsure time came with the list (as after a reload), not from an action in this visit.
    expect(r.queryByText(/Email may not be set up/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    expect(api.resendInvite).not.toHaveBeenCalled();
    expect(screen.getByText(/The invite email to ha\*\*\*@gm\*\*\*\.com may already have been sent\. Check their inbox or the mail provider's log first\. Send it again\?/)).toBeTruthy();
    api.resendInvite.mockResolvedValue({ signup: invited(1, { invite_sent_at: "2026-12-05T00:00:00Z", invite_unsure_at: null }), mail: "sent" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Yes, resend" }));
    });
    expect(api.resendInvite).toHaveBeenCalledWith("w1");
    expect(await screen.findByText("Sent the invite email to ha***@gm***.com.")).toBeTruthy();
    const after = within(row("ha***@gm***.com"));
    expect(after.getByText(/^Invite sent /)).toBeTruthy();
    expect(after.queryByText("Invite email unconfirmed")).toBeNull();
    expect(after.queryByText("Invite email not sent")).toBeNull();
  });

  it("says when the daily limit of invite emails is used up", async () => {
    api.listWaitlist.mockResolvedValue(page([unsent(1)]));
    api.resendInvite.mockResolvedValue("rate_limited");
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    });
    expect(await screen.findByText("The daily limit of invite emails was reached. Try again tomorrow.")).toBeTruthy();
  });

  it("drops the row when the signup is gone", async () => {
    api.listWaitlist.mockResolvedValue(page([unsent(1), signup(2)]));
    api.resendInvite.mockResolvedValue("not_found");
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Actions for ha***@gm***.com" }));
    // What brain answers when the page is read again after the row went.
    api.listWaitlist.mockResolvedValue(page([signup(2)]));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Resend invite" }));
    });
    await waitFor(() => expect(screen.queryByText("ha***@gm***.com")).toBeNull());
  });
});

describe("a batch of invites that did not all go out", () => {
  const counts = { sent: 0, failed: 0, capped: 0, skipped: 0, unsure: 0 };
  async function invite(answer: object) {
    api.previewInvites.mockResolvedValue({ eligible: 3, left_today: 90, selected: [signup(1), signup(2)] });
    api.inviteSignups.mockResolvedValue({ ...counts, failed_signups: [], unsure_signups: [], ...answer });
    await shown();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Invite 2 people" }));
    });
  }

  it("lists who was not emailed, masked, as approved, with a resend each and no invite-again button", async () => {
    // The list as brain answers it once the batch has run: both approved, neither mailed.
    api.listWaitlist.mockResolvedValue(page([unsent(1), unsent(2), signup(3)]));
    await invite({ failed: 2, failed_signups: [unsent(1), unsent(2)] });
    const panel = await screen.findByRole("region", { name: "Invite emails that did not go out" });
    expect(within(panel).getByText("ha***@gm***.com")).toBeTruthy();
    expect(within(panel).getByText("je***@fa***.org")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "Email settings" }).getAttribute("href")).toBe("/admin/settings/email");
    // A refused mail keeps the approval, as a single approve does: the words say so, and nobody is "invited again".
    expect(within(panel).getByText(/2 could not be emailed\. They are approved and can sign up/)).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: /again/ })).toBeNull();
    expect(panel.textContent).not.toMatch(/not invited yet/);
    // The rows say the same as a single approve that failed.
    expect(within(row("ha***@gm***.com")).getByText("Invite email not sent")).toBeTruthy();
    expect(leaks()).toEqual([]);

    api.resendInvite.mockResolvedValue({ signup: invited(1), mail: "sent" });
    await act(async () => {
      fireEvent.click(within(panel).getByRole("button", { name: "Resend invite to ha***@gm***.com" }));
    });
    expect(api.resendInvite).toHaveBeenCalledWith("w1");
    expect(api.inviteSignups).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Sent the invite email to ha***@gm***.com.")).toBeTruthy();
    // The one that went out leaves the panel, the other stays.
    expect(within(panel).queryByText("ha***@gm***.com")).toBeNull();
    expect(within(panel).getByText("je***@fa***.org")).toBeTruthy();
  });

  it("offers a resend for each one the mail service did not confirm, with the check to make first", async () => {
    api.listWaitlist.mockResolvedValue(page([unsure(1), signup(2), signup(3)]));
    await invite({ unsure: 1, unsure_signups: [unsure(1)] });
    const panel = await screen.findByRole("region", { name: "Invite emails that did not go out" });
    expect(within(panel).getByText(/1 invite email may have been sent \(the mail service did not answer in time\)/)).toBeTruthy();
    expect(within(panel).getByText(/Check their inbox or the mail provider's log before you choose Resend invite, so nobody gets two/)).toBeTruthy();
    expect(within(row("ha***@gm***.com")).getByText("Invite email unconfirmed")).toBeTruthy();
    api.resendInvite.mockResolvedValue({ signup: invited(1, { invite_unsure_at: null }), mail: "sent" });
    await act(async () => {
      fireEvent.click(within(panel).getByRole("button", { name: "Resend invite to ha***@gm***.com" }));
    });
    expect(api.resendInvite).toHaveBeenCalledWith("w1");
    expect(await screen.findByText("Sent the invite email to ha***@gm***.com.")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Invite emails that did not go out" })).toBeNull();
    const after = within(row("ha***@gm***.com"));
    expect(after.getByText(/^Invite sent /)).toBeTruthy();
    expect(after.queryByText("Invite email unconfirmed")).toBeNull();
  });

  it("shows no such panel when every mail went out", async () => {
    await invite({ sent: 2 });
    expect(await screen.findByText("Invited 2 people.")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Invite emails that did not go out" })).toBeNull();
  });
});
