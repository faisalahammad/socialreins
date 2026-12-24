import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

type Role = "owner" | "admin" | "member";
const me = (role: Role, siteAdmin = false) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  is_admin: siteAdmin,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
});
const alice = {
  id: "c1",
  provider: "bluesky",
  external_id: "did:plc:alice",
  handle: "alice.bsky.social",
  display_name: "Alice",
  avatar_url: "https://cdn.bsky.app/img/avatar/plain/did:plc:alice/a@jpeg",
  token_expires_at: null,
  set_ids: ["s1"],
  created_at: "2026-10-20T10:00:00Z",
};
const providers = [
  { provider: "bluesky", configured: true },
  { provider: "meta", configured: true },
  { provider: "threads", configured: false },
  { provider: "linkedin", configured: false },
  { provider: "x", configured: false },
  { provider: "tiktok", configured: false },
  { provider: "youtube", configured: false },
  { provider: "pinterest", configured: true },
];

async function signedIn(page: Page, role: Role, accounts: unknown[] = [alice], siteAdmin = false) {
  const loads = { list: 0 };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role, siteAdmin) }));
  await page.route("**/v1/connections", (route) => {
    loads.list++;
    return route.fulfill({ json: loads.list === 1 ? accounts : [...accounts, { ...alice, id: "c2", handle: "bob.bsky.social", display_name: null, avatar_url: null }] });
  });
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: providers }));
  // Avatars come from Bluesky's CDN; keep tests offline.
  await page.route("https://cdn.bsky.app/**", (route) => route.fulfill({ status: 404 }));
  return loads;
}

const openAdd = (page: Page) => page.getByRole("button", { name: "Add account" }).click();
const openBluesky = async (page: Page) => {
  await openAdd(page);
  await page.getByRole("dialog").getByRole("button", { name: "Bluesky" }).click();
};
const openSettings = (page: Page, name: string) => page.getByRole("button", { name: `Settings for ${name}` }).click();

test("accounts show one network at a time, as tabs", async ({ page }) => {
  const fb = { ...alice, id: "f1", provider: "facebook", handle: null, display_name: "Page One", avatar_url: null };
  await signedIn(page, "owner", [alice, fb]);
  await page.goto("/connections");
  const tabs = page.getByRole("tablist", { name: "Networks" }).getByRole("tab");
  await expect(tabs).toHaveText([/^Facebook\s*1$/, /^Bluesky\s*1$/]);
  // The first network shows; the others wait behind their tabs.
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Page One");
  await expect(page.getByRole("tabpanel")).not.toContainText("Alice");
  await tabs.nth(1).click();
  await expect(page.getByRole("tabpanel")).toContainText("Alice");
  await expect(page.getByRole("tabpanel")).not.toContainText("Page One");
  // Arrow keys move between tabs and wrap around.
  await page.keyboard.press("ArrowRight");
  await expect(tabs.first()).toBeFocused();
  await expect(page.getByRole("tabpanel")).toContainText("Page One");
});

