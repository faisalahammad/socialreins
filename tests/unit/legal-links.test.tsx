// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
const auth = vi.hoisted(() => ({ getProviders: vi.fn(), getMe: vi.fn(), acceptTerms: vi.fn(), signOut: vi.fn() }));
// The footer asks which edition this request is (lib/edition.ts); there is no request here, and these tests are about Cloud's footer.
vi.mock("@/lib/edition-server", () => ({ isSelfHosted: async () => false }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("@/lib/auth")>()), ...auth }));

import { AuthPage } from "@/components/auth-page";
import { forgetLegalAddresses, isHostedSite, legalAddresses, LegalLink } from "@/components/legal-links";
import { SiteFooter } from "@/components/site-footer";
import { TermsAccept } from "@/components/terms-accept";
import { legalUrl } from "@/lib/auth";

const providers = (termsUrl: string | null, privacyUrl: string | null) => ({ google: false, turnstileSiteKey: null, signup: null, mail: null, termsUrl, privacyUrl });
const OWN = { terms: "https://example.com/terms", privacy: "https://example.com/privacy" };

beforeEach(() => {
  forgetLegalAddresses();
  for (const f of Object.values(auth)) f.mockReset();
  auth.getProviders.mockResolvedValue(providers(null, null));
  auth.getMe.mockResolvedValue({ user: { id: "u", email: "a@example.com", terms: { accepted: false, version: null, current: "2026-11-30" } } });
});
afterEach(cleanup);

describe("an address brain sends for a legal text", () => {
  it("is linked to only when it is an http or https address", () => {
    expect(legalUrl("https://example.com/terms")).toBe("https://example.com/terms");
    expect(legalUrl("http://localhost:3000/privacy")).toBe("http://localhost:3000/privacy");
    for (const bad of ["javascript:alert(1)", "data:text/html,hi", "example.com/terms", "", null, undefined, 5, {}]) expect(legalUrl(bad)).toBeNull();
  });
});

describe("the link to a legal text", () => {
  it("goes to this site's own page while the server has no address of its own", async () => {
    render(<LegalLink kind="terms" className="x">Terms</LegalLink>);
    await waitFor(() => expect(auth.getProviders).toHaveBeenCalled());
    const link = screen.getByRole("link", { name: "Terms" });
    expect(link.getAttribute("href")).toBe("/terms");
    expect(link.getAttribute("target")).toBeNull();
  });

  it("goes to the operator's own address, in a new tab, once brain has one", async () => {
    auth.getProviders.mockResolvedValue(providers(OWN.terms, OWN.privacy));
    render(
      <>
        <LegalLink kind="terms" className="x">Terms</LegalLink>
        <LegalLink kind="privacy" className="x">Privacy</LegalLink>
      </>,
    );
    await waitFor(() => expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe(OWN.terms));
    const terms = screen.getByRole("link", { name: "Terms" });
    expect(terms.getAttribute("target")).toBe("_blank");
    expect(terms.getAttribute("rel")).toBe("noopener noreferrer");
    await waitFor(() => expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe(OWN.privacy));
    // Both links share one read.
    expect(auth.getProviders).toHaveBeenCalledTimes(1);
  });

  it("changes one text and keeps the hosted page for the other", async () => {
    auth.getProviders.mockResolvedValue(providers(OWN.terms, null));
    render(
      <>
        <LegalLink kind="terms" className="x">Terms</LegalLink>
        <LegalLink kind="privacy" className="x">Privacy</LegalLink>
      </>,
    );
    await waitFor(() => expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe(OWN.terms));
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
  });

  it("asks again after half a minute, so an address an admin just saved shows without a reload", async () => {
    await legalAddresses(1_000);
    await legalAddresses(20_000);
    expect(auth.getProviders).toHaveBeenCalledTimes(1);
    auth.getProviders.mockResolvedValue(providers(OWN.terms, OWN.privacy));
    expect(await legalAddresses(40_000)).toEqual(OWN);
    expect(auth.getProviders).toHaveBeenCalledTimes(2);
  });
});

describe("the hosted service", () => {
  it("is socialreins.com and its subdomains, and nothing that only ends alike", () => {
    expect(isHostedSite("socialreins.com")).toBe(true);
    expect(isHostedSite("app.socialreins.com")).toBe(true);
    for (const other of ["localhost", "notsocialreins.com", "socialreins.com.evil.example", "social.example.org"]) expect(isHostedSite(other)).toBe(false);
  });

  it("makes no request to brain for the addresses, so its pages cost nothing extra", async () => {
    vi.stubGlobal("location", { hostname: "socialreins.com" });
    try {
      expect(await legalAddresses()).toEqual({ terms: null, privacy: null });
      render(<LegalLink kind="privacy" className="x">Privacy</LegalLink>);
      expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
      expect(auth.getProviders).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("the places that link to them", () => {
  it("the sign-up line follows the operator's own addresses", async () => {
    auth.getProviders.mockResolvedValue(providers(OWN.terms, OWN.privacy));
    render(<AuthPage title="Create your account" terms>form</AuthPage>);
    await waitFor(() => expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe(OWN.terms));
    await waitFor(() => expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe(OWN.privacy));
  });

  it("the sign-up line keeps the hosted pages by default", async () => {
    render(<AuthPage title="Create your account" terms>form</AuthPage>);
    await waitFor(() => expect(auth.getProviders).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe("/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
  });

  it("the footer follows them too", async () => {
    auth.getProviders.mockResolvedValue(providers(OWN.terms, OWN.privacy));
    render(await SiteFooter({}));
    await waitFor(() => expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe(OWN.terms));
    await waitFor(() => expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe(OWN.privacy));
  });

  it("the accept screen names the hosted service and describes its texts while the server has none of its own", async () => {
    render(<TermsAccept />);
    await screen.findByRole("button", { name: "I agree to the Terms and Privacy Policy" });
    expect(document.body.textContent).toContain("SocialReins is run by Binary Labs LLC.");
    expect(screen.getByRole("link", { name: "Terms of Service" }).getAttribute("href")).toBe("/terms");
    expect(document.body.textContent).toContain("what the service does and does not promise");
  });

  it("the accept screen links to the operator's own texts and does not speak for the hosted service", async () => {
    auth.getProviders.mockResolvedValue(providers(OWN.terms, OWN.privacy));
    render(<TermsAccept />);
    await screen.findByRole("button", { name: "I agree to the Terms and Privacy Policy" });
    expect(document.body.textContent).not.toContain("Binary Labs");
    expect(document.body.textContent).not.toContain("what the service does and does not promise");
    expect(document.body.textContent).toContain("the two documents that cover this server");
    // The text and each link read the answer through their own hook, so the links can follow the text by a tick.
    await waitFor(() => expect(screen.getByRole("link", { name: "Terms of Service" }).getAttribute("href")).toBe(OWN.terms));
    await waitFor(() => expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe(OWN.privacy));
  });
});
