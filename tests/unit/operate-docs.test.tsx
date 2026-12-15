// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/docs/self-hosted/operate", useSearchParams: () => new URLSearchParams() }));

import { DocBody, guides } from "@/components/docs";
import { pageOfSegments } from "@/lib/doc-markdown";
import { RELEASE } from "@/lib/release";
import { docGuides, docPath, llmsTxt, seoPage, seoPages, sitemapEntries } from "@/lib/seo";

afterEach(cleanup);

const root = resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(join(root, file), "utf8");
const compose = read("docker-compose.yml");

function page() {
  render(
    <article>
      <DocBody mode="self-hosted" guide="operate" />
    </article>,
  );
  return screen.getByRole("article");
}
const text = () => page().textContent ?? "";
const hrefs = (el: HTMLElement) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"));

describe("the Operate guide is a self-hosted page", () => {
  it("is in the docs table, the sitemap, llms.txt and the Markdown twins for self-hosted only", () => {
    const path = "/docs/self-hosted/operate";
    expect(docPath("self-hosted", "operate")).toBe(path);
    expect(seoPage(path).title).toMatch(/back up/i);
    expect(seoPages.map((p) => p.path)).not.toContain("/docs/cloud/operate");
    expect(sitemapEntries().map((e) => e.url)).toContain(`https://socialreins.com${path}`);
    expect(sitemapEntries().map((e) => e.url)).not.toContain("https://socialreins.com/docs/cloud/operate");
    expect(llmsTxt()).toContain(`https://socialreins.com${path}.md`);
    expect(pageOfSegments(["self-hosted", "operate"])).toBe(path);
    expect(pageOfSegments(["cloud", "operate"])).toBeNull();
  });

  it("is in the self-hosted sidebar and docs index, and not in Cloud's", () => {
    expect(docGuides("self-hosted")).toContain("operate");
    expect(docGuides("cloud")).not.toContain("operate");
    expect(guides).toContain("operate");
  });

  it("has a descriptive title and no em dash anywhere in its table entries", () => {
    const p = seoPage("/docs/self-hosted/operate");
    expect(p.description.length).toBeLessThanOrEqual(200);
    expect(`${p.title}${p.description}`).not.toContain("\u2014");
  });
});

describe("which release the page describes", () => {
  it("is the compose default image tag", () => {
    expect(compose).toContain(`SOCIALREINS_VERSION:-${RELEASE}}`);
    expect(RELEASE).toMatch(/^v\d+\.\d+\.\d+$/);
  });

  it("says so at the top, and that these docs follow main", () => {
    const first = page().querySelector("[role='note']")?.textContent ?? "";
    expect(first).toContain(RELEASE);
    expect(first).toMatch(/follow\s+main/);
    expect(first).toMatch(/newer than the released images/);
  });
});

describe("backups", () => {
  it("names the three things to back up, with the key's reason", () => {
    const t = text();
    expect(t).toMatch(/Postgres database/);
    expect(t).toMatch(/media volume/);
    expect(t).toContain("ENCRYPTION_KEY");
    expect(t).toMatch(/cannot be read/);
  });

  it("tells the reader to keep a copy of the key somewhere other than the server", () => {
    const t = text().replace(/\s+/g, " ");
    expect(t).toContain("Keep a copy of it somewhere safe other than the server, in a password manager");
  });

  it("says the key must never change, what a lost one costs and the one-start way out, as brain does", () => {
    const el = page();
    const t = (el.textContent ?? "").replace(/\s+/g, " ");
    expect(screen.getByRole("heading", { level: 3, name: "ENCRYPTION_KEY must never change" })).toBeTruthy();
    // brain's own refusal, word for word (brain's README, `server.rs` and `key_check.rs`).
    expect(t).toContain("brain refuses to start and changes nothing");
    expect(t).toContain("ENCRYPTION_KEY does not match the key that sealed this database: nothing was changed. Use the original key.");
    expect(t).toContain("the saved social logins and the secrets saved in the Admin console cannot be read, and every account has to be connected again");
    expect(t).toContain("ACCEPT_NEW_ENCRYPTION_KEY=true");
    expect(t).toContain("brain records the new key and logs what it costs");
    expect(t).toMatch(/Remove ACCEPT_NEW_ENCRYPTION_KEY after that one start/);
    // The Update list points at it, and the heading is a real anchor.
    expect(el.querySelector("h3#encryption-key")).not.toBeNull();
    expect(hrefs(el)).toContain("#encryption-key");
  });

  it("uses the compose file's own service, user, database and volume names", () => {
    expect(compose).toMatch(/^ {2}postgres:\n/m);
    expect(compose).toContain("POSTGRES_USER: socialreins");
    expect(compose).toContain("POSTGRES_DB: socialreins");
    expect(compose).toContain("media:/var/lib/brain/media");
    const t = text();
    expect(t).toContain("docker compose exec -T postgres pg_dump -U socialreins -Fc socialreins");
    expect(t).toContain("pg_restore -U socialreins -d socialreins --clean --if-exists --no-owner");
    expect(t).toContain("/var/lib/brain/media");
    expect(t).toContain("docker run --rm -v");
    expect(t).toContain("docker compose stop brain web");
  });

  it("links the optional backup job in brain, a restore drill, and says a restore is the way back from an upgrade", () => {
    const el = page();
    const t = el.textContent ?? "";
    expect(t).toMatch(/restore drill/i);
    expect(t).toMatch(/only way back/);
    expect(hrefs(el)).toContain("https://github.com/socialreins/brain/tree/main/ops/backup");
  });
});