test("coming back from a connect opens that network's tab", async ({ page }) => {
  const x = { ...alice, id: "x1", provider: "x", handle: "alice_x", display_name: "Alice X", avatar_url: null };
  await signedIn(page, "owner", [alice, x]);
  await page.goto("/connections");
  await expect(page.getByRole("tab", { name: /Bluesky/ })).toHaveAttribute("aria-selected", "true");
  await page.goto("/connections?connected=x");
  await expect(page.getByRole("tab", { name: /^X/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Alice X");
});

test("app links to connected accounts", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/home");
  await openGroup(page, "Publish");
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/connections");
});

test("connections sends a signed-out visitor to login", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/connections");
  await expect(page).toHaveURL("/login");
});

test("lists accounts and the provider grid", { tag: "@cross-browser" }, async ({ page }) => {
  await signedIn(page, "admin");
  await page.goto("/connections");
  await expect(page.getByText("Alice", { exact: true })).toBeVisible();
  await expect(page.getByText(/Bluesky, @alice\.bsky\.social\. Connected .*\./)).toBeVisible();
  await openAdd(page);
  const dialog = page.getByRole("dialog");
  // Facebook and Instagram connect together through Meta.
  for (const name of ["Facebook", "Instagram"]) {
    await expect(dialog.getByRole("link", { name })).toHaveAttribute("href", "http://localhost:8080/connections/meta/redirect?team=acme22");
  }
  await expect(dialog.getByRole("listitem").filter({ hasText: "YouTube" })).toContainText("Coming soon");
  await expect(dialog.getByRole("link", { name: "YouTube" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Bluesky" }).click();
  const link = page.getByRole("link", { name: "make one in Bluesky" });
  await expect(link).toHaveAttribute("href", "https://bsky.app/settings/app-passwords");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("a site admin of a server that is not set up sees the setup banner on the app's pages, and no one else does", async ({ page }) => {
  await signedIn(page, "owner", [alice], true);
  let named = false;
  await page.route("**/v1/admin/admins", (route) =>
    route.fulfill({
      json: named
        ? { admins: [{ email: "me@example.com", source: "saved", removable: true }], notice: null }
        : { admins: [{ email: "me@example.com", source: "first_user", removable: false }], notice: "first_user" },
    }),
  );
  await page.route("**/v1/admin/server-settings", (route) =>
    route.fulfill({ json: { groups: [{ group: "email", label: "Email", help: "", configured: false, provider: "log", settings: [] }] } }),
  );
  await page.route("**/v1/admin/settings/apps", (route) =>
    route.fulfill({ json: [{ provider: "x", name: "X", configured: false, source: "none", client_id: null, has_secret: false, id_label: "Client ID", secret_label: "Client secret", redirect_uri: "https://api.example.com/connect/x/callback", redirect_uris: ["https://api.example.com/connect/x/callback"], docs_url: "https://developer.x.com", extra: [] }] }),
  );
  await page.goto("/connections");
  const banner = page.getByTestId("setup-banner");
  await expect(banner).toContainText("Your server is not fully set up yet: 3 steps left.");
  await expect(banner.getByRole("link", { name: "Set up your server" })).toHaveAttribute("href", "/admin");
  named = true;
  await page.reload();
  await expect(page.getByTestId("setup-banner")).toContainText("2 steps left.");
});

test("a member who is not a site admin never sees the setup banner", async ({ page }) => {
  await signedIn(page, "owner");
  let asked = 0;
  await page.route("**/v1/admin/**", (route) => {
    asked++;
    return route.fulfill({ status: 403, json: { error: "forbidden" } });
  });
  await page.goto("/connections");
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();
  await expect(page.getByTestId("setup-banner")).toHaveCount(0);
  expect(asked).toBe(0);
});

test("a network Cloud has no app for is shown as coming soon, with nobody to ask", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/connections");
  await openAdd(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem").filter({ hasText: "LinkedIn" })).toContainText("Coming soon");
  await expect(dialog.getByRole("link", { name: /LinkedIn/ })).toHaveCount(0);
  await expect(dialog.getByTestId("not-set-up")).toHaveCount(0);
  await expect(dialog.getByRole("link", { name: "Social apps" })).toHaveCount(0);
  await page.goto("/connections?connect_error=not_configured&provider=x");
  await expect(page.getByRole("alert").filter({ hasText: "isn't available" })).toHaveText("X isn't available on SocialReins Cloud yet.");
  await expect(page.getByRole("link", { name: "Open Social apps" })).toHaveCount(0);
});

test("a site admin is sent to Social apps for a network this server has no app for", async ({ page }) => {
  await signedIn(page, "owner", [alice], true);
  await page.goto("/connections");
  await openAdd(page);
  const dialog = page.getByRole("dialog");
  const tile = dialog.getByRole("link", { name: /LinkedIn/ });
  await expect(tile).toContainText("Set up");
  await expect(tile).toHaveAttribute("href", "/admin/settings/apps");
  // A network that is set up still connects through brain.
  await expect(dialog.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "http://localhost:8080/connections/meta/redirect?team=acme22");
  await expect(dialog.getByTestId("not-set-up")).toContainText("needs an app of your own first");
  await expect(dialog.getByTestId("not-set-up").getByRole("link", { name: "Social apps" })).toHaveAttribute("href", "/admin/settings/apps");
  await page.keyboard.press("Escape");
  await page.goto("/connections?connect_error=not_configured&provider=x");
  await expect(page.getByRole("alert").filter({ hasText: "isn't set up" })).toContainText(
    "X isn't set up on this server yet. Create an app on X and paste its credentials under Social apps.",
  );
  await expect(page.getByRole("link", { name: "Open Social apps" })).toHaveAttribute("href", "/admin/settings/apps");
});

test("connect Bluesky explains a refused password, clears it, then connects", async ({ page }) => {
  const loads = await signedIn(page, "owner");
  const bodies: unknown[] = [];
  await page.route("**/v1/connections/bluesky", (route) => {
    bodies.push(route.request().postDataJSON());
    return bodies.length === 1
      ? route.fulfill({ status: 422, json: { error: "invalid_credentials" } })
      : route.fulfill({ status: 201, json: { ...alice, id: "c2", handle: "bob.bsky.social" } });
  });
  await page.goto("/connections");
  await openBluesky(page);
  await page.getByLabel("Bluesky handle").fill("@bob.bsky.social");
  await page.getByLabel("App password").fill("my-main-password");
  await page.getByRole("button", { name: "Connect Bluesky" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not your main Bluesky password" })).toBeVisible();
  await expect(page.getByLabel("App password")).toHaveValue("");
  await expect(page.getByLabel("App password")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("App password").fill("abcd-efgh-ijkl-mnop");
  await page.getByRole("button", { name: "Connect Bluesky" }).click();
  await expect(page.getByText("Connected @bob.bsky.social.")).toBeFocused();
  await expect(page.getByText("@bob.bsky.social", { exact: true })).toBeVisible();
  expect(loads.list).toBe(2);
  expect(bodies).toEqual([
    { handle: "@bob.bsky.social", app_password: "my-main-password" },
    { handle: "@bob.bsky.social", app_password: "abcd-efgh-ijkl-mnop" },
  ]);
});

for (const [code, status, text] of [
  ["invalid_handle", 422, "wasn't found on Bluesky"],
  ["unsupported_pds", 422, "can't connect to"],
  ["bluesky_unreachable", 502, "Bluesky couldn't be reached"],
  ["rate_limited", 429, "Too many connection attempts"],
  ["forbidden", 403, "Only team owners and admins"],
] as const) {
  test(`connect Bluesky explains ${code}`, async ({ page }) => {
    await signedIn(page, "owner");
    await page.route("**/v1/connections/bluesky", (route) => route.fulfill({ status, json: { error: code } }));
    await page.goto("/connections");
    await openBluesky(page);
    await page.getByLabel("Bluesky handle").fill("alice.bsky.social");
    await page.getByLabel("App password").fill("abcd-efgh-ijkl-mnop");
    await page.getByRole("button", { name: "Connect Bluesky" }).click();
    await expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();
    await expect(page.getByLabel("App password")).toHaveValue("");
  });
}

test("Connect Threads goes through brain and says how it went", async ({ page }) => {
  await signedIn(page, "owner");
  const threadsOn = providers.map((p) => (p.provider === "threads" ? { ...p, configured: true } : p));
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: threadsOn }));
  await page.goto("/connections");
  // brain sends the browser to Threads and back; here it comes straight back connected.
  const back = new URL("/connections?connected=threads", page.url()).href;
  await page.route("http://localhost:8080/connections/threads/redirect?team=acme22", (route) =>
    route.fulfill({ status: 303, headers: { location: back } }),
  );
  await openAdd(page);
  const link = page.getByRole("dialog").getByRole("link", { name: "Threads", exact: true });
  await expect(link).toHaveAttribute("href", "http://localhost:8080/connections/threads/redirect?team=acme22");
  await link.click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your Threads account." })).toBeVisible();
  // The flags are dropped, so a reload doesn't repeat the message.
  await expect(page).toHaveURL("/t/acme22/connections");
});

test("an account connected while a set is picked joins that set too", async ({ page }) => {
  await signedIn(page, "owner");
  const threadsOn = providers.map((p) => (p.provider === "threads" ? { ...p, configured: true } : p));
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: threadsOn }));
  const set = (id: string, name: string) => ({ id, name, is_default: id === "s1", account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null });
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [set("s1", "All sets"), set("s2", "English")] }));
  const puts: unknown[] = [];
  await page.route(/\/v1\/connections\/[^/]+\/sets$/, (route) => {
    puts.push([route.request().url().split("/").at(-2), route.request().postDataJSON()]);
    return route.fulfill({ json: { ...alice, id: "c2", set_ids: ["s1", "s2"] } });
  });
  // brain lists the new account (c2) from the second load on, in English once the page has put it there.
  let loads = 0;
  await page.route("**/v1/connections", (route) =>
    route.fulfill({ json: loads++ === 0 ? [alice] : [alice, { ...alice, id: "c2", handle: "bob.bsky.social", display_name: null, avatar_url: null, set_ids: puts.length ? ["s1", "s2"] : ["s1"] }] }),
  );
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s2"));
  await page.goto("/connections");
  const back = new URL("/connections?connected=threads", page.url()).href;
  await page.route("http://localhost:8080/connections/threads/redirect?team=acme22", (route) =>
    route.fulfill({ status: 303, headers: { location: back } }),
  );
  await openAdd(page);
  await page.getByRole("dialog").getByRole("link", { name: "Threads", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your Threads account." })).toBeVisible();
  // Only the account that wasn't there before the connect (c2), not the old one (c1).
  await expect.poll(() => puts).toEqual([["c2", { set_ids: ["s1", "s2"] }]]);
  // English is picked, so only the account that joined it shows.
  await expect(page.getByRole("button", { name: "Settings for @bob.bsky.social" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Settings for Alice" })).toHaveCount(0);
  // A plain reload is not a connect, so nothing more is added.
  await page.reload();
  await expect(page.getByRole("button", { name: "Settings for @bob.bsky.social" })).toBeVisible();
  expect(puts).toHaveLength(1);
});

test("an account that could not join the picked set still shows after it connects", async ({ page }) => {
  await signedIn(page, "owner");
  const set = (id: string, name: string) => ({ id, name, is_default: id === "s1", account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null });
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [set("s1", "All sets"), set("s2", "English")] }));
  await page.route("**/v1/connections/bluesky", (route) => route.fulfill({ status: 201, json: { ...alice, id: "c2", handle: "bob.bsky.social" } }));
  // brain refuses to add the new account to English, so it stays in the default set only.
  await page.route("**/v1/connections/c2/sets", (route) => route.fulfill({ status: 500, json: { error: "internal" } }));
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s2"));
  await page.goto("/connections");
  await expect(page.getByText("No accounts in the English set yet.")).toBeVisible();
  await openBluesky(page);
  await page.getByLabel("Bluesky handle").fill("@bob.bsky.social");
  await page.getByLabel("App password").fill("abcd-efgh-ijkl-mnop");
  await page.getByRole("button", { name: "Connect Bluesky" }).click();
  await expect(page.getByText("Connected @bob.bsky.social.")).toBeFocused();
  // Its card shows, and lists no set: the default set holds every account on its own, so it is never listed.
  await expect(page.getByRole("button", { name: "Settings for @bob.bsky.social" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Sets for @bob.bsky.social" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings for Alice" })).toHaveCount(0);
});

test("back from a connect the browser kept no note of, the new account still shows under the picked set", async ({ page }) => {
  await signedIn(page, "owner");
  const set = (id: string, name: string) => ({ id, name, is_default: id === "s1", account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null });
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [set("s1", "All sets"), set("s2", "English")] }));
  // Two Threads accounts in the default set only: one from last month, one brain made a moment ago.
  const threads = { ...alice, provider: "threads", avatar_url: null };
  await page.route("**/v1/connections", (route) =>
    route.fulfill({ json: [alice, { ...threads, id: "t1", handle: "old", display_name: "Old" }, { ...threads, id: "t2", handle: "new", display_name: "New", created_at: new Date().toISOString() }] }),
  );
  await page.addInitScript(() => localStorage.setItem("current-set:t1", "s2"));
  await page.goto("/connections?connected=threads");
  await expect(page.getByRole("status").filter({ hasText: "Connected your Threads account." })).toBeVisible();
  // Wait for the picked set: a slow first render can still show the default set, with both accounts.
  await expect(page.getByRole("tablist", { name: "Networks" }).getByRole("tab")).toHaveText([/^Threads\s*1$/]);
  const cards = page.getByRole("tabpanel").getByRole("button", { name: /^Settings for / });
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAccessibleName("Settings for New");
});

