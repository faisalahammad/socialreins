import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { appDocsHref } from "@/lib/admin";
import { addressOf, networkApps, noAppNetworks } from "@/lib/network-apps";

const root = resolve(import.meta.dirname, "../..");
const brainFile = join(root, "brain/app/src/services/provider_apps.rs");
const envExample = readFileSync(join(root, ".env.example"), "utf8");

// brain's own list of the networks that need an app (NETWORKS in provider_apps.rs): the key, the redirect and webhook paths after
// BRAIN_URL, and the scopes each connector asks for. The admin console's cards are built from it, so the guide must say the same.
type BrainNetwork = { key: string; callbacks: string[]; webhooks: string[]; scopes: string[] };

function strings(block: string, field: string): string[] {
  const m = new RegExp(`${field}:\\s*&\\[([^\\]]*)\\]`).exec(block);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
}

function brainNetworks(): BrainNetwork[] {
  const source = readFileSync(brainFile, "utf8");
  const list = source.slice(source.indexOf("pub const NETWORKS"), source.indexOf("pub fn network("));
  return list
    .split(/\n    Network \{/)
    .slice(1)
    .map((block) => ({
      key: /key: "([^"]+)"/.exec(block)![1],
      callbacks: strings(block, "callbacks"),
      webhooks: strings(block, "webhooks"),
      scopes: strings(block, "scopes"),
    }));
}

const sorted = (xs: string[]) => [...xs].sort();

describe("the Network apps data", () => {
  it("gives every network a reader needs the pieces of a first-time setup", () => {
    for (const n of networkApps) {
      const at = n.name;
      expect(n.where, at).not.toBe("");
      expect(n.url, at).toMatch(/^https:\/\//);
      expect(n.intro, at).not.toBe("");
      expect(n.needs.length, `${at} needs`).toBeGreaterThanOrEqual(2);
      expect(n.steps.length, `${at} steps`).toBeGreaterThanOrEqual(5);
      expect(n.redirect.length, `${at} redirect`).toBeGreaterThanOrEqual(1);
      expect(n.scopes.length, `${at} scopes`).toBeGreaterThanOrEqual(3);
      expect(n.env.length, `${at} env`).toBeGreaterThanOrEqual(2);
      expect(n.time, `${at} time and cost`).not.toBe("");
      expect(n.glance.setup && n.glance.review && n.glance.cost, `${at} at a glance`).toBeTruthy();
      expect(n.modes.length, `${at} test mode and review`).toBeGreaterThanOrEqual(2);
      expect(n.mistakes.length, `${at} mistakes`).toBeGreaterThanOrEqual(3);
      expect(n.official.length, `${at} official pages`).toBeGreaterThanOrEqual(2);
      for (const o of n.official) expect(o.url, `${at} ${o.label}`).toMatch(/^https:\/\//);
    }
  });

  it("names a network once, with an anchor of its own", () => {
    const ids = networkApps.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(networkApps.map((n) => n.name)).size).toBe(networkApps.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it("is linked from the admin console's cards by the same anchors", () => {
    for (const n of networkApps) expect(appDocsHref(n.key), n.key).toBe(`/docs/self-hosted/apps#${n.id}`);
  });

  it("names the three networks that need no app, and no one else", () => {
    expect(noAppNetworks.map((n) => n.name)).toEqual(["Bluesky", "Mastodon", "Telegram"]);
    for (const n of noAppNetworks) expect(networkApps.map((a) => a.name)).not.toContain(n.name);
  });

  it("has every variable in .env.example", () => {
    for (const n of networkApps) for (const e of n.env) expect(envExample, e).toMatch(new RegExp(`^# ${e}=`, "m"));
  });

  it("builds an address from a BRAIN_URL the way brain does", () => {
    expect(addressOf("https://api.example.com", "/connect/x/callback")).toBe("https://api.example.com/connect/x/callback");
    expect(addressOf("https://api.example.com/", "/connect/x/callback")).toBe("https://api.example.com/connect/x/callback");
  });

  it("has no em dash", () => {
    expect(JSON.stringify(networkApps)).not.toContain("\u2014");
    expect(JSON.stringify(noAppNetworks)).not.toContain("\u2014");
  });
});

// The brain submodule is checked out in CI and in a clone made with --recurse-submodules; without it these have nothing to read.
describe.skipIf(!existsSync(brainFile))("the Network apps data against brain", () => {
  it("covers exactly the networks brain lists", () => {
    expect(sorted(networkApps.map((n) => n.key))).toEqual(sorted(brainNetworks().map((n) => n.key)));
  });

  it("registers the redirect and webhook paths brain serves", () => {
    for (const b of brainNetworks()) {
      const n = networkApps.find((a) => a.key === b.key)!;
      expect(sorted(n.redirect.map((r) => r.path)), `${b.key} redirect`).toEqual(sorted(b.callbacks));
      expect(sorted(n.webhooks.map((w) => w.path)), `${b.key} webhook`).toEqual(sorted(b.webhooks));
    }
  });

  it("asks for the permissions brain asks for", () => {
    for (const b of brainNetworks()) {
      const n = networkApps.find((a) => a.key === b.key)!;
      expect(sorted(n.scopes), `${b.key} scopes`).toEqual(sorted(b.scopes));
    }
  });
});
