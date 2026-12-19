import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  editionOf,
  FRONT_DOOR,
  hiddenOnSelfHost,
  hostOf,
  isCloudHost,
  isHealthcheckHost,
  isLoopbackHost,
  listedOnSelfHost,
  marketingRoutes,
  originOf,
  selfHostedRoutes,
} from "@/lib/edition";
import { seoPages } from "@/lib/seo";

describe("which edition a request is", () => {
  it("is Cloud on socialreins.com and its subdomains, with or without a port or capitals", () => {
    for (const host of ["socialreins.com", "www.socialreins.com", "brain.socialreins.com", "SocialReins.com", "socialreins.com:443", "socialreins.com."]) {
      expect(editionOf({ host }), host).toBe("cloud");
    }
  });

  it("is self-hosted on every other address, so a self-host never looks like Cloud by accident", () => {
    for (const host of ["app.example.com", "localhost:3000", "127.0.0.1", "192.168.1.5:3000", "social.example.org", "socialreins.com.evil.example", "notsocialreins.com", "xsocialreins.com", "myapp.up.railway.app", ""]) {
      expect(editionOf({ host }), host).toBe("self-hosted");
    }
    expect(editionOf({ host: null })).toBe("self-hosted");
    expect(editionOf({ host: undefined })).toBe("self-hosted");
  });

  it("lets SOCIALREINS_EDITION decide, in either direction", () => {
    expect(editionOf({ host: "localhost:3000", setting: "cloud" })).toBe("cloud");
    expect(editionOf({ host: "socialreins.com", setting: "self-hosted" })).toBe("self-hosted");
    expect(editionOf({ host: "app.example.com", setting: " cloud " })).toBe("cloud");
  });

  it("ignores a setting it does not know, and falls back to the address", () => {
    for (const setting of ["", "Cloud", "hosted", "true", "selfhosted", undefined, null]) {
      expect(editionOf({ host: "app.example.com", setting }), String(setting)).toBe("self-hosted");
      expect(editionOf({ host: "socialreins.com", setting }), String(setting)).toBe("cloud");
    }
  });

  it("takes the edition a server hands its own call only on a loopback address", () => {
    expect(editionOf({ host: "127.0.0.1:3000", hint: "cloud" })).toBe("cloud");
    expect(editionOf({ host: "localhost:3000", hint: "self-hosted" })).toBe("self-hosted");
    expect(editionOf({ host: "[::1]:3000", hint: "cloud" })).toBe("cloud");
    // From outside, a header changes nothing: neither way.
    expect(editionOf({ host: "app.example.com", hint: "cloud" })).toBe("self-hosted");
    expect(editionOf({ host: "socialreins.com", hint: "self-hosted" })).toBe("cloud");
    expect(editionOf({ host: "127.0.0.1:3000", hint: "nonsense" })).toBe("self-hosted");
  });

  it("lets the setting win over the carried edition", () => {
    expect(editionOf({ host: "127.0.0.1:3000", setting: "cloud", hint: "self-hosted" })).toBe("cloud");
  });

  it("reads hosts the way the helpers promise", () => {
    expect(hostOf(" Example.COM:8080 ")).toBe("example.com");
    expect(isCloudHost("socialreins.com.")).toBe(true);
    expect(isCloudHost("evilsocialreins.com")).toBe(false);
    expect(isLoopbackHost("LOCALHOST:3000")).toBe(true);
    expect(isLoopbackHost("localhost.evil.example")).toBe(false);
    expect(isHealthcheckHost("healthcheck.railway.app")).toBe(true);
    expect(isHealthcheckHost("healthcheck.railway.app.evil.example")).toBe(false);
  });
});