test("shows the accounts of the set picked in the top bar", async ({ page }) => {
  const fb = { ...alice, id: "f1", provider: "facebook", handle: null, display_name: "Page One", avatar_url: null };
  const bob = { ...alice, id: "c2", handle: "bob.bsky.social", display_name: "Bob", avatar_url: null };
  await signedIn(page, "owner");
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [{ ...alice, set_ids: ["s1", "s2"] }, bob, { ...fb, set_ids: ["s1", "s2"] }] }));
  const set = (id: string, name: string) => ({ id, name, is_default: id === "s1", account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null });
  // The default set is told by `is_default`, whatever the team named it.
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [set("s1", "Everything"), set("s2", "English"), set("s3", "Spanish")] }));
  await page.route("**/v1/connections/c1/sets", (route) => route.fulfill({ json: { ...alice, set_ids: ["s1"] } }));
  const pick = async (from: string, to: string) => {
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: from }).click();
    await page.locator("#set-menu").getByRole("button", { name: to }).click();
  };
  await page.goto("/connections");
  const tabs = page.getByRole("tablist", { name: "Networks" }).getByRole("tab");
  const cards = page.getByRole("tabpanel").getByRole("button", { name: /^Settings for / });
  // The default set holds every account.
  await expect(tabs).toHaveText([/^Facebook\s*1$/, /^Bluesky\s*2$/]);
  await expect(page.getByText("Accounts connected to Acme.")).toBeVisible();
  await tabs.nth(1).click();
  await expect(cards).toHaveCount(2);

  // English holds Alice and the Page, not Bob; the Bluesky tab stays picked.
  await pick("Everything", "English");
  await expect(tabs).toHaveText([/^Facebook\s*1$/, /^Bluesky\s*1$/]);
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Settings for Alice" })).toBeVisible();
  await expect(page.getByText("Accounts in the English set. Pick Everything at the top to see every account in Acme.")).toBeVisible();

  // A set with no accounts says so instead of showing tabs.
  await pick("English", "Spanish");
  await expect(page.getByText("No accounts in the Spanish set yet. Use Add account to connect one to it, or pick Everything at the top and add an existing account from the account's settings.")).toBeVisible();
  await expect(page.getByRole("tablist")).toHaveCount(0);

  // Taking an account out of the picked set removes its card and its network's tab, and the page says what was saved.
  await pick("Spanish", "English");
  await openSettings(page, "Alice");
  await page.getByRole("group", { name: "Sets" }).getByRole("checkbox", { name: "English" }).uncheck();
  await page.getByRole("button", { name: "Save sets" }).click();
  await expect(page.getByText("Sets saved for Alice.")).toBeFocused();
  await expect(tabs).toHaveText([/^Facebook\s*1$/]);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Settings for Page One" })).toBeVisible();

  await pick("English", "Everything");
  await expect(tabs).toHaveText([/^Facebook\s*1$/, /^Bluesky\s*2$/]);
});

