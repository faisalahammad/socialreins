// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/auth")>()),
  getProviders: vi.fn(async () => ({ google: false, turnstileSiteKey: null })),
  requestLink: vi.fn(async () => "sent" as const),
}));
vi.mock("next/link", () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));

import { getProviders } from "@/lib/auth";
import { EmailLinkForm, RESEND_AFTER_MS } from "@/components/email-link-form";

const providers = (mail: boolean | null) => vi.mocked(getProviders).mockResolvedValue({ google: false, turnstileSiteKey: null, signup: null, mail, termsUrl: null, privacyUrl: null });
const sendLink = async () => {
  fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "a@b.co" } });
  await act(async () => {
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
  });
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("EmailLinkForm", () => {
  it("offers to send the link again once a minute has passed", async () => {
    vi.useFakeTimers();
    render(<EmailLinkForm mode="login" />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.co" } });
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    });
    expect(screen.getByRole("heading", { name: "Check your email" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use a different email" })).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(RESEND_AFTER_MS - 1000);
    });
    expect(screen.queryByRole("button", { name: "Go back and send it again" })).toBeNull();
    expect(screen.queryByText(/Didn't get it/)).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText(/Didn't get it/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Go back and send it again" }));
    // Back at the form with the address still there.
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("a@b.co");
    // Sent again: the hint starts over.
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    });
    expect(screen.queryByText(/Didn't get it/)).toBeNull();
    expect(screen.getByRole("button", { name: "Use a different email" })).toBeTruthy();
  });

  it("says the link is on its way when the server sends mail", async () => {
    providers(true);
    render(<EmailLinkForm mode="login" />);
    await sendLink();
    expect(screen.getByText(/a link is on its way/)).toBeTruthy();
    expect(screen.queryByText(/server's log/)).toBeNull();
  });

  it("still says it is on its way when brain cannot say whether it sends mail", async () => {
    providers(null);
    render(<EmailLinkForm mode="login" />);
    await sendLink();
    expect(screen.getByText(/a link is on its way/)).toBeTruthy();
  });

  it("says where the link is when the server has no mail, and does not promise an email", async () => {
    providers(false);
    render(<EmailLinkForm mode="login" />);
    await sendLink();
    expect(screen.getByRole("heading", { name: "Check the server's log" })).toBeTruthy();
    const page = document.body.textContent ?? "";
    expect(page).toContain("No email is set up on this server, so nothing was sent to a@b.co");
    expect(page).toContain("the sign-in link is in the server's log");
    expect(page).toContain("docker compose logs brain | grep -o 'http[^ \"\\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1");
    expect(page).toContain("/auth/magic");
    expect(page).toMatch(/Railway/);
    expect(page).toContain("expires in 15 minutes");
    expect(page).not.toContain("on its way");
    expect(page).not.toMatch(/waitlist/);
  });

  it("does not send people to their spam folder when no mail was sent", async () => {
    providers(false);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<EmailLinkForm mode="login" />);
    await sendLink();
    await act(async () => {
      vi.advanceTimersByTime(RESEND_AFTER_MS + 1000);
    });
    expect(screen.queryByText(/spam/)).toBeNull();
    expect(screen.getByRole("button", { name: "Use a different email" })).toBeTruthy();
  });
});