describe("what a self-hosted install serves", () => {
  it("hides the marketing pages and everything under them, and only those", () => {
    for (const path of ["/ai-agents", "/ai-agents/chatgpt", "/ai-agents/claude-code", "/pricing", "/compare", "/compare/postiz", "/features/automations", "/guides", "/guides/rss.xml", "/tools/character-counter", "/changelog", "/app-status", "/socials", "/post-types", "/bluesky", "/x", "/youtube"]) {
      expect(hiddenOnSelfHost(path), path).toBe(true);
    }
    for (const path of ["/", "/login", "/signup", "/t/_/home", "/admin/settings/server", "/docs", "/docs/self-hosted", "/docs/api", "/terms", "/privacy", "/data-deletion", "/status", "/contact", "/version", "/config.js", "/waitlist/verify", "/p/abc", "/l/me", "/wall/acme"]) {
      expect(hiddenOnSelfHost(path), path).toBe(false);
    }
  });

  it("matches whole path segments: /xylophone is not /x, /toolbox is not /tools, /pricing-table is not /pricing", () => {
    for (const path of ["/xylophone", "/toolbox", "/pricing-table", "/features-list", "/x-ray"]) expect(hiddenOnSelfHost(path), path).toBe(false);
  });

  it("lists the docs and the legal pages and never the bare home page or a hidden one", () => {
    expect(listedOnSelfHost("/")).toBe(false);
    expect(listedOnSelfHost("/docs/self-hosted")).toBe(true);
    expect(listedOnSelfHost("/terms")).toBe(true);
    expect(listedOnSelfHost("/pricing")).toBe(false);
    const listed = seoPages.filter((p) => listedOnSelfHost(p.path)).map((p) => p.path);
    expect(listed).toContain("/docs/self-hosted");
    expect(listed.some((p) => hiddenOnSelfHost(p) || p === "/")).toBe(false);
  });

  it("sends the front door to the sign-in page", () => {
    expect(FRONT_DOOR).toBe("/login?door=1");
    expect(hiddenOnSelfHost(FRONT_DOOR.split("?")[0])).toBe(false);
  });

  it("puts no page on both lists", () => {
    for (const r of marketingRoutes) expect((selfHostedRoutes as readonly string[]).includes(r), r).toBe(false);
  });

  it("has decided every route of app/: a new page must be put on one list or the other", () => {
    const skip = new Set(["layout.tsx", "page.tsx", "error.tsx", "global-error.tsx", "globals.css", "not-found.tsx", "opengraph-image.alt.txt", "twitter-image.alt.txt"]);
    const special: Record<string, string> = { "manifest.ts": "/manifest.webmanifest", "robots.ts": "/robots.txt", "sitemap.ts": "/sitemap.xml" };
    const segments = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        if (skip.has(name)) return [];
        // A route group adds no path segment: its children are top-level routes.
        if (/^\(.+\)$/.test(name)) return segments(join(dir, name));
        return [special[name] ?? `/${name}`];
      });
    const decided = new Set<string>([...marketingRoutes, ...selfHostedRoutes]);
    const found = segments(join(process.cwd(), "app"));
    expect(found.filter((r) => !decided.has(r)), "routes with no decision in lib/edition.ts").toEqual([]);
    // And nothing on the lists is gone: a stale entry would hide a page that comes back under that name.
    const real = new Set(found);
    expect([...decided].filter((r) => !real.has(r) && !statExists(r)), "entries with no route").toEqual([]);
  });
});

// The routes that are files of public/ or built by Next from a file of app/ under another name.
const statExists = (route: string) => {
  try {
    return statSync(join(process.cwd(), "public", route)).isFile();
  } catch {
    return false;
  }
};

describe("the address a self-hosted install lists", () => {
  const headers = (h: Record<string, string>) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });
  it("is the one the visitor used", () => {
    expect(originOf(headers({ host: "app.example.com", "x-forwarded-proto": "https" }), "https://fallback.example")).toBe("https://app.example.com");
    expect(originOf(headers({ host: "app.example.com" }), "https://fallback.example")).toBe("https://app.example.com");
    expect(originOf(headers({ host: "localhost:3000" }), "https://fallback.example")).toBe("http://localhost:3000");
    expect(originOf(headers({ host: "app.example.com", "x-forwarded-proto": "http" }), "https://fallback.example")).toBe("http://app.example.com");
  });
  it("falls back to a fixed address when the host is missing or not a host", () => {
    expect(originOf(headers({}), "https://fallback.example")).toBe("https://fallback.example");
    expect(originOf(headers({ host: "evil.example/<script>" }), "https://fallback.example")).toBe("https://fallback.example");
  });
});
