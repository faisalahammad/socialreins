import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

type Role = "owner" | "admin" | "member";
const me = (role: Role) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
});
const set = (id: string, name: string) => ({
  id,
  name,
  is_default: id === "d",
  account_ids: [],
  account_count: 0,
  created_at: "2026-10-01T10:00:00Z",
  deleted_at: null,
});
const token = (id: string, name: string, extra = {}) => ({
  id,
  name,
  social_set_id: null as string | null,
  prefix_hint: `sr_team_live_${id}`,
  created_by: "u-me",
  last_used_at: null as string | null,
  expires_at: null as string | null,
  created_at: "2026-10-01T10:00:00Z",
  ...extra,
});
const SECRET = "sr_set_live_k2abcdefghijklmnopqrstuvwxyz0123456789abcdefghijkl";

const items = (page: Page) => page.getByRole("region", { name: "Tokens" }).getByRole("listitem");

// A small in-memory brain for API tokens, so reloads see each change.
async function brain(page: Page, role: Role) {
  const state = {
    tokens: [
      token("k1", "Content Machine", { last_used_at: "2026-10-20T10:00:00Z" }),
      token("k0", "Clients bot", { social_set_id: "s1", expires_at: "2027-01-01T10:00:00Z" }),
    ],
    bodies: [] as unknown[],
    reauth: false,
  };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role) }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [set("d", "All sets"), set("s1", "Clients")] }));
  await page.route("**/v1/api-tokens", (route) => {
    const req = route.request();
    if (role === "member") return route.fulfill({ status: 403, json: { error: "forbidden" } });
    if (req.method() !== "POST") return route.fulfill({ json: state.tokens });
    state.bodies.push(req.postDataJSON());
    if (state.reauth) return route.fulfill({ status: 403, json: { error: "reauth_required" } });
    const body = req.postDataJSON();
    const made = token("k2", body.name, { social_set_id: body.social_set_id ?? null, read_only: body.read_only ?? false, prefix_hint: "sr_set_live_k2ab" });
    state.tokens.unshift(made);
    return route.fulfill({ status: 201, json: { token: made, secret: SECRET } });
  });
  await page.route(/\/v1\/api-tokens\/[^/]+$/, (route) => {
    const id = route.request().url().split("/").pop();
    state.tokens = state.tokens.filter((t) => t.id !== id);
    return route.fulfill({ status: 204 });
  });
  return state;
}