test("Connect LinkedIn goes through brain and says how it went", async ({ page }) => {
  await signedIn(page, "owner");
  const on = providers.map((p) => (p.provider === "linkedin" ? { ...p, configured: true } : p));
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: on }));
  await page.goto("/connections");
  const back = new URL("/connections?connected=linkedin", page.url()).href;
  await page.route("http://localhost:8080/connections/linkedin/redirect?team=acme22", (route) =>
    route.fulfill({ status: 303, headers: { location: back } }),
  );
  await openAdd(page);
  const link = page.getByRole("dialog").getByRole("link", { name: "LinkedIn", exact: true });
  await expect(link).toHaveAttribute("href", "http://localhost:8080/connections/linkedin/redirect?team=acme22");
  await link.click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your LinkedIn account." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
});

test("LinkedIn Pages are a choice of their own once approved, and a new Page is found on the way back", async ({ page }) => {
  await signedIn(page, "owner");
  const on = [...providers.map((p) => (p.provider === "linkedin" ? { ...p, configured: true } : p)), { provider: "linkedin-pages", configured: false }];
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: on }));
  await page.goto("/connections");
  await openAdd(page);
  await expect(page.getByRole("dialog").getByRole("link", { name: "LinkedIn", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("LinkedIn Pages")).toHaveCount(0);

  on[on.length - 1].configured = true;
  const org = { ...alice, id: "p1", provider: "linkedin", handle: null, avatar_url: null, external_id: "urn:li:organization:99", display_name: "Acme Page", status: "reconnect" };
  await page.unroute("**/v1/connections");
  let back = false;
  await page.route("**/v1/connections", (route) => route.fulfill({ json: back ? [alice, org] : [alice] }));
  await page.reload();
  const landing = new URL("/connections?connected=linkedin-pages", page.url()).href;
  await page.route("http://localhost:8080/connections/linkedin-pages/redirect?team=acme22", (route) => {
    back = true;
    return route.fulfill({ status: 303, headers: { location: landing } });
  });
  await openAdd(page);
  await page.getByRole("dialog").getByRole("link", { name: "LinkedIn Pages", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your LinkedIn Pages." })).toBeVisible();
  await page.getByRole("tab", { name: /LinkedIn/ }).click();
  await openSettings(page, "Acme Page");
  await expect(page.getByRole("dialog").getByRole("link", { name: "Reconnect Acme Page" })).toHaveAttribute("href", "http://localhost:8080/connections/linkedin-pages/redirect?team=acme22");
});

test("a LinkedIn connect brain refused is explained", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/connections?connect_error=linkedin_failed&provider=linkedin");
  await expect(page.getByRole("alert").filter({ hasText: "LinkedIn didn't let SocialReins connect the account." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
});

test("Connect YouTube goes through brain and says how it went", async ({ page }) => {
  await signedIn(page, "owner");
  const on = providers.map((p) => (p.provider === "youtube" ? { ...p, configured: true } : p));
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: on }));
  await page.goto("/connections");
  const back = new URL("/connections?connected=youtube", page.url()).href;
  await page.route("http://localhost:8080/connections/youtube/redirect?team=acme22", (route) =>
    route.fulfill({ status: 303, headers: { location: back } }),
  );
  await openAdd(page);
  const link = page.getByRole("dialog").getByRole("link", { name: "YouTube", exact: true });
  await expect(link).toHaveAttribute("href", "http://localhost:8080/connections/youtube/redirect?team=acme22");
  await link.click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your YouTube account." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
});

test("a YouTube connect brain refused is explained", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/connections?connect_error=youtube_failed&provider=youtube");
  await expect(page.getByRole("alert").filter({ hasText: "YouTube didn't let SocialReins connect the account." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
  await page.goto("/connections?connect_error=no_channel&provider=youtube");
  await expect(page.getByRole("alert").filter({ hasText: "That Google account has no YouTube channel." })).toBeVisible();
  await page.goto("/connections?connect_error=missing_scopes&provider=youtube");
  await expect(page.getByRole("alert").filter({ hasText: "Tick every permission when YouTube asks" })).toBeVisible();
});

test("a connected YouTube channel shows its name and handle", async ({ page }) => {
  const channel = { ...alice, id: "c9", provider: "youtube", external_id: "UCabc", handle: "annleemakes", display_name: "Ann Lee Makes", avatar_url: null };
  await signedIn(page, "owner", [channel]);
  await page.goto("/connections");
  await expect(page.getByText("Ann Lee Makes", { exact: true })).toBeVisible();
  await expect(page.getByText(/YouTube, @annleemakes\. Connected /)).toBeVisible();
});

test("Connect X goes through brain and says how it went", async ({ page }) => {
  await signedIn(page, "owner");
  const on = providers.map((p) => (p.provider === "x" ? { ...p, configured: true } : p));
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: on }));
  await page.goto("/connections");
  const back = new URL("/connections?connected=x", page.url()).href;
  await page.route("http://localhost:8080/connections/x/redirect?team=acme22", (route) =>
    route.fulfill({ status: 303, headers: { location: back } }),
  );
  await openAdd(page);
  const link = page.getByRole("dialog").getByRole("link", { name: "X", exact: true });
  await expect(link).toHaveAttribute("href", "http://localhost:8080/connections/x/redirect?team=acme22");
  await link.click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your X account." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
});

