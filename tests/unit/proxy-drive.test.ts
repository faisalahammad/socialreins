import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetDrive } from "@/lib/drive-runtime";
import { proxy } from "@/proxy";

// brain's GET /auth/providers; `drive` is what it says about Google Drive for media.
const brain = (drive: boolean | undefined) => vi.fn<typeof fetch>(async () => Response.json({ google: true, error_tracking: null, ...(drive === undefined ? {} : { drive }) }));

const policy = async (path: string) => {
  const res = await proxy(new NextRequest(`http://localhost:3000${path}`));
  return Object.fromEntries(res.headers.get("Content-Security-Policy")!.split("; ").map((d) => [d.split(" ")[0], d]));
};

beforeEach(() => {
  forgetDrive();
  vi.stubEnv("BRAIN_URL", "https://api.example.com");
  vi.stubEnv("SENTRY_DSN", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the CSP and a post's video", () => {
  it("lets a team's pages play the video a post links, and every other page only ours", async () => {
    vi.stubGlobal("fetch", brain(false));
    expect((await policy("/t/acme/posts/new"))["media-src"]).toBe("media-src 'self' https://api.example.com https:");
    for (const path of ["/", "/pricing", "/login", "/l/someone"]) expect((await policy(path))["media-src"], path).toBe("media-src 'self' https://api.example.com");
  });
});

describe("the CSP and Google Drive for media", () => {
  it("lets Google's Picker load on a team's pages when brain offers Drive, and only its script and frames", async () => {
    vi.stubGlobal("fetch", brain(true));
    const csp = await policy("/t/acme/posts/new");
    expect(csp["script-src"]).toContain("https://apis.google.com");
    expect(csp["frame-src"]).toBe("frame-src https://challenges.cloudflare.com https://docs.google.com https://drive.google.com https://content.googleapis.com");
    // Nothing else of Google's: no wildcard, and connect-src and img-src stay as they were.
    expect(csp["connect-src"]).toBe("connect-src 'self' https://api.example.com");
    expect(csp["img-src"]).not.toMatch(/google\.com|googleapis/);
    expect(Object.values(csp).join(" ")).not.toMatch(/\*\.google/);
  });

  it("keeps the plain policy when brain does not offer Drive, or cannot say", async () => {
    for (const drive of [false, undefined]) {
      forgetDrive();
      vi.stubGlobal("fetch", brain(drive));
      const csp = await policy("/t/acme/posts/new");
      expect(csp["script-src"]).not.toContain("apis.google.com");
      expect(csp["frame-src"]).toBe("frame-src https://challenges.cloudflare.com");
    }
    forgetDrive();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    expect((await policy("/t/acme/posts/new"))["frame-src"]).toBe("frame-src https://challenges.cloudflare.com");
  });

  it("does not even ask brain on a page outside the team's, and gives those pages the plain policy", async () => {
    const fetcher = brain(true);
    vi.stubGlobal("fetch", fetcher);
    for (const path of ["/", "/pricing", "/docs", "/login", "/l/someone"]) {
      const csp = await policy(path);
      expect(csp["frame-src"], path).toBe("frame-src https://challenges.cloudflare.com");
      expect(csp["script-src"], path).not.toContain("apis.google.com");
    }
    const asked = fetcher.mock.calls.filter(([url]) => String(url).endsWith("/auth/providers"));
    expect(asked).toHaveLength(0);
  });

  it("remembers the answer for a while, so a page does not wait on brain each time", async () => {
    const fetcher = brain(true);
    vi.stubGlobal("fetch", fetcher);
    await policy("/t/acme/posts");
    await policy("/t/acme/team/drive");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
