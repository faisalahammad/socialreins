import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

type Role = "owner" | "admin" | "member";
const me = (role: Role, admin = false) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
  is_admin: admin,
});
type Key = { provider: string; base_url: string | null; model: string | null; last4: string; updated_at: string };

// A small in-memory brain for the AI settings and the team key: what each PUT sends is kept, and a saved key makes the source "own", as brain does.
async function brain(page: Page, role: Role, opts: { reauth?: boolean; examples?: number; admin?: boolean; noOurs?: boolean } = {}) {
  const state = {
    settings: {
      source: "off",
      tone: null as string | null,
      features: { comment_replies: { mode: "off", skip_handled: true } },
      ours_available: !opts.noOurs,
      metered: false,
      usage: null as { used: number; cap: number } | null,
      key: null as Key | null,
      auto_automation: null as number | null,
      learn: true,
      voice: null as string | null,
      examples: opts.examples ?? 0,
    },
    puts: [] as unknown[],
    voices: 0,
    keys: [] as unknown[],
    tests: 0,
  };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role, opts.admin) }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/team\/ai$/, (route) => {
    const req = route.request();
    if (req.method() === "PUT") {
      const body = req.postDataJSON();
      state.puts.push(body);
      const s = state.settings;
      if (body.source === "own" && !s.key) return route.fulfill({ status: 422, json: { error: "no_ai_key" } });
      Object.assign(s, { source: body.source, tone: body.tone || null, features: body.features, learn: body.learn, voice: body.voice || null });
      s.usage = body.source === "ours" ? { used: 12, cap: 200 } : null;
      s.auto_automation = body.features.comment_replies.mode === "auto" ? 7 : null;
    }
    const { key, ...rest } = state.settings;
    return route.fulfill({ json: { ...rest, key: role === "member" ? null : key } });
  });
  await page.route(/\/v1\/team\/ai-key$/, (route) => {
    const req = route.request();
    if (req.method() === "DELETE") {
      state.settings.key = null;
      return route.fulfill({ status: 204 });
    }
    const body = req.postDataJSON();
    state.keys.push(body);
    if (opts.reauth) return route.fulfill({ status: 403, json: { error: "reauth_required" } });
    if (body.base_url?.startsWith("http:")) return route.fulfill({ status: 422, json: { error: "invalid_base_url" } });
    const key = { provider: body.provider, base_url: body.base_url ?? null, model: body.model ?? null, last4: body.key.slice(-4), updated_at: "2026-11-30T10:00:00Z" };
    state.settings.key = key;
    state.settings.source = "own";
    return route.fulfill({ json: key });
  });
  await page.route(/\/v1\/team\/ai\/voice$/, (route) => {
    state.voices += 1;
    return route.fulfill({ json: { voice: "Warm and brief, plain words." } });
  });
  await page.route(/\/v1\/team\/ai-key\/test$/, (route) => {
    state.tests += 1;
    return route.fulfill({ json: { ok: true, status: null, model: state.settings.key?.model ?? "claude-haiku-5-5" } });
  });
  return state;
}