test("an X connect brain refused is explained", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/connections?connect_error=x_failed&provider=x");
  await expect(page.getByRole("alert").filter({ hasText: "X didn't let SocialReins connect the account." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
  await page.goto("/connections?connect_error=missing_scopes&provider=x");
  await expect(page.getByRole("alert").filter({ hasText: "Tick every permission when X asks" })).toBeVisible();
});

test("a connected X account shows its name and handle, and asks for a reconnect when flagged", async ({ page }) => {
  const x = { ...alice, id: "c8", provider: "x", external_id: "2244994945", handle: "ann_lee", display_name: "Ann Lee", avatar_url: null };
  await signedIn(page, "owner", [x, { ...x, id: "c9", handle: "bob_x", display_name: "Bob", reconnect: true }]);
  await page.goto("/connections");
  await expect(page.getByText(/X, @ann_lee\. Connected /)).toBeVisible();
  await openSettings(page, "Bob");
  await expect(page.getByText("Reconnect needed.")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Reconnect Bob" })).toHaveAttribute("href", "http://localhost:8080/connections/x/redirect?team=acme22&inbox=1");
});

test("an account that ends soon or needs a reconnect shows a badge and a Reconnect button", async ({ page }) => {
  const li = { ...alice, provider: "linkedin", handle: null, avatar_url: null, external_id: "abc" };
  await signedIn(page, "owner", [
    { ...li, id: "l1", display_name: "Ok Ann", status: "ok", token_expires_at: "2027-01-10T10:00:00Z" },
    { ...li, id: "l2", display_name: "Soon Sam", status: "expiring", token_expires_at: "2026-11-20T10:00:00Z" },
    { ...li, id: "l3", display_name: "Gone Gia", status: "reconnect", token_expires_at: "2026-11-01T10:00:00Z" },
  ]);
  await page.goto("/connections");
  const card = (name: string) => page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
  await expect(card("Ok Ann").getByText(/Reconnect|Ends/)).toHaveCount(0);
  await expect(card("Soon Sam").getByText(/^Ends /)).toBeVisible();
  await expect(card("Gone Gia").getByText("Reconnect needed", { exact: true })).toBeVisible();
  await openSettings(page, "Soon Sam");
  await expect(page.getByRole("dialog").getByText("Reconnect soon.")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await openSettings(page, "Gone Gia");
  await expect(page.getByRole("dialog").getByText("Reconnect needed.")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Reconnect Gone Gia" })).toHaveAttribute("href", "http://localhost:8080/connections/linkedin/redirect?team=acme22");
});

test("a member sees the badge but no Reconnect button, and is not told to reconnect themselves", async ({ page }) => {
  const li = { ...alice, provider: "linkedin", handle: null, avatar_url: null, external_id: "abc", display_name: "Gone Gia", status: "reconnect" };
  await signedIn(page, "member", [li, { ...alice, id: "c5", display_name: "Old Bea", status: "reconnect" }]);
  await page.goto("/connections");
  await expect(page.getByText("Reconnect needed", { exact: true })).toHaveCount(1);
  await page.getByRole("tab", { name: /Bluesky/ }).click();
  await expect(page.getByText("Reconnect needed", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^Reconnect/ })).toHaveCount(0);
  await page.getByRole("tab", { name: /LinkedIn/ }).click();
  await openSettings(page, "Gone Gia");
  await expect(page.getByRole("dialog").getByText("Ask a team owner or admin to reconnect it.")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("link", { name: /^Reconnect/ })).toHaveCount(0);
});

test("owners and admins are told how to reconnect a Bluesky account", async ({ page }) => {
  await signedIn(page, "admin", [{ ...alice, status: "reconnect" }]);
  await page.goto("/connections");
  await openSettings(page, "Alice");
  await expect(page.getByText("To renew it, connect it again with a new app password through Add account.")).toBeVisible();
  await expect(page.getByText("Ask a team owner or admin to reconnect it.")).toHaveCount(0);
});

test("Connect TikTok goes through brain and a connected account shows its handle", async ({ page }) => {
  const tt = { ...alice, id: "c10", provider: "tiktok", external_id: "openid1", handle: "annlee", display_name: "Ann Lee", avatar_url: null };
  await signedIn(page, "owner", [tt]);
  const on = providers.map((p) => (p.provider === "tiktok" ? { ...p, configured: true } : p));
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: on }));
  await page.goto("/connections");
  await expect(page.getByText(/TikTok, @annlee\. Connected /)).toBeVisible();
  const back = new URL("/connections?connected=tiktok", page.url()).href;
  await page.route("http://localhost:8080/connections/tiktok/redirect?team=acme22", (route) =>
    route.fulfill({ status: 303, headers: { location: back } }),
  );
  await openAdd(page);
  const link = page.getByRole("dialog").getByRole("link", { name: "TikTok", exact: true });
  await expect(link).toHaveAttribute("href", "http://localhost:8080/connections/tiktok/redirect?team=acme22");
  await link.click();
  await expect(page.getByRole("status").filter({ hasText: "Connected your TikTok account." })).toBeVisible();
});

test("a refused OAuth connect is explained", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/connections?connect_error=cancelled&provider=threads");
  await expect(page.getByRole("alert").filter({ hasText: "Threads connection was cancelled." })).toBeVisible();
  await expect(page).toHaveURL("/t/acme22/connections");
  await expect(page.getByRole("link", { name: "Connect Threads" })).toHaveCount(0);
});

test("disconnect asks first, then removes the account", async ({ page }) => {
  await signedIn(page, "owner");
  let method = "";
  await page.route("**/v1/connections/c1", (route) => {
    method = route.request().method();
    return route.fulfill({ status: 204 });
  });
  await page.goto("/connections");
  await openSettings(page, "Alice");
  const dialog = page.getByRole("dialog");
  const disconnect = dialog.getByRole("button", { name: "Disconnect", exact: true });
  await disconnect.click();
  const yes = page.getByRole("button", { name: "Yes, disconnect" });
  await expect(yes).toBeFocused();
  await expect(yes).toHaveAccessibleDescription(/Disconnect Alice\?/);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(disconnect).toBeFocused();
  expect(method).toBe("");
  await disconnect.click();
  await yes.click();
  await expect(page.getByText("Alice was disconnected.")).toBeFocused();
  await expect(page.getByText("No accounts connected yet.")).toBeVisible();
  expect(method).toBe("DELETE");
});

