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
    expect(t).toContain("docker compose exec -T postgres pg_dump -U socialreins -Fc --exclude-table-data=public.inbox_texts socialreins");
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

  it("says where to read the version of web and of brain", () => {
    const t = text();
    expect(t).toContain("curl http://127.0.0.1:8080/version");
    expect(t).toContain("curl http://127.0.0.1:3000/version");
    expect(t).toMatch(/commit field is the commit the image was built from/);
    expect(t).toMatch(/release field names the release/);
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

  it("gives measured sizing numbers with how, on which release, and says they are idle and light-load figures", () => {
    const el = page();
    const t = (el.textContent ?? "").replace(/\s+/g, " ");
    expect(t).not.toMatch(/measured numbers will be added/i);
    // Where the numbers come from: the release, the way they were read, the machine.
    expect(t).toContain("The numbers are from release v0.5.0");
    expect(t).toContain("docker stats --no-stream");
    expect(t).toContain("docker compose ps");
    expect(t).toMatch(/5 GB/);
    expect(t).toMatch(/arm64/);
    // The figures: one row per container, and the totals the recommendation rests on.
    const rows = [...el.querySelectorAll("#sizing ~ div table tbody tr")];
    expect(rows.map((tr) => tr.querySelector("th")?.textContent)).toEqual(["postgres", "brain", "web", "All three"]);
    expect(t).toMatch(/about 195/);
    expect(t).toMatch(/2,000 requests, ten at a time/);
    expect(t).toMatch(/1\.3 GB together/);
    // Honest limits and a recommendation that stays inside them.
    expect(t).toMatch(/idle and light-load numbers/);
    expect(t).toMatch(/do not cover connected accounts and real publishing/);
    expect(t).toMatch(/1 vCPU and 1 GB of memory is a reasonable first size/);
    expect(t).toMatch(/did not run on a machine that small/);
    expect(t).toMatch(/watch docker stats for a week/);
  });

  it("has no em dash", () => {
    expect(text()).not.toContain("\u2014");
  });
});

describe("Postgres versions and major upgrades", () => {
  it("says which major each hosting path runs, and that the compose pin is what the page describes", () => {
    // If Dependabot or a release moves the pinned major, this fails: update the page (and re-run the steps) with it.
    expect(compose).toMatch(/image: postgres:17@sha256:[0-9a-f]{64}/);
    const el = page();
    const t = (el.textContent ?? "").replace(/\s+/g, " ");
    expect(t).toContain("Docker Compose runs PostgreSQL 17.");
    expect(t).toContain("The Railway template runs 18");
    expect(t).toContain("postgres-ssl:18");
    expect(el.querySelector("h3#postgres-major")).not.toBeNull();
  });

  it("is linked from the Restore section", () => {
    expect(hrefs(page())).toContain("#postgres-major");
  });

  it("says a major bump is a dump and a restore, and never to point a newer Postgres at an old data directory", () => {
    const t = text().replace(/\s+/g, " ");
    expect(t).toMatch(/A major one \(17 to 18\) is not/);
    expect(t).toMatch(/Never point a newer Postgres at an old data directory/);
    expect(t).toMatch(/never change postgres:17 to postgres:18 in place/);
    expect(t).toContain("database files are incompatible with server");
    expect(t).toMatch(/dump and a restore into a new, empty volume/);
  });

  it("gives the tested commands in order: stop, dump from the old one, new volume, restore, check, keep the old volume", () => {
    const T = text();
    const at = (x: string) => T.indexOf(x);
    const steps = [
      "docker compose stop brain web",
      "pg_dump -U socialreins -Fc socialreins > socialreins-before-18.dump",
      "docker-compose.override.yml",
      "image: postgres:18",
      "postgres18:/var/lib/postgresql",
      "docker compose up -d --wait postgres",
      "pg_restore -U socialreins -d socialreins --no-owner < socialreins-before-18.dump",
      "docker volume rm socialreins_postgres",
    ];
    expect(steps.every((x) => at(x) >= 0)).toBe(true);
    const idx = steps.map(at);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    // The new volume sits at the 18 image's mount point, not the old data path, and replaces the list (!override), not adds to it.
    expect(T).toContain("volumes: !override");
    expect(T).not.toMatch(/postgres18:\/var\/lib\/postgresql\/data/);
    // The commands use the compose file's own service, user and database.
    expect(compose).toContain("POSTGRES_USER: socialreins");
    expect(compose).toContain("POSTGRES_DB: socialreins");
    expect(compose).toMatch(/volumes: \[postgres:\/var\/lib\/postgresql\/data\]/);
    // The restore needs no --clean: the new database is empty.
    expect(T).toMatch(/needs no --clean/);
  });

  it("warns that -f replaces the automatic override file, and says the Railway steps were not run", () => {
    const t = text().replace(/\s+/g, " ");
    expect(t).toMatch(/add -f docker-compose\.override\.yml last/);
    expect(t).toMatch(/Railway steps were not run/);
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
