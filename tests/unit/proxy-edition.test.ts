import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { marketingRoutes } from "@/lib/edition";
import { proxy } from "@/proxy";

vi.mock("@/lib/error-tracking-runtime", () => ({ runtimeBrowserDsn: async () => null }));

// vitest.config.ts sets the edition to Cloud for the whole suite; these tests start from the address alone, like a real server with nothing set.
beforeEach(() => vi.stubEnv("SOCIALREINS_EDITION", ""));
afterEach(() => vi.unstubAllEnvs());

const run = (path: string, host: string, extra: Record<string, string> = {}) => proxy(new NextRequest(`http://${host}${path}`, { headers: { host, ...extra } }));
const passes = (res: Response) => !res.headers.get("location") && !res.headers.get("x-middleware-rewrite") && !res.headers.has("content-type");

const SELF = "app.example.com";
const CLOUD = "socialreins.com";

describe("the front door of a self-hosted install", () => {
  it("sends / to the sign-in page, with the same security headers as a page, and keeps no copy", async () => {
    const res = await run("/", SELF);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`http://${SELF}/login?door=1`);
    expect(res.headers.get("cache-control")).toBe("no-store");
    for (const key of ["Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Strict-Transport-Security"]) expect(res.headers.get(key), key).toBeTruthy();
  });

  it("does the same on localhost and on a bare IP, where docker compose and a first try run", async () => {
    for (const host of ["localhost:3000", "127.0.0.1:3000", "192.168.1.5:3000", "myapp.up.railway.app"]) {
      const res = await run("/", host);
      const to = new URL(res.headers.get("location")!);
      expect(to.pathname + to.search, host).toBe("/login?door=1");
    }
  });

  it("answers Railway's health check on / with the home page, never a redirect", async () => {
    const res = await run("/", "healthcheck.railway.app");
    expect(passes(res)).toBe(true);
  });

  it("leaves Cloud's home page exactly as it is", async () => {
    const res = await run("/", CLOUD);
    expect(passes(res)).toBe(true);
    expect(res.headers.get("x-middleware-request-x-nonce")).toBeTruthy();
    expect(passes(await run("/", "www.socialreins.com"))).toBe(true);
  });
});

describe("the marketing pages on a self-hosted install", () => {
  const pages = [...marketingRoutes, "/compare/postiz", "/features/automations", "/guides/schedule-post-to-several-networks", "/guides/rss.xml", "/tools/character-counter"];

  it("are a 404 through the site's not-found page, and never kept", async () => {
    for (const path of pages) {
      const res = await run(path, SELF);
      expect(res.headers.get("x-middleware-rewrite"), path).toBe(`http://${SELF}/_not-found`);
      expect(res.headers.get("cache-control"), path).toBe("no-store");
      expect(res.headers.get("Content-Security-Policy"), path).toBeTruthy();
    }
  });

  it("are served as they were on Cloud", async () => {
    for (const path of pages) expect(passes(await run(path, CLOUD)), path).toBe(true);
  });

  it("leave the app, the sign-in pages, the docs, the legal pages and the health pages alone", async () => {
    for (const path of ["/login", "/signup", "/t/acme/home", "/admin", "/admin/settings/server", "/docs", "/docs/self-hosted", "/docs/api", "/docs/self-hosted.md", "/terms", "/privacy", "/data-deletion", "/status", "/contact", "/version", "/config.js", "/waitlist/verify", "/oauth/authorize", "/invitations/tok", "/p/abc123", "/manifest.webmanifest", "/llms-full.txt", "/icon.svg"]) {
      expect(passes(await run(path, SELF)), path).toBe(true);
    }
  });
});

describe("the files a self-hosted install makes for itself", () => {
  const text = async (path: string, host = SELF, extra: Record<string, string> = {}) => {
    const res = await run(path, host, extra);
    return { res, body: await res.text() };
  };

  it("lists, in sitemap.xml, only pages it serves, at its own address", async () => {
    const { res, body } = await text("/sitemap.xml", SELF, { "x-forwarded-proto": "https" });
    expect(res.headers.get("content-type")).toContain("application/xml");
    expect(body).toContain("<loc>https://app.example.com/docs/self-hosted</loc>");
    expect(body).toContain("<loc>https://app.example.com/terms</loc>");
    expect(body).not.toContain("socialreins.com");
    for (const route of marketingRoutes) expect(body, route).not.toContain(`https://app.example.com${route}<`);
    expect(body).not.toContain("<loc>https://app.example.com</loc>");
    expect(body).not.toContain("<loc>https://app.example.com/</loc>");
  });

  it("names its own sitemap in robots.txt and keeps the private paths shut", async () => {
    const { body } = await text("/robots.txt", SELF, { "x-forwarded-proto": "https" });
    expect(body).toContain("Sitemap: https://app.example.com/sitemap.xml");
    expect(body).toContain("Disallow: /admin");
    expect(body).toContain("Disallow: /t/");
    expect(body).not.toContain("socialreins.com");
  });

  it("lists, in llms.txt, the docs as Markdown and no page it does not serve", async () => {
    const { res, body } = await text("/llms.txt", SELF, { "x-forwarded-proto": "https" });
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(body).toContain("(https://app.example.com/docs/self-hosted.md)");
    expect(body).toContain("(https://app.example.com/docs.md)");
    expect(body).not.toContain("socialreins.com/");
    for (const hidden of ["/pricing", "/compare", "/guides", "/tools", "/features", "/changelog", "/post-types"]) expect(body, hidden).not.toContain(`app.example.com${hidden}`);
    expect(body).not.toContain("## Compare");
    expect(body).toContain("github.com/socialreins");
  });

  it("are left to the app's own files on Cloud", async () => {
    for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt"]) expect(passes(await run(path, CLOUD)), path).toBe(true);
  });
});

describe("SOCIALREINS_EDITION and the address", () => {
  it("makes localhost Cloud's pages for a developer or a test run", async () => {
    vi.stubEnv("SOCIALREINS_EDITION", "cloud");
    expect(passes(await run("/", "localhost:3000"))).toBe(true);
    expect(passes(await run("/pricing", "localhost:3000"))).toBe(true);
  });

  it("makes a self-hosted install of an address that looks like Cloud's, when the setting says so", async () => {
    vi.stubEnv("SOCIALREINS_EDITION", "self-hosted");
    expect((await run("/", CLOUD)).headers.get("location")).toBe(`http://${CLOUD}/login?door=1`);
  });

  it("takes the edition a server hands its own call, on loopback only", async () => {
    expect(passes(await run("/docs/self-hosted", "127.0.0.1:3000", { "x-edition": "cloud" }))).toBe(true);
    expect((await run("/", "127.0.0.1:3000", { "x-edition": "cloud" })).headers.get("location")).toBeNull();
    // From outside the header means nothing: neither way.
    expect((await run("/", SELF, { "x-edition": "cloud" })).headers.get("location")).toBe(`http://${SELF}/login?door=1`);
    expect((await run("/pricing", CLOUD, { "x-edition": "self-hosted" })).headers.get("x-middleware-rewrite")).toBeNull();
  });
});