test("AI starts off, and turning on SocialReins AI with suggestions shows the allowance", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/ai");
  await expect(page.getByRole("heading", { name: "AI", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: /^Off/ }).first()).toBeChecked();
  // No features while AI is off.
  await expect(page.getByRole("group", { name: "Comment replies" })).toHaveCount(0);

  await page.getByRole("radio", { name: /SocialReins AI/ }).check();
  await page.getByLabel("Tone").fill("Playful and short");
  await page.getByRole("radio", { name: /Suggestions only/ }).check();
  await expect(page.getByRole("checkbox", { name: /Skip comments/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved the AI settings.");
  expect(state.puts).toEqual([{ source: "ours", tone: "Playful and short", features: { comment_replies: { mode: "suggest", skip_handled: true, emojis: true } }, learn: true, voice: "" }]);
  await expect(page.getByText("Credits: 12 of 200 used, 188 left in the last 24 hours.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("radio", { name: /SocialReins AI/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Suggestions only/ })).toBeChecked();
  await expect(page.getByLabel("Tone")).toHaveValue("Playful and short");
});

test("AI replies use emojis by default once replies are on, and a team can switch that off", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/ai");
  await page.getByRole("radio", { name: /SocialReins AI/ }).check();
  const emojis = page.getByRole("checkbox", { name: /Use emojis where they fit/ });
  // Nothing to say about emojis while comment replies are off.
  await expect(emojis).toHaveCount(0);
  await page.getByRole("radio", { name: /Suggestions only/ }).check();
  await expect(emojis).toBeChecked();
  await emojis.uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved the AI settings.");
  expect(state.puts.at(-1)).toMatchObject({ features: { comment_replies: { mode: "suggest", emojis: false } } });
});

test("learning is on by default, the voice is drafted from the team's replies and saved, and off keeps nothing", async ({ page }) => {
  const state = await brain(page, "owner", { examples: 4 });
  await page.goto("/ai");
  await page.getByRole("radio", { name: /SocialReins AI/ }).check();
  const learn = page.getByRole("checkbox", { name: /Learn from our replies/ });
  await expect(learn).toBeChecked();
  await expect(page.getByText("4 replies kept to learn from.")).toBeVisible();
  // The draft only fills the box; Save stores it.
  await page.getByRole("button", { name: "Write from our replies" }).click();
  await expect(page.getByLabel("Voice")).toHaveValue("Warm and brief, plain words.");
  expect(state.voices).toBe(1);
  expect(state.puts).toEqual([]);
  await page.getByLabel("Voice").fill("Warm and brief.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved the AI settings.");
  expect(state.puts.at(-1)).toMatchObject({ learn: true, voice: "Warm and brief." });
  // Off: the voice can't be written or edited, and the save says so.
  await learn.uncheck();
  await expect(page.getByLabel("Voice")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Write from our replies" })).toBeDisabled();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved the AI settings.");
  expect(state.puts.at(-1)).toMatchObject({ learn: false });
});

test("the voice needs 3 kept replies before AI can draft it", async ({ page }) => {
  await brain(page, "owner", { examples: 2 });
  await page.goto("/ai");
  await page.getByRole("radio", { name: /SocialReins AI/ }).check();
  await expect(page.getByText("2 replies kept to learn from.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Write from our replies" })).toBeDisabled();
  await expect(page.getByText("Needs at least 3 kept replies.")).toBeVisible();
});

test("automatic replies skip handled comments by default and link to their automation", async ({ page }) => {
  const state = await brain(page, "admin");
  await page.goto("/ai");
  await page.getByRole("radio", { name: /SocialReins AI/ }).check();
  await page.getByRole("radio", { name: /Reply automatically/ }).check();
  const skip = page.getByRole("checkbox", { name: /Skip comments an automation already handled/ });
  await expect(skip).toBeChecked();
  await skip.uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved the AI settings.");
  expect(state.puts.at(-1)).toMatchObject({ features: { comment_replies: { mode: "auto", skip_handled: false } } });
  await expect(page.getByRole("link", { name: "AI comment replies" })).toHaveAttribute("href", "/t/acme22/automations/7");
});

test("a site admin on a server with no AI key is sent to the admin console", async ({ page }) => {
  await brain(page, "owner", { admin: true, noOurs: true });
  await page.goto("/ai");
  const ours = page.getByRole("radio", { name: /SocialReins AI/ });
  await expect(ours).toBeDisabled();
  await expect(page.getByText("AI is not set up on this server.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add an AI key in the admin console" })).toHaveAttribute("href", "/admin/settings/ai");
});

test("anyone else on a server with no AI key is told to ask the administrator", async ({ page }) => {
  await brain(page, "owner", { noOurs: true });
  await page.goto("/ai");
  await expect(page.getByRole("radio", { name: /SocialReins AI/ })).toBeDisabled();
  await expect(page.getByText("Ask the administrator of this server to set up AI.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add an AI key in the admin console" })).toHaveCount(0);
});

