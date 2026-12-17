// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/docs/self-hosted/apps", useSearchParams: () => new URLSearchParams() }));

import { DocBody } from "@/components/docs";
import { appStatus, stateCounts, stateLabels, summaryLine } from "@/lib/app-status";
import { addressOf, networkApps } from "@/lib/network-apps";
import { setupSteps } from "@/lib/setup";
import type { AdminList, ServerSettings, SocialApp } from "@/lib/admin";

afterEach(cleanup);

const root = resolve(import.meta.dirname, "../..");
const readme = readFileSync(join(root, "README.md"), "utf8");

function guide(mode: "self-hosted" | "cloud", name: "start" | "apps" | "use" | "networks") {
  render(
    <article>
      <DocBody mode={mode} guide={name} />
    </article>,
  );
  return screen.getByRole("article");
}
const hrefs = (el: HTMLElement) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"));
const headings = (el: HTMLElement) => [...el.querySelectorAll("h2")].map((h) => h.textContent ?? "");
const APPS = "/docs/self-hosted/apps";

describe("the self-hosted install guide puts the network apps on the path", () => {
  it("says in order: install, sign in, put it on a domain, create the apps, connect an account", () => {
    const el = guide("self-hosted", "start");
    const h = headings(el);
    const at = (re: RegExp) => h.findIndex((x) => re.test(x));
    expect([at(/Get the files/), at(/Write \.env/), at(/Start it/), at(/Sign up/), at(/domain/i), at(/Create the network apps/), at(/Connect an account/)].every((i) => i >= 0)).toBe(true);
    const order = [at(/Get the files/), at(/Write \.env/), at(/Start it/), at(/Sign up/), at(/domain/i), at(/Create the network apps/), at(/Connect an account/)];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // The steps are numbered, so a reader can say which one they are on.
    expect(h.find((x) => /Create the network apps/.test(x))).toMatch(/^\d+\. /);
    expect(h.find((x) => /Connect an account/.test(x))).toMatch(/^\d+\. /);
  });

  it("says plainly that nobody can connect an account without an app, and which networks need none", () => {
    const el = guide("self-hosted", "start");
    const section = el.querySelector("#network-apps")!.closest("section")!;
    const text = section.textContent ?? "";
    expect(text).toContain("Without an app for a network, nobody can connect an account on it");
    expect(text).toContain("Bluesky, Mastodon and Telegram need no app");
    expect(hrefs(section as HTMLElement)).toContain(APPS);
    for (const n of networkApps) expect(hrefs(section as HTMLElement), n.name).toContain(`${APPS}#${n.id}`);
  });

  it("opens with the whole path in a list that links to the apps step", () => {
    const el = guide("self-hosted", "start");
    const list = el.querySelector("nav[aria-label='The steps']")!;
    expect(within(list as HTMLElement).getAllByRole("listitem").length).toBe(4);
    expect(hrefs(list as HTMLElement)).toContain("#network-apps");
    expect(list.textContent).toMatch(/required/i);
  });

  it("is linked from the Connect guide, which sends a greyed out network to the apps step", () => {
    const el = guide("self-hosted", "use");
    expect(hrefs(el)).toContain("/docs/self-hosted#network-apps");
  });
});

describe("the self-hosted Network apps guide", () => {
  it("starts with who needs an app, a Before you start list and a table of every network", () => {
    const el = guide("self-hosted", "apps");
    expect(el.textContent).toContain("Without an app for a network, nobody can connect an account on it");
    for (const name of ["Bluesky", "Mastodon", "Telegram"]) expect(el.textContent).toContain(name);
    expect(headings(el)).toEqual(expect.arrayContaining(["Before you start", "At a glance"]));
    const table = within(el).getByRole("table", { name: /at a glance/i });
    for (const n of networkApps) expect(within(table).getByRole("rowheader", { name: n.name }), n.name).toBeTruthy();
  });

  it("gives each network the same parts, with full addresses built from the BRAIN_URL example", () => {
    const el = guide("self-hosted", "apps");
    for (const n of networkApps) {
      const section = el.querySelector(`#${n.id}`)!.closest("section") as HTMLElement;
      expect(section, n.name).not.toBeNull();
      const parts = [...section.querySelectorAll("h3")].map((h) => h.textContent);
      expect(parts, n.name).toEqual(expect.arrayContaining(["Before you start", "Steps", "Addresses to register", "Permissions SocialReins asks for", "Time and cost", "Test mode and review", "Common mistakes"]));
      if (n.prepare.length) expect(parts, n.name).toContain("What to prepare for review");
      for (const r of n.redirect) expect(section.textContent, n.name).toContain(addressOf("https://api.example.com", r.path));
      for (const w of n.webhooks) expect(section.textContent, n.name).toContain(addressOf("https://api.example.com", w.path));
      for (const s of n.scopes) expect(section.textContent, `${n.name} ${s}`).toContain(s);
      for (const e of n.env) expect(section.textContent, `${n.name} ${e}`).toContain(e);
      expect(section.querySelectorAll("ol li").length, n.name).toBeGreaterThanOrEqual(n.steps.length);
    }
  });

  it("keeps every official page it rests on as a link that opens safely", () => {
    const el = guide("self-hosted", "apps");
    for (const n of networkApps)
      for (const o of n.official) {
        const a = [...el.querySelectorAll("a")].find((x) => x.getAttribute("href") === o.url);
        expect(a, `${n.name} ${o.label}`).toBeTruthy();
        expect(a!.getAttribute("rel")).toContain("noopener");
      }
  });

  it("tells the reader what it could not confirm in plain words", () => {
    const el = guide("self-hosted", "apps");
    expect(el.textContent).toMatch(/could not confirm|we have not tried/i);
  });

  it("puts the Google Drive part after the YouTube section, which it depends on", () => {
    const el = guide("self-hosted", "apps");
    const ids = [...el.querySelectorAll("h2")].map((h) => h.id);
    expect(ids.indexOf("google-drive")).toBeGreaterThan(ids.indexOf("youtube"));
  });
});