describe("upgrades", () => {
  it("is in the order: backup, changelog, pull and up, check versions", () => {
    const el = page();
    const t = el.textContent ?? "";
    const at = (s: string) => t.indexOf(s);
    const order = [at("Take a backup"), at("Read the changelog"), at("docker compose pull && docker compose up -d"), at("/version")];
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(hrefs(el)).toContain("/changelog");
  });

  it("explains pinning, forward-only migrations and Railway", () => {
    const t = text();
    expect(t).toContain("SOCIALREINS_VERSION");
    expect(t).toMatch(/newest release/);
    expect(t).toMatch(/Migrations only move forward/);
    expect(t).toContain("Railway");
    expect(t).toMatch(/Redeploy/);
  });
});

describe("an install made before the media volume existed", () => {
  it("tells v0.4.1 installs to copy their uploads out first, before anything is pulled, and to put them back after", () => {
    const T = text();
    expect(T).toContain("docker compose cp brain:/var/lib/brain/media ./media-backup");
    expect(T).toContain('-v "$PWD/media-backup":/b');
    expect(T).toContain("cp -a /b/. /m/");
    expect(T).toMatch(/chown -R 10001:999 \/m/);
    expect(T).toMatch(/replacing the container deletes them/);
    const at = (s: string) => T.indexOf(s);
    expect(at("docker compose cp brain")).toBeGreaterThan(-1);
    expect(at("docker compose cp brain")).toBeLessThan(at("Take a backup"));
    expect(at("cp -a /b/. /m/")).toBeGreaterThan(at("docker compose cp brain"));
  });

  it("asks for OWNER_EMAIL, which compose requires", () => {
    const T = text();
    expect(compose).toContain("OWNER_EMAIL: ${OWNER_EMAIL:?");
    expect(T).toMatch(/Set OWNER_EMAIL in \.env/);
  });

  it("makes the media backup command fail when the volume is missing, instead of creating an empty root-owned one", () => {
    const T = text();
    expect(T).toContain("docker volume inspect socialreins_media > /dev/null && docker run --rm -v socialreins_media:/media:ro");
    expect(T).toMatch(/empty volume owned by root/);
  });

  it("restores into brain's user and group", () => {
    expect(text()).toContain("chown -R 10001:999 /media");
  });
});

describe("logs, health, security, telemetry and sizing", () => {
  it("says where the logs, the health check and the no-mail sign-in link are", () => {
    const t = text();
    expect(t).toContain("docker compose logs");
    expect(t).toContain("/health");
    expect(t).toContain("MAIL_LOG");
    expect(t).toContain("auth/magic");
    expect(t).toMatch(/remove MAIL_LOG from \.env once it is saved/);
    expect(t).toMatch(/Since v0\.5\.0, brain starts with no mail/);
    expect(t).toMatch(/v0\.4\.1 and older releases refuse to start/);
    // The release number is interpolated into the page, so no sentence about what refuses to start may use it.
    expect(t).not.toContain(`${RELEASE} refuses to start`);
  });

  it("covers the security basics", () => {
    const t = text();
    expect(t).toMatch(/Do not publish Postgres/);
    expect(t).toMatch(/\.env/);
    expect(t).toMatch(/registrable domain/);
    expect(t).toMatch(/TLS/);
    expect(compose).not.toMatch(/postgres:[\s\S]*?ports:[\s\S]*?\n {2}brain:/);
  });

  it("states that nothing is sent to SocialReins, and what is off by default", () => {
    const t = text();
    expect(t).toMatch(/nothing is sent to SocialReins/i);
    expect(t).toContain("Sentry");
    expect(t).toContain("Google Analytics");
    expect(t).toContain("GA_MEASUREMENT_ID");
  });

  it("gives no resource numbers it has not measured", () => {
    const t = text();
    expect(t).toMatch(/measured numbers will be added/i);
    expect(t).not.toMatch(/\b\d+(\.\d+)?\s?(MB|MiB|GB|GiB)\b/);
  });

  it("has no em dash", () => {
    expect(text()).not.toContain("\u2014");
  });
});

describe("where the page is linked from", () => {
  const link = "/docs/self-hosted/operate";
  it("is linked from the install guide, the README and the self-hosting guide's backup paragraph", () => {
    expect(read("components/docs.tsx")).toContain(`href="${link}"`);
    expect(read("README.md")).toContain(`https://socialreins.com${link}`);
    const guide = read("components/guide-articles.tsx");
    expect(guide.slice(guide.indexOf("Backups, updates and the undo button"), guide.indexOf("What you are taking on"))).toContain(`href="${link}"`);
  });
});