test("an own compatible key is saved without echoing it, tested and removed", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/ai");
  const keys = page.getByRole("region", { name: "Your own key" });
  await expect(keys.getByText("No key saved.")).toBeVisible();
  await expect(keys.getByLabel("API key")).toHaveAttribute("type", "password");
  // Picking it before a key is saved says what brain says.
  await page.getByRole("radio", { name: /Your own key/ }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Save a key first, then pick Your own key.")).toHaveRole("alert");

  await keys.getByLabel("API type").selectOption("openai");
  await keys.getByLabel("Base URL").fill("http://insecure.example/v1");
  await keys.getByLabel("Model").fill("llama-x");
  await keys.getByLabel("API key").fill("gsk_secret_9876");
  await keys.getByRole("button", { name: "Save key" }).click();
  await expect(keys.getByRole("alert")).toContainText("must start with https://");
  await keys.getByLabel("Base URL").fill("https://api.groq.com/openai/v1");
  await keys.getByRole("button", { name: "Save key" }).click();
  await expect(keys.getByText("Saved: OpenAI-compatible key ending in 9876 at https://api.groq.com/openai/v1, model llama-x.")).toBeVisible();
  expect(state.keys.at(-1)).toEqual({ provider: "openai", key: "gsk_secret_9876", base_url: "https://api.groq.com/openai/v1", model: "llama-x" });
  await expect(keys.getByLabel("API key")).toHaveValue("");
  await expect(page.locator("body")).not.toContainText("gsk_secret");
  // Saving the key made it the source.
  await expect(page.getByRole("radio", { name: /Your own key/ })).toBeChecked();

  await keys.getByRole("button", { name: "Test" }).click();
  await expect(keys.getByRole("status")).toHaveText("It works: llama-x answered.");
  expect(state.tests).toBe(1);
  await keys.getByRole("button", { name: "Remove key" }).click();
  await expect(keys.getByText("No key saved.")).toBeVisible();
  await expect(keys.getByRole("button", { name: "Test" })).toHaveCount(0);
});

test("an old sign-in gets a plain message when saving a key", async ({ page }) => {
  await brain(page, "owner", { reauth: true });
  await page.goto("/ai");
  const keys = page.getByRole("region", { name: "Your own key" });
  await keys.getByLabel("API key").fill("sk-ant-abcd1234abcd1234");
  await keys.getByRole("button", { name: "Save key" }).click();
  // brain wants a fresh sign-in: the Confirm it's you dialog asks, and closing it changes nothing.
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Use passkey" })).toBeVisible();
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmYou).toHaveCount(0);
  await expect(keys.getByRole("alert")).toContainText("You did not confirm it is you");
});

test("a member reads the settings and gets no form or key", async ({ page }) => {
  const state = await brain(page, "member");
  state.settings.source = "ours";
  state.settings.features.comment_replies.mode = "suggest";
  state.settings.usage = { used: 3, cap: 200 };
  await page.goto("/ai");
  await expect(page.getByText("SocialReins AI.")).toBeVisible();
  await expect(page.getByText("3 of 200 used, 197 left in the last 24 hours.")).toBeVisible();
  await expect(page.getByText("Suggestions only")).toBeVisible();
  await expect(page.getByText("Only team owners and admins can change AI settings.")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Your own key" })).toHaveCount(0);
});

test("the AI page has no serious accessibility problems with every section open", async ({ page }) => {
  await brain(page, "owner");
  await page.goto("/ai");
  await page.getByRole("radio", { name: /SocialReins AI/ }).check();
  await page.getByRole("radio", { name: /Reply automatically/ }).check();
  await expect(page.getByRole("checkbox", { name: /Skip comments/ })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});