test("disconnecting an account that is already gone moves focus to the heading", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/connections/c1", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.goto("/connections");
  await openSettings(page, "Alice");
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await page.getByRole("button", { name: "Yes, disconnect" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "already disconnected" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Connected accounts", level: 2 })).toBeFocused();
  await expect(page.getByText("No accounts connected yet.")).toBeVisible();
});

test("a connect that times out reloads the list, since brain may still finish", async ({ page }) => {
  // Make only the 30 second connect timeout fire at once; every other call keeps its real signal.
  await page.addInitScript(() => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms: number) =>
      ms === 30_000 ? AbortSignal.abort(new DOMException("slow", "TimeoutError")) : real(ms);
  });
  const loads = await signedIn(page, "owner");
  await page.goto("/connections");
  await expect(page.getByText("Alice", { exact: true })).toBeVisible();
  await openBluesky(page);
  await page.getByLabel("Bluesky handle").fill("bob.bsky.social");
  await page.getByLabel("App password").fill("abcd-efgh-ijkl-mnop");
  await page.getByRole("button", { name: "Connect Bluesky" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "taking a long time" })).toBeVisible();
  await expect(page.getByLabel("App password")).toHaveValue("");
  await expect(page.getByText("@bob.bsky.social", { exact: true })).toBeVisible();
  expect(loads.list).toBe(2);
});

// Every page uses one image policy: the footer badges, the avatar CDNs and brain's origin (which serves a
// public page's author pictures), never a bare https: that would let any host see a visitor.
test("the image policy is the same everywhere: badges, avatar CDNs and brain, and no https: wildcard", async ({ request }) => {
  const imgSrc = (csp: string) => csp.split("; ").find((directive) => directive.startsWith("img-src"))!;
  const connections = imgSrc((await request.get("/connections")).headers()["content-security-policy"]);
  const csp = (await request.get("/profile")).headers()["content-security-policy"];
  // A team page and a personal page answer the same directive.
  expect(connections).toBe(imgSrc(csp));
  expect(connections).toContain(
    "img-src 'self' data: http://localhost:8080 https://twelve.tools https://startupfa.me https://img.turbo0.com https://shiporsleep.com https://launchstag.com https://nicklaunches.com https://auraplusplus.com https://api.useneedle.net https://submitforbacklinks.com https://found.joinvalley.co https://peerpush.com https://launchigniter.com https://huzzler.so https://www.opensourcealternatives.to https://hypestar.org/badges/support-hype-star-auto-v2.svg https://cdn.bsky.app/img/ https://*.fbcdn.net https://*.cdninstagram.com https://yt3.ggpht.com https://yt3.googleusercontent.com https://i.ytimg.com https://pbs.twimg.com https://i.pinimg.com https://*.tiktokcdn.com https://*.tiktokcdn-us.com",
  );
  // No source is a bare https:, so no other host can be loaded.
  expect(connections.split(" ")).not.toContain("https:");
  // Nothing after those hosts but Google Analytics' hits (GA_MEASUREMENT_ID is set for the e2e server).
  expect(connections).toMatch(/tiktokcdn-us\.com( https:\/\/(\*\.google-analytics\.com|\*\.analytics\.google\.com|www\.googletagmanager\.com))*;?$/);
});

const metaChoices = {
  facebook: [
    { id: "101", name: "Cafe", picture_url: "https://scontent.xx.fbcdn.net/101.jpg" },
    { id: "102", name: "Shop", picture_url: null },
  ],
  instagram: [{ id: "1784", name: "cafe", picture_url: null }],
};

test("a Meta login opens the picker and connects the picked accounts", async ({ page }) => {
  const loads = await signedIn(page, "owner");
  await page.route("https://scontent.xx.fbcdn.net/**", (route) => route.fulfill({ status: 404 }));
  const bodies: unknown[] = [];
  await page.route("**/v1/connections/meta/pick", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: metaChoices });
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: [{ ...alice, id: "c9", provider: "facebook" }, { ...alice, id: "c10", provider: "instagram" }] });
  });
  await page.goto("/connections?pick=meta");
  const picker = page.getByRole("region", { name: "Pick accounts to connect" });
  await expect(picker.getByRole("group", { name: "Facebook Pages" }).getByRole("checkbox")).toHaveCount(2);
  await expect(picker.getByRole("checkbox", { name: "cafe", exact: true })).toBeChecked();
  // The flag is dropped, so a reload doesn't reopen it.
  await expect(page).toHaveURL("/t/acme22/connections");
  await picker.getByRole("checkbox", { name: "Shop" }).uncheck();
  await picker.getByRole("button", { name: "Connect selected" }).click();
  await expect(page.getByText("Connected 2 accounts.")).toBeFocused();
  // The whole picker goes; the outcome stays.
  await expect(picker).toHaveCount(0);
  expect(bodies).toEqual([{ facebook: ["101"], instagram: ["1784"] }]);
  expect(loads.list).toBe(2);
});

test("the Meta picker can be cancelled, and says when nothing is picked", async ({ page }) => {
  await signedIn(page, "owner");
  let method = "";
  await page.route("**/v1/connections/meta/pick", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: metaChoices });
    method = route.request().method();
    return route.fulfill({ status: 204 });
  });
  await page.goto("/connections?pick=meta");
  const picker = page.getByRole("region", { name: "Pick accounts to connect" });
  for (const name of ["Cafe", "Shop", "cafe"]) await picker.getByRole("checkbox", { name, exact: true }).uncheck();
  await expect(picker.getByRole("button", { name: "Connect selected" })).toBeDisabled();
  await picker.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Nothing was connected.")).toBeFocused();
  await expect(picker).toHaveCount(0);
  expect(method).toBe("DELETE");
});

test("a broken Meta picture shows the initial", async ({ page }) => {
  await signedIn(page, "owner", [{ ...alice, provider: "facebook", display_name: "Cafe", avatar_url: "https://scontent.xx.fbcdn.net/gone.jpg" }]);
  await page.route("https://scontent.xx.fbcdn.net/**", (route) => route.fulfill({ status: 403 }));
  await page.goto("/connections");
  const card = page.getByRole("listitem").filter({ hasText: "Cafe" });
  await expect(card.getByText("C", { exact: true })).toBeVisible();
  await expect(card.locator("img")).toHaveCount(0);
});

test("a Meta pick that expires before Connect hides the form and says so", async ({ page }) => {
  await signedIn(page, "owner");
  let posts = 0;
  await page.route("**/v1/connections/meta/pick", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: metaChoices });
    posts++;
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  await page.goto("/connections?pick=meta");
  const picker = page.getByRole("region", { name: "Pick accounts to connect" });
  await picker.getByRole("button", { name: "Connect selected" }).click();
  await expect(picker.getByRole("alert").filter({ hasText: "That Facebook sign-in expired" })).toBeVisible();
  await expect(picker.getByRole("button", { name: "Connect selected" })).toHaveCount(0);
  await expect(picker.getByRole("checkbox")).toHaveCount(0);
  expect(posts).toBe(1);
});