describe("the Cloud Network apps guide", () => {
  it("says we register the apps and handle the reviews, so nobody creates an app or a key", () => {
    const el = guide("cloud", "apps");
    expect(el.textContent).toContain("we register and maintain the developer apps with each network, and we handle their reviews");
    expect(el.textContent).toContain("You do not create any app or key");
    expect(hrefs(el)).toContain("/app-status");
    expect(hrefs(el)).toContain(APPS);
  });

  it("lists every network of the app status data with the label that page uses, and its summary line", () => {
    const el = guide("cloud", "apps");
    const table = within(el).getByRole("table", { name: /approval status/i });
    for (const e of appStatus) {
      const row = within(table).getByRole("rowheader", { name: e.name }).closest("tr") as HTMLElement;
      expect(row.textContent, e.name).toContain(stateLabels[e.state]);
      expect(row.querySelector("a")?.getAttribute("href"), e.name).toBe(`/app-status#${e.slug}`);
    }
    expect(el.textContent).toContain(summaryLine(stateCounts()));
  });

  it("has no em dash", () => {
    expect(guide("cloud", "apps").textContent).not.toContain("\u2014");
    cleanup();
    expect(guide("self-hosted", "apps").textContent).not.toContain("\u2014");
  });
});

describe("the other Cloud pages that talk about networks", () => {
  it("say Cloud registers the apps, and point to the status page", () => {
    const start = guide("cloud", "start");
    expect(start.textContent).toContain("nobody needs to create an app or a key");
    expect(hrefs(start)).toContain("/app-status");
    cleanup();
    const networks = guide("cloud", "networks");
    expect(networks.textContent).toContain("nobody needs to create an app or a key");
    expect(hrefs(networks)).toContain("/app-status");
  });
});

describe("the README and the first-run checklist send a new install to the guide", () => {
  it("has the apps in the quick start, before the platform table, as a step that is required", () => {
    const quick = readme.slice(readme.indexOf("## Run it in 5 minutes"), readme.indexOf("## Self-host"));
    expect(quick).toContain("https://socialreins.com/docs/self-hosted/apps");
    expect(quick).toMatch(/Without an app for a network, nobody can connect an account on it/);
    expect(quick).toMatch(/Bluesky, Mastodon and Telegram need none/);
    const steps = readme.slice(readme.indexOf("### Quick start"), readme.indexOf("### Domains and the reverse proxy"));
    expect(steps).toMatch(/\n5\. Create the network apps/);
    expect(steps).toMatch(/\n6\. Connect an account/);
    expect(steps).toContain("https://socialreins.com/docs/self-hosted/apps");
    const platform = readme.slice(readme.indexOf("### Platform apps"), readme.indexOf("## Contributing"));
    expect(platform).toMatch(/nobody can connect an account on it/);
    expect(platform).toContain("Bluesky, Mastodon and Telegram need no app");
    expect(readme).not.toContain("\u2014");
  });

  it("makes the Set up your server step say it is required, and links the guide", () => {
    const admins: AdminList = { admins: [{ email: "a@example.com", source: "saved", removable: true }], notice: null };
    const none: SocialApp[] = [];
    const settings = { groups: [] } as unknown as ServerSettings;
    const step = setupSteps(admins, none, settings).find((s) => s.id === "apps")!;
    expect(step.required).toBe(true);
    expect(step.text).toMatch(/nobody can connect an account on it/);
    expect(step.text).toMatch(/Bluesky, Mastodon and Telegram need no app/);
    expect(step.guide).toBe(APPS);
  });
});
