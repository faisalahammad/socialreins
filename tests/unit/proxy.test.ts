import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { badges } from "@/components/featured-badges";
import { permissionsPolicy } from "@/lib/security";
import { forgetWalls } from "@/lib/wall-address";
import { proxy } from "@/proxy";

// Error tracking is read from brain at run time (tests/unit/proxy-error-tracking.test.ts); here it is off, so no test below asks brain for it.
vi.mock("@/lib/error-tracking-runtime", () => ({ runtimeBrowserDsn: async () => null }));

afterEach(() => vi.unstubAllGlobals());

const run = async (path = "/") => proxy(new NextRequest(`http://localhost:3000${path}`));

const nonceOf = (csp: string) => /script-src [^;]*'nonce-([^']+)'/.exec(csp)?.[1];

describe("proxy CSP", () => {
  it("allows Cloudflare Turnstile's script and frame, and brain in connect-src", async () => {
    const csp = (await run()).headers.get("Content-Security-Policy")!;
    expect(csp).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toMatch(/frame-src https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toMatch(/connect-src 'self' https?:\/\//);
  });

  it("gives every request a nonce and drops 'unsafe-inline' from script-src", async () => {
    const res = await run("/pricing");
    const a = res.headers.get("Content-Security-Policy")!;
    const b = (await run("/pricing")).headers.get("Content-Security-Policy")!;
    const scriptSrc = a.split("; ").find((d) => d.startsWith("script-src "))!;
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(nonceOf(a)).toBeTruthy();
    expect(nonceOf(a)).not.toBe(nonceOf(b));
    // The layout reads this request header and puts the same value on its inline scripts.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonceOf(a));
  });

  it("puts the same headers on a redirect as on a page", async () => {
    const res = await run("/app/connections?connected=x");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("http://localhost:3000/connections?connected=x");
    for (const key of ["Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Strict-Transport-Security"]) expect(res.headers.get(key), key).toBeTruthy();
    expect(res.headers.get("Content-Security-Policy")).toMatch(/frame-ancestors 'none'/);
  });

  it("allows every footer directory badge image host in img-src", async () => {
    const csp = (await run()).headers.get("Content-Security-Policy")!;
    const img = csp.split("; ").find((d) => d.startsWith("img-src "))!;
    for (const badge of badges) expect(img, badge.src).toContain(new URL(badge.src).origin);
    // Hype Star: that one image, not the whole host.
    expect(img.split(" ")).toContain("https://hypestar.org/badges/support-hype-star-auto-v2.svg");
    expect(img.split(" ")).not.toContain("https://hypestar.org");
  });

  it("turns off the features the app does not use and keeps passkeys and the clipboard", async () => {
    expect(permissionsPolicy()).toContain("camera=()");
    expect(permissionsPolicy()).toContain("microphone=()");
    expect(permissionsPolicy()).toContain("geolocation=()");
    expect(permissionsPolicy()).toContain("payment=()");
    expect(permissionsPolicy()).toContain("publickey-credentials-get=(self)");
    expect(permissionsPolicy()).toContain("clipboard-write=(self)");
  });
});

describe("proxy and a wall that is no team's", () => {
  it("sends the address to the site's not-found page, which answers the real 404", async () => {
    forgetWalls();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    const res = await run("/wall/not-a-team");
    expect(res.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/_not-found");
    expect(res.headers.get("x-middleware-request-x-wall-missing")).toBe("1");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Content-Security-Policy")).toMatch(/frame-ancestors 'none'/);
  });

  it("leaves a wall that is a team's to the page", async () => {
    forgetWalls();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ team: "Acme Co.", items: [] })));
    const res = await run("/wall/acme");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-request-x-wall-missing")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("leaves the page to say so when brain cannot be asked", async () => {
    forgetWalls();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    const res = await run("/wall/acme");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
  });
});

describe("proxy and a link in bio page that is none's", () => {
  it("answers a handle brain does not know with the not-found page, marked for the bio words", async () => {
    forgetWalls();
    const get = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", get);
    const res = await run("/l/nobody-here");
    expect(res.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/_not-found");
    expect(res.headers.get("x-middleware-request-x-bio-missing")).toBe("1");
    expect(res.headers.get("x-middleware-request-x-wall-missing")).toBeNull();
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect((get.mock.calls[0] as unknown as [string])[0]).toMatch(/\/v1\/public\/bio\/nobody-here$/);
  });

  it("leaves a page that is there to the page", async () => {
    forgetWalls();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ handle: "acme-coffee", title: "Acme", bio: "", avatar_url: null, links: [] })));
    const res = await run("/l/acme-coffee");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("sends a handle that was renamed to its new address", async () => {
    forgetWalls();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "not_found", moved_to: "acme-coffee" }, { status: 404 })));
    const res = await run("/l/old-handle");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/l/acme-coffee");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
