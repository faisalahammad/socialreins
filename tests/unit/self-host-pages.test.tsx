// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
let search = "";
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/", useSearchParams: () => new URLSearchParams(search) }));
const auth = vi.hoisted(() => ({ getProviders: vi.fn(), getMe: vi.fn() }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<typeof import("@/lib/auth")>()), ...auth }));
// There is no request in a unit test: the edition is whatever the test says.
const edition = vi.hoisted(() => ({ self: false }));
vi.mock("@/lib/edition-server", () => ({ isSelfHosted: async () => edition.self, currentEdition: async () => (edition.self ? "self-hosted" : "cloud"), currentOrigin: async (f: string) => f }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-nonce": "n" }) }));
vi.mock("@/components/github-link", () => ({ GitHubStars: () => null, GitHubLink: () => null }));

import { DocBody } from "@/components/docs";
import { HostedLink } from "@/components/hosted-link";
import { JsonLd } from "@/components/json-ld";
import { LoginFormWithError } from "@/components/login-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const providers = (signup: "open" | "closed" | null = null) => ({ google: false, turnstileSiteKey: null, signup, mail: true, termsUrl: null, privacyUrl: null });

beforeEach(() => {
  edition.self = false;
  search = "";
  router.replace.mockReset();
  auth.getProviders.mockReset().mockResolvedValue(providers());
  auth.getMe.mockReset().mockResolvedValue("signed_out");
  delete document.documentElement.dataset.edition;
});
afterEach(cleanup);

const links = (root: ParentNode = document.body) => [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));
const hiddenLinks = (hrefs: (string | null)[]) => hrefs.filter((h) => h && /^\/(pricing|compare|features|guides|tools|changelog|app-status|socials|post-types)(\/|#|$)/.test(h));

describe("the header and the footer", () => {
  it("link a self-hosted install to the pages it serves and to no marketing page", async () => {
    edition.self = true;
    const { container } = render(
      <>
        {await SiteHeader({})}
        {await SiteFooter({ badges: true })}
      </>,
    );
    const hrefs = links(container);
    expect(hiddenLinks(hrefs)).toEqual([]);
    expect(hrefs).toEqual(expect.arrayContaining(["/docs", "/contact", "/status", "/terms", "/privacy", "/signup"]));
    expect(screen.queryByRole("region", { name: "Featured on directory sites" })).toBeNull();
    expect(container.textContent).not.toContain("SocialReins is run by Binary Labs");
    expect(container.textContent).toContain("This server is run by its own operator");
  });

  it("keep Cloud's links, its directory badges and its copyright line", async () => {
    const { container } = render(
      <>
        {await SiteHeader({})}
        {await SiteFooter({ badges: true })}
      </>,
    );
    const hrefs = links(container);
    for (const path of ["/pricing", "/compare", "/features", "/guides", "/tools", "/changelog", "/app-status", "/post-types"]) expect(hrefs, path).toContain(path);
    expect(container.textContent).toContain("SocialReins is run by Binary Labs LLC and built with Bytech.");
    expect(screen.getByRole("region", { name: "Featured on directory sites" })).toBeTruthy();
  });
});

describe("structured data", () => {
  it("is written on Cloud and left out of a self-hosted install, where it would name socialreins.com", async () => {
    const cloud = render(await JsonLd({ data: { "@type": "Organization" } }));
    expect(cloud.container.querySelector('script[type="application/ld+json"]')).not.toBeNull();
    cleanup();
    edition.self = true;
    expect(await JsonLd({ data: { "@type": "Organization" } })).toBeNull();
  });
});

describe("a link from the docs to Cloud's website", () => {
  it("is the ordinary link on Cloud", () => {
    render(<HostedLink own={false} href="/pricing">Pricing</HostedLink>);
    const a = screen.getByRole("link", { name: "Pricing" });
    expect(a.getAttribute("href")).toBe("/pricing");
    expect(a.getAttribute("target")).toBeNull();
  });

  it("leaves a self-hosted install for the page on socialreins.com, in a new tab", () => {
    render(<HostedLink own href="/changelog">Changelog</HostedLink>);
    const a = screen.getByRole("link", { name: "Changelog" });
    expect(a.getAttribute("href")).toBe("https://socialreins.com/changelog");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toContain("noopener");
  });

  it("is how every guide reaches those pages: no guide links to a page a self-hosted install hides", () => {
    for (const mode of ["self-hosted", "cloud"] as const) {
      for (const guide of ["start", "use", "comments", "inbox", "networks", "ai", "apps", "operate"] as const) {
        if (mode === "cloud" && guide === "operate") continue;
        const { container, unmount } = render(<DocBody mode={mode} guide={guide} own />);
        expect(hiddenLinks(links(container)), `${mode}/${guide}`).toEqual([]);
        unmount();
      }
    }
  });

  it("keeps the links of Cloud's guides as they were", () => {
    const { container } = render(<DocBody mode="cloud" guide="start" />);
    expect(links(container)).toEqual(expect.arrayContaining(["/pricing", "/app-status", "/docs/cloud/use"]));
  });
});

describe("the sign-in page a self-hosted install's front door leads to", () => {
  it("takes a visitor who is signed in on to the app", async () => {
    search = "door=1";
    auth.getMe.mockResolvedValue({ user: { id: "u" } });
    render(<LoginFormWithError mode="login" />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/t/_/home"));
  });

  it("keeps a visitor who is not signed in on the form, and takes the marker out of the address", async () => {
    search = "door=1";
    window.history.replaceState(null, "", "/login?door=1");
    render(<LoginFormWithError mode="login" />);
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: /email/i })).toBeTruthy();
  });

  it("asks nothing about a session without the marker, as before", async () => {
    render(<LoginFormWithError mode="login" />);
    await waitFor(() => expect(auth.getProviders).toHaveBeenCalled());
    expect(auth.getMe).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("does not run on the sign-up page", async () => {
    search = "door=1";
    auth.getMe.mockResolvedValue({ user: { id: "u" } });
    render(<LoginFormWithError mode="signup" />);
    await waitFor(() => expect(auth.getProviders).toHaveBeenCalled());
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("points a closed sign-up to whoever runs the server, not to a waitlist form the install does not have", async () => {
    auth.getProviders.mockResolvedValue(providers("closed"));
    document.documentElement.dataset.edition = "self-hosted";
    render(<LoginFormWithError mode="signup" />);
    await screen.findByText(/Sign-up is closed for now/);
    expect(screen.queryByRole("link", { name: "join the waitlist" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("ask whoever runs this server to invite you");
  });

  it("keeps the waitlist link on Cloud", async () => {
    auth.getProviders.mockResolvedValue(providers("closed"));
    render(<LoginFormWithError mode="signup" />);
    expect((await screen.findByRole("link", { name: "join the waitlist" })).getAttribute("href")).toBe("/#waitlist");
  });
});