test("a Meta pick with nothing new says everything is connected", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/connections/meta/pick", (route) => route.fulfill({ json: { facebook: [], instagram: [] } }));
  await page.goto("/connections?pick=meta");
  const picker = page.getByRole("region", { name: "Pick accounts to connect" });
  await expect(picker.getByText("Every Page and Instagram account from that sign-in is already connected.")).toBeVisible();
  await expect(picker.getByRole("button", { name: "Connect selected" })).toHaveCount(0);
});

test("an expired Meta pick asks to connect again", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/connections/meta/pick", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.goto("/connections?pick=meta");
  await expect(page.getByRole("alert").filter({ hasText: "That Facebook sign-in expired" })).toBeVisible();
});

test("members never see the Meta picker", async ({ page }) => {
  await signedIn(page, "member");
  let asked = false;
  await page.route("**/v1/connections/meta/pick", (route) => {
    asked = true;
    return route.fulfill({ json: metaChoices });
  });
  await page.goto("/connections?pick=meta");
  await expect(page.getByText("Alice", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pick accounts to connect" })).toHaveCount(0);
  expect(asked).toBe(false);
});

test("a refused Meta connect is explained under one name", async ({ page }) => {
  await signedIn(page, "owner");
  await page.goto("/connections?connect_error=no_pages&provider=meta");
  await expect(page.getByRole("alert").filter({ hasText: "Facebook didn't share any Pages." })).toBeVisible();
  await page.goto("/connections?connect_error=meta_failed&provider=meta");
  await expect(page.getByRole("alert").filter({ hasText: "Facebook and Instagram didn't let SocialReins connect" })).toBeVisible();
});

test("a member sees the list read-only", async ({ page }) => {
  await signedIn(page, "member");
  await page.goto("/connections");
  await expect(page.getByText("Alice", { exact: true })).toBeVisible();
  await expect(page.getByText("Only team owners and admins can connect or disconnect accounts.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Disconnect/ })).toHaveCount(0);
  await expect(page.getByLabel("App password")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add account" })).toHaveCount(0);
});

test("disconnect asks to sign in again when brain needs it", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/connections/c1", (route) => route.fulfill({ status: 403, json: { error: "reauth_required" } }));
  await page.goto("/connections");
  await openSettings(page, "Alice");
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await page.getByRole("button", { name: "Yes, disconnect" }).click();
  // brain wants a fresh sign-in: the Confirm it's you dialog asks, and closing it changes nothing.
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Use passkey" })).toBeVisible();
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmYou).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "You did not confirm it is you" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Disconnect", exact: true })).toBeFocused();
});

test("flags a Bluesky account whose app password has no DM access", async ({ page }) => {
  await signedIn(page, "owner", [{ ...alice, dm_access: false }, { ...alice, id: "c3", handle: "carol.bsky.social", display_name: "Carol", dm_access: true }]);
  await page.goto("/connections");
  await openSettings(page, "Alice");
  await expect(page.getByRole("dialog")).toContainText("Allow access to your direct messages");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await openSettings(page, "Carol");
  await expect(page.getByRole("dialog")).not.toContainText("DMs off");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await openBluesky(page);
  await expect(page.locator("#bluesky-app-password-note")).toContainText("Allow access to your direct messages");
});

const xAccount = { ...alice, id: "x1", provider: "x", external_id: "2244994945", handle: "ann_lee", display_name: "Ann Lee", avatar_url: null };

test("an owner picks the X plan in the account's settings, and it says whose answer is used", async ({ page }) => {
  await signedIn(page, "owner", [xAccount]);
  const saved: unknown[] = [];
  await page.route("**/v1/connections/x1/plan", async (route) => {
    saved.push(route.request().postDataJSON());
    await route.fulfill({ json: { ...xAccount, plan: "paid", long_posts: true } });
  });
  await page.goto("/connections");
  await openSettings(page, "Ann Lee");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("X did not say, so 280 characters apply.")).toBeVisible();
  await dialog.getByLabel(/Paid plan/).check();
  await dialog.getByRole("button", { name: "Save plan" }).click();
  await expect.poll(() => saved).toEqual([{ plan: "paid" }]);
  await expect(dialog.getByText("Using your setting: 25,000 characters.")).toBeVisible();
});

test("a member sees the X plan but cannot change it", async ({ page }) => {
  await signedIn(page, "member", [{ ...xAccount, long_posts: true, detected_long_posts: true }]);
  await page.goto("/connections");
  await openSettings(page, "Ann Lee");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Detected from X: 25,000 characters.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Save plan" })).toHaveCount(0);
});

const xInboxState = (extra = {}) => ({
  enabled: false,
  read_dms: false,
  poll_minutes: 60,
  budget_usd: 2,
  spent_usd: 0,
  paused: null,
  message: null,
  last_error: null,
  last_read_at: null,
  can_read_dms: false,
  can_like: false,
  can_hide: false,
  reconnect: false,
  credits: false,
  reads_per_credit: 3,
  estimate: { per_mention_usd: 0.015, per_dm_usd: 0.02, idle_month_usd: 0, projected_month_usd: 0 },
  limits: { min_poll_minutes: 15, max_poll_minutes: 1440, default_poll_minutes: 60, min_budget_usd: 0.1, max_budget_usd: 100, default_budget_usd: 2 },
  ...extra,
});

test("back from connecting X, the inbox is asked about first, with its cost, then the plan question", async ({ page }) => {
  // Connected a moment ago, so it is the account that just arrived.
  await signedIn(page, "owner", [{ ...xAccount, created_at: new Date().toISOString() }]);
  const saved: unknown[] = [];
  await page.route(/\/v1\/connections\/[^/]+\/x-inbox$/, (route) => {
    if (route.request().method() === "PUT") {
      saved.push(route.request().postDataJSON());
      return route.fulfill({ json: xInboxState({ enabled: true, budget_usd: 5 }) });
    }
    return route.fulfill({ json: xInboxState() });
  });
  await page.goto("/connections?connected=x");
  const ask = page.getByRole("dialog", { name: "Read this X account's mentions and replies?" });
  await expect(ask.getByText("it costs money")).toBeVisible();
  await expect(ask.getByText(/about \$0\.015/)).toBeVisible();
  // Nothing is turned on by itself.
  expect(saved).toEqual([]);
  await ask.getByLabel("Most to spend a month ($)").fill("5");
  await ask.getByRole("button", { name: "Allow, with this budget" }).click();
  await expect.poll(() => saved).toEqual([{ enabled: true, poll_minutes: 60, budget_usd: 5 }]);
  // Then the settings open on the plan question.
  await expect(page.getByRole("dialog").getByText("Which X plan is this account on?")).toBeVisible();
});

test("back from connecting X, Not now leaves the inbox off", async ({ page }) => {
  await signedIn(page, "owner", [{ ...xAccount, long_posts: true, detected_long_posts: true, created_at: new Date().toISOString() }]);
  let put = false;
  await page.route(/\/v1\/connections\/[^/]+\/x-inbox$/, (route) => {
    if (route.request().method() === "PUT") put = true;
    return route.fulfill({ json: xInboxState() });
  });
  await page.goto("/connections?connected=x");
  const ask = page.getByRole("dialog", { name: "Read this X account's mentions and replies?" });
  await ask.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(put).toBe(false);
  await expect(page.getByText("Connected your X account.")).toBeVisible();
});

test("a reconnect of X does not ask about the inbox again", async ({ page }) => {
  await signedIn(page, "owner", [{ ...xAccount, created_at: "2026-10-20T10:00:00Z", long_posts: true, detected_long_posts: true }]);
  await page.goto("/connections?connected=x");
  await expect(page.getByText("Connected your X account.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("every network tab fits at 1440 wide, and on a phone the tabs scroll instead of the page", async ({ page }) => {
  const nets = ["facebook", "instagram", "threads", "linkedin", "bluesky", "x", "tiktok", "youtube"];
  await signedIn(page, "owner", nets.map((provider, i) => ({ ...alice, id: `n${i}`, provider, avatar_url: null })));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/connections");
  const tablist = page.getByRole("tablist", { name: "Networks" });
  await expect(tablist.getByRole("tab")).toHaveCount(8);
  const box = (await tablist.boundingBox())!;
  for (const tab of await tablist.getByRole("tab").all()) {
    const b = (await tab.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(box.x);
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => tablist.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // The picked tab scrolls into view.
  await tablist.getByRole("tab", { name: /YouTube/ }).click();
  const last = (await tablist.getByRole("tab", { name: /YouTube/ }).boundingBox())!;
  expect(last.x + last.width).toBeLessThanOrEqual(390);
});

const pinAccount = { ...alice, id: "p1", provider: "pinterest", external_id: "1001", handle: "annpins", display_name: "Ann Pins", avatar_url: null };
const boards = [
  { id: "111", name: "Recipes", privacy: "PUBLIC" },
  { id: "222", name: "Travel", privacy: "PROTECTED" },
];

test("an owner sets a Pinterest account's default board from its boards", async ({ page }) => {
  await signedIn(page, "owner", [pinAccount]);
  await page.route("**/v1/connections/p1/pinterest/boards", (route) => route.fulfill({ json: { boards } }));
  const saved: unknown[] = [];
  await page.route(/\/v1\/connections\/p1\/pinterest$/, (route) => {
    saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { default_board_id: "222", default_board_name: "Travel" } });
  });
  await page.goto("/connections");
  await openSettings(page, "Ann Pins");
  const dialog = page.getByRole("dialog");
  const select = dialog.getByLabel("Default board");
  await expect(select.getByRole("option", { name: "Travel" })).toHaveCount(1);
  await select.selectOption("222");
  await dialog.getByRole("button", { name: "Save default board" }).click();
  await expect.poll(() => saved).toEqual([{ default_board_id: "222" }]);
  await expect(page.getByText("Default board saved for Ann Pins.")).toBeVisible();
});

test("a member sees a Pinterest account's default board but cannot save one", async ({ page }) => {
  await signedIn(page, "member", [{ ...pinAccount, default_board_id: "111", default_board_name: "Recipes" }]);
  await page.route("**/v1/connections/p1/pinterest/boards", (route) => route.fulfill({ json: { boards, default_board_id: "111" } }));
  await page.goto("/connections");
  await openSettings(page, "Ann Pins");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Default board")).toHaveValue("111");
  await expect(dialog.getByLabel("Default board")).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Save default board" })).toHaveCount(0);
});

test("back from connecting Pinterest, the settings open on the default board unless one is kept", async ({ page }) => {
  await page.route("**/v1/connections/p1/pinterest/boards", (route) => route.fulfill({ json: { boards } }));
  // Connected a moment ago, so it is the account that just arrived.
  await signedIn(page, "owner", [{ ...pinAccount, created_at: new Date().toISOString() }]);
  await page.goto("/connections?connected=pinterest");
  await expect(page.getByRole("dialog").getByText("A pin goes to this board when its post doesn't name another one.")).toBeVisible();
});

test("back from reconnecting Pinterest with a default board kept, no question opens", async ({ page }) => {
  await signedIn(page, "owner", [{ ...pinAccount, default_board_id: "111", default_board_name: "Recipes", created_at: new Date().toISOString() }]);
  await page.goto("/connections?connected=pinterest");
  await expect(page.getByText("Connected your Pinterest account.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("an owner switches an account off or on for new posts with one tick, and a member only sees it is off", async ({ page }) => {
  await signedIn(page, "owner");
  const puts: Record<string, unknown>[] = [];
  await page.route("**/v1/connections/c1/default", (route) => {
    puts.push(route.request().postDataJSON());
    return route.fulfill({ json: { ...alice, post_by_default: puts.length % 2 === 0 } });
  });
  await page.goto("/connections");
  const tick = page.getByRole("checkbox", { name: "Ticked for new posts on Alice" });
  await expect(tick).toBeChecked();
  await tick.click();
  await expect(page.getByText("Alice is not ticked for new posts.")).toBeVisible();
  await expect(tick).not.toBeChecked();
  expect(puts).toEqual([{ post_by_default: false }]);
  await tick.click();
  await expect(page.getByText("Alice is ticked for new posts.")).toBeVisible();
  expect(puts[1]).toEqual({ post_by_default: true });
});

test("a member sees an account that is off by default, and cannot change it", async ({ page }) => {
  await signedIn(page, "member", [{ ...alice, post_by_default: false }]);
  await page.goto("/connections");
  await expect(page.getByText("Not ticked for new posts")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Ticked for new posts/ })).toHaveCount(0);
});