test("API tokens are a tab of Developers, and the old Settings address leads there", async ({ page }) => {
  await brain(page, "owner");
  await page.goto("/home");
  await openGroup(page, "Workspace");
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Developers", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/team/tokens");
  await expect(page.getByRole("navigation", { name: "Developers" }).getByRole("link", { name: "API tokens" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Tokens", exact: true })).toBeVisible();
  // The tab holds tokens only: the webhook has its own.
  await expect(page.getByRole("heading", { name: "Webhook" })).toHaveCount(0);
  await page.goto("/settings");
  await expect(page).toHaveURL("/t/acme22/team/tokens");
});

test("lists tokens with scope, prefix and dates", async ({ page }) => {
  await brain(page, "admin");
  await page.goto("/api-tokens");
  const list = items(page);
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText("Content Machine");
  await expect(list.first()).toContainText("sr_team_live_k1..., created");
  await expect(list.first()).toContainText(/Scope: Whole team\s*Last used: .+2026\s*Expires: Never/);
  await expect(list.nth(1)).toContainText("sr_team_live_k0...");
  await expect(list.nth(1)).toContainText(/Scope: Clients\s*Last used: Never\s*Expires: .+2027/);
});

test("create asks for a fresh sign-in, then shows the secret once", { tag: "@cross-browser" }, async ({ page, context, browserName }) => {
  // Only Chromium grants clipboard permissions. WebKit and Firefox copy from the click instead, and a page cannot
  // read the clipboard back there, so the read below is Chromium's and the button's Copied state is asserted everywhere.
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const state = await brain(page, "owner");
  state.reauth = true;
  await page.goto("/api-tokens");
  // Create token is a dialog, not a form on the page.
  await expect(page.getByLabel("Token name")).toHaveCount(0);
  const open = page.getByRole("button", { name: "Create token" });
  await open.click();
  const dialog = page.getByRole("dialog");
  const create = dialog.getByRole("button", { name: "Create token" });
  await expect(dialog.getByLabel("Token name")).toBeFocused();
  await dialog.getByLabel("Token name").fill("Clients CM");
  await dialog.getByLabel("Scope").selectOption({ label: "Clients" });
  await dialog.getByLabel("Expires").selectOption({ label: "90 days" });
  await dialog.getByLabel("Read only").check();
  await create.click();
  // brain wants a fresh sign-in: Confirm it's you takes the dialog's place.
  const reauth = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(reauth).toContainText("Confirm it's you to create the token.");
  await expect(page.getByRole("dialog", { name: "Create token" })).toBeHidden();
  await expect(page.getByLabel(/Secret for/)).toHaveCount(0);

  // Confirming happens on this page: no trip to /login.
  let asked = 0;
  await page.route("**/auth/link/me", (route) => {
    asked += 1;
    return route.fulfill({ status: 202, json: { status: "sent" } });
  });
  await page.route("**/auth/passkeys/login/start", (route) => route.fulfill({ status: 429, json: { error: "rate_limited" } }));
  await reauth.getByRole("button", { name: "Use passkey" }).click();
  await expect(reauth.getByRole("alert")).toContainText("Too many attempts. Wait a minute, then try again.");
  await reauth.getByRole("button", { name: "Email me a link" }).click();
  await expect(reauth.getByRole("status")).toContainText("We emailed you a sign-in link.");
  expect(asked).toBe(1);
  await expect(page).toHaveURL(/\/team\/tokens$/);
  // Not confirmed yet: it says so and stays.
  await reauth.getByRole("button", { name: "I opened the link" }).click();
  await expect(reauth.getByRole("alert")).toContainText("Not confirmed in this browser yet.");

  // Confirmed: the token is made with what was typed, without filling the form again.
  state.reauth = false;
  await reauth.getByRole("button", { name: "I opened the link" }).click();
  await expect(reauth).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Token created" })).toBeVisible();
  const secret = dialog.getByLabel("Secret for Clients CM");
  await expect(secret).toHaveValue(SECRET);
  await expect(secret).toHaveAttribute("readonly");
  await expect(secret).toBeFocused();
  await expect(page.getByText("It won't be shown again.")).toBeVisible();
  await expect(page.getByText(/curl -H "Authorization: Bearer <token>" http:\/\/\S+\/v1\/me/)).toBeVisible();
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(SECRET);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel(/Secret for/)).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(items(page).first()).toContainText("Clients CM");
  await expect(items(page).first()).toContainText("sr_set_live_k2ab...");
  await expect(items(page).first()).toContainText(/Scope: Clients\s*Read only/);
  await expect(items(page).nth(1)).not.toContainText("Read only");
  const sent = { name: "Clients CM", social_set_id: "s1", expires_in_days: 90, read_only: true };
  expect(state.bodies).toEqual([sent, sent, sent]);
  // Never in the URL or storage, so a reload leaves only the hint.
  expect(page.url()).not.toContain(SECRET);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(SECRET);
  await page.reload();
  await expect(items(page).first()).toContainText("Clients CM");
  await expect(page.getByLabel(/Secret for/)).toHaveCount(0);
  await expect(page.getByText(SECRET)).toHaveCount(0);
});

test("a whole-team token can be let into the Inbox, a set token cannot", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/api-tokens");
  await page.getByRole("button", { name: "Create token" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Token name").fill("Support");
  await dialog.getByLabel("Read and answer comments and messages").check();
  // The Inbox is the team's: picking a set takes the choice away.
  await dialog.getByLabel("Scope").selectOption({ label: "Clients" });
  await expect(dialog.getByLabel(/comments and messages/)).toHaveCount(0);
  await dialog.getByLabel("Scope").selectOption({ label: "Whole team" });
  await dialog.getByRole("button", { name: "Create token" }).click();
  await expect(page.getByRole("dialog", { name: "Token created" })).toBeVisible();
  expect(state.bodies.at(-1)).toEqual({ name: "Support", inbox: true });
});

test("explains the token limit", async ({ page }) => {
  await brain(page, "owner");
  await page.route("**/v1/api-tokens", (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 409, json: { error: "too_many_tokens" } }) : route.fallback(),
  );
  await page.goto("/api-tokens");
  await page.getByRole("button", { name: "Create token" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Token name").fill("One more");
  await dialog.getByRole("button", { name: "Create token" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "20 tokens" })).toBeVisible();
});

test("revoke asks first", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/api-tokens");
  await page.getByRole("button", { name: "Revoke Content Machine" }).click();
  const yes = page.getByRole("dialog", { name: "Revoke token" }).getByRole("button", { name: "Yes, revoke" });
  await expect(yes).toBeFocused();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Revoke Content Machine" })).toBeFocused();
  expect(state.tokens).toHaveLength(2);
  await page.getByRole("button", { name: "Revoke Content Machine" }).click();
  await expect(yes).toHaveAccessibleDescription(/Revoke Content Machine\?/);
  await yes.click();
  await expect(page.getByText("Revoked Content Machine. It stops working at once.")).toBeFocused();
  await expect(items(page)).toHaveCount(1);
  expect(state.tokens.map((t) => t.id)).toEqual(["k0"]);
});

test("a member sees who manages tokens", async ({ page }) => {
  let listed = false;
  await brain(page, "member");
  await page.route("**/v1/api-tokens", (route) => {
    listed = true;
    return route.fallback();
  });
  await page.goto("/api-tokens");
  await expect(page.getByText("Only team owners and admins can manage API tokens.")).toBeVisible();
  await expect(page.getByLabel("Token name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Revoke/ })).toHaveCount(0);
  expect(listed).toBe(false);
});

test("Connect an AI assistant shows the plain OAuth address, and a token only in an authorization header", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/api-tokens");
  await page.getByRole("button", { name: "Connect an AI assistant" }).click();
  const dialog = page.getByRole("dialog", { name: "Connect an AI assistant" });
  const address = await dialog.getByLabel("MCP address", { exact: true }).inputValue();
  expect(address).toMatch(/\/mcp$/);
  expect(address).not.toContain("sr_");
  expect(await dialog.getByLabel("Claude Code", { exact: true }).inputValue()).toBe(`claude mcp add --transport http socialreins ${address}`);
  expect(JSON.parse(await dialog.getByLabel("Cursor, VS Code, Windsurf and others (settings file)", { exact: true }).inputValue()).mcpServers.socialreins).toEqual({
    type: "http",
    url: address,
  });
  const prompt = await dialog.getByLabel("Prompt for your AI assistant", { exact: true }).inputValue();
  expect(prompt).toContain(address);
  expect(prompt).toContain("OAuth");
  expect(prompt).not.toContain("sr_");
  // Opening the dialog creates no token: OAuth is the default.
  expect(state.tokens).toHaveLength(2);

  // A client that cannot sign in can use a token in the Authorization header instead, never in the address.
  await dialog.getByText("Client cannot sign in? Use a token header").click();
  await expect(dialog.getByLabel("Name")).toHaveValue("AI assistant");
  await dialog.getByLabel("What it can see").selectOption({ label: "Clients" });
  await dialog.getByLabel("Read only").check();
  await dialog.getByRole("button", { name: "Create token" }).click();
  await expect(dialog.getByText("Copy this token now")).toBeVisible();
  expect(state.bodies.at(-1)).toEqual({ name: "AI assistant", social_set_id: "s1", read_only: true });
  const tokenCmd = await dialog.getByLabel("Claude Code (token)", { exact: true }).inputValue();
  expect(tokenCmd).toContain(`--header "Authorization: Bearer ${SECRET}"`);
  expect(tokenCmd).not.toContain(`/mcp/${SECRET}`);
  const tokenConfig = JSON.parse(await dialog.getByLabel("Cursor, VS Code, Windsurf and others (settings file, token)", { exact: true }).inputValue());
  expect(tokenConfig.mcpServers.socialreins).toEqual({ type: "http", url: address, headers: { Authorization: `Bearer ${SECRET}` } });
  const tokenPrompt = await dialog.getByLabel("Prompt for your AI assistant (token)", { exact: true }).inputValue();
  expect(tokenPrompt).toContain(`Authorization: Bearer ${SECRET}`);
  expect(tokenPrompt).not.toContain(`/mcp/${SECRET}`);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
  // The new token is in the list.
  await expect(items(page).first()).toContainText("AI assistant");
});
