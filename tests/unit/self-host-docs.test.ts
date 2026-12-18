// @vitest-environment node
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { appStatus } from "@/lib/app-status";
import { networkApps } from "@/lib/network-apps";

const root = resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(join(root, file), "utf8");
const docs = read("components/docs.tsx");
// The Network apps guide is written in lib/network-apps.ts and drawn by components/docs.tsx.
const app = (key: string) => JSON.stringify(networkApps.find((n) => n.key === key));
const guide = read("components/guide-articles.tsx");
const readme = read("README.md");
const example = read(".env.example");
const guides = read("lib/guides.ts");

describe("where a network's keys go", () => {
  it("says the admin console first and the file second, everywhere it used to say only .env", () => {
    expect(readme).toMatch(/app credentials are set in the Admin console \(Settings, Social apps\)/);
    expect(readme).toContain("or in `.env`");
    expect(guide).toMatch(/paste its keys in the admin console, under Settings and Social apps, or set them in <C>\.env<\/C>/);
    expect(guides).toContain("its keys pasted in the admin console (Settings, Social apps) or set in .env");
    expect(guides).not.toContain("its keys in .env and");
    expect(example).toMatch(/Set them in the Admin console \(Settings, Social apps\)/);
  });

  it("drops the line that says the connectors are still being built", () => {
    expect(example).not.toContain("Connectors are being built");
    expect(example).not.toMatch(/brain reads these once each one ships/);
  });

  it("lists every variable of every network in .env.example, Pinterest included", () => {
    for (const name of ["META_APP_ID", "META_APP_SECRET", "THREADS_APP_ID", "THREADS_APP_SECRET", "LINKEDIN_CLIENT_ID", "X_CLIENT_ID", "TIKTOK_CLIENT_KEY", "GOOGLE_CLIENT_ID", "PINTEREST_APP_ID", "PINTEREST_APP_SECRET"])
      expect(example, name).toMatch(new RegExp(`^# ${name}=$`, "m"));
  });

  it("lists everything web reads in its header line", () => {
    const header = example.split("\n").slice(0, 6).join("\n");
    for (const name of ["BRAIN_URL", "BRAIN_PROXY_URL", "WEB_SERVER_KEY", "INDEXNOW_KEY", "GA_MEASUREMENT_ID", "STATUS_URL"]) expect(header, name).toContain(name);
    expect(example).not.toMatch(/web itself reads only BRAIN_URL, INDEXNOW_KEY and GA_MEASUREMENT_ID/);
  });

  it("does not tell a self-hoster to set a Sentry variable: the DSN is saved in the admin panel", () => {
    expect(example).toMatch(/Error tracking \(Sentry\) is set in Admin > Settings > Error tracking; nothing is sent until you do/);
    expect(example.split("\n").slice(0, 6).join("\n")).not.toContain("SENTRY");
  });

  it("has a Pinterest row in every table of variables", () => {
    expect(readme).toContain("`PINTEREST_APP_ID`, `PINTEREST_APP_SECRET`");
    expect(networkApps.find((n) => n.key === "pinterest")!.env).toEqual(["PINTEREST_APP_ID", "PINTEREST_APP_SECRET"]);
  });
});

describe("the Network apps guide", () => {
  it("asks for X's OAuth 2.0 scopes, including media, and does not send a new app to an OAuth 1.0a permission menu", () => {
    const x = app("x");
    expect(x).toContain("Choose OAuth 2.0");
    expect(x).toContain('"media"');
    expect(x).not.toContain('"media.write"');
    expect(x).not.toContain("permissions choose Read, write and Direct message");
    const status = appStatus.find((n) => n.name === "X");
    expect(JSON.stringify(status)).toContain("inbox scopes");
    expect(JSON.stringify(status)).not.toContain("Read, write and Direct message");
  });

  it("does not call the Meta verify token optional, and says where it goes", () => {
    const meta = app("meta");
    expect(meta).toContain("Webhook verify token");
    expect(meta).toMatch(/comments and messages never reach the Inbox/);
    expect(meta).not.toMatch(/optional/i);
    // The Threads webhook still is optional: Threads is read by polling without it.
    expect(app("threads")).toMatch(/Optional, for replies and mentions/);
  });

  it("tells an agency that a client's Page owner has no role on its Meta app", () => {
    const meta = app("meta");
    expect(meta).toMatch(/agenc/i);
    expect(meta).toContain("client");
    expect(meta).toContain("no role");
    expect(meta).toContain("App Review");
  });

  it("offers the file as the fallback and the panel as the way", () => {
    expect(docs).toContain("The keys, as a fallback in .env");
    expect(docs).toContain("The admin console takes the place of these when both are set.");
  });
});

// SENTRY_DSN (brain, web server) and NEXT_PUBLIC_SENTRY_DSN (web build) still work for SocialReins Cloud's existing deployment, but only as an
// undocumented fallback: nothing a self-hoster reads may name them.
describe("the Sentry variables are not in the normal env", () => {
  const names = ["SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN"];
  const files = [".env.example", "README.md", "Dockerfile", "docker-compose.yml", "docker-compose.build.yml", "components/docs.tsx", "components/guide-articles.tsx", "lib/guides.ts", "app/privacy/page.tsx", "railway.json"];

  it.each(files)("%s names neither", (file) => {
    const text = read(file);
    for (const name of names) expect(text, `${file} mentions ${name}`).not.toContain(name);
  });

  it("says where to set it instead, in the docs and the README", () => {
    expect(docs).toMatch(/Error tracking<\/strong>/);
    expect(readme).toContain("Admin console (Settings, Error tracking");
  });
});
