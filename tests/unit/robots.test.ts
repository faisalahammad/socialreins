import { describe, expect, it } from "vitest";
import robots, { privatePaths } from "@/app/robots";
import { seoPages } from "@/lib/seo";

// A robots.txt path is a plain prefix and the longest matching rule wins, so one private entry can quietly close a
// public page: "/t" would close /tools, /terms, /threads and /tiktok. These tests hold the two apart.

// Google's matching: a rule is a path prefix, and a trailing `$` pins it to the end of the path.
const closes = (rule: string, path: string) => (rule.endsWith("$") ? path === rule.slice(0, -1) : path.startsWith(rule));

const rules = robots().rules;
const groups = Array.isArray(rules) ? rules : [rules];

describe("robots.txt", () => {
  it("leaves every public page open to a crawler", () => {
    for (const group of groups) {
      for (const page of seoPages) {
        const blocked = (Array.isArray(group.disallow) ? group.disallow : [group.disallow ?? ""]).filter((prefix) => prefix && closes(prefix, page.path));
        expect(blocked, `${page.path} is blocked by ${blocked.join(", ")}`).toEqual([]);
      }
    }
  });

  it("still shuts the app, a team, a public post, the admin console and the sign-in pages", () => {
    for (const path of ["/app", "/t/acme", "/p/abc123", "/admin", "/login", "/invitations/tok"]) {
      expect(privatePaths.some((prefix) => closes(prefix, path)), path).toBe(true);
    }
  });

  it("shuts the bare /app and its pages, but not /app-status or another page that only starts with the same letters", () => {
    for (const path of ["/app", "/app/", "/app/home", "/app/t/acme/posts"]) {
      expect(privatePaths.some((prefix) => closes(prefix, path)), path).toBe(true);
    }
    for (const path of ["/app-status", "/apps", "/application"]) {
      expect(privatePaths.some((prefix) => closes(prefix, path)), path).toBe(false);
    }
  });

  it("names the AI crawlers with the same rules as everyone else", () => {
    const named = groups.map((g) => (Array.isArray(g.userAgent) ? g.userAgent : [g.userAgent])).flat();
    for (const agent of ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai"]) {
      expect(named).toContain(agent);
    }
    for (const group of groups) expect(group.allow).toBe("/");
  });

  it("names the sitemap", () => {
    expect(robots().sitemap).toBe("https://socialreins.com/sitemap.xml");
  });
});
