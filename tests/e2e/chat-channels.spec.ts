import { expect, test, type Page } from "@playwright/test";

type Role = "owner" | "admin" | "member";
const me = (role: Role) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
});
type Channel = { id: string; kind: string; name: string; host: string; last4: string; events: string[]; snippets: boolean; needs_reconnect: boolean; created_at: string };
const SECRET_URL = "https://hooks.slack.com/services/T000/B000/abcdWXYZ";

// A small in-memory brain for the team's chat channels, so reloads see each change.
async function brain(page: Page, role: Role, channels: Channel[] = []) {
  const state = {
    channels,
    bodies: [] as Record<string, unknown>[],
    reauth: false,
    refuse: false,
    test: { status: 200 as number | null, error: null as string | null },
  };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role) }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/team\/chat-channels(\/.*)?$/, (route) => {
    const req = route.request();
    if (role === "member") return route.fulfill({ status: 403, json: { error: "forbidden" } });
    const id = /chat-channels\/([^/]+)/.exec(req.url())?.[1];
    if (id && req.url().endsWith("/test")) return route.fulfill({ json: state.test });
    if (req.method() === "DELETE") {
      state.channels = state.channels.filter((c) => c.id !== id);
      return route.fulfill({ status: 204 });
    }
    if (req.method() === "PATCH") {
      const patch = req.postDataJSON();
      state.bodies.push(patch);
      state.channels = state.channels.map((c) => (c.id === id ? { ...c, ...patch } : c));
      return route.fulfill({ json: state.channels.find((c) => c.id === id) });
    }
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      state.bodies.push(body);
      if (state.reauth) return route.fulfill({ status: 403, json: { error: "reauth_required" } });
      if (state.refuse) return route.fulfill({ status: 422, json: { error: "channel_unreachable" } });
      // Brain never answers the URL: only its host and the end.
      const made = { id: `ch${state.channels.length + 1}`, kind: body.kind, name: body.name, host: new URL(body.url).host, last4: body.url.slice(-4), events: body.events, snippets: body.snippets, needs_reconnect: false, created_at: "2026-12-02T10:00:00Z" };
      state.channels = [...state.channels, made];
      return route.fulfill({ status: 201, json: made });
    }
    return route.fulfill({ json: state.channels });
  });
  return state;
}
const slack: Channel = { id: "ch1", kind: "slack", name: "#social-alerts", host: "hooks.slack.com", last4: "WXYZ", events: ["post_failed", "inbox_digest"], snippets: false, needs_reconnect: false, created_at: "2026-12-01T10:00:00Z" };
const region = (page: Page, name: string) => page.getByRole("region", { name });

test("add asks in a dialog, shows only the end of the URL and never the URL", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/team/chat");
  await expect(page.getByText("No channel yet.")).toBeVisible();
  // The tab is one topic: the form is a dialog, not on the page.
  await expect(page.getByLabel("Incoming webhook URL")).toHaveCount(0);
  await page.getByRole("button", { name: "Add channel" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add channel" });
  await dialog.getByLabel("Discord").check();
  await dialog.getByLabel("Name").fill("#alerts");
  await dialog.getByLabel("Incoming webhook URL").fill("https://discord.com/api/webhooks/123/tokenAB12");
  await dialog.getByLabel("A post was published").check();
  await dialog.getByRole("button", { name: "Connect and send test" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.bodies[0]).toEqual({
    kind: "discord",
    name: "#alerts",
    url: "https://discord.com/api/webhooks/123/tokenAB12",
    events: ["post_failed", "account_reconnect", "approval_requested", "approval_decided", "review_answered", "inbox_digest", "post_published"],
    snippets: false,
  });
  const card = region(page, "#alerts");
  await expect(card).toContainText("Discord");
  await expect(card).toContainText("discord.com/…AB12");
  await expect(page.getByText("tokenAB12")).toHaveCount(0);
  await expect(page.getByText('Connected Discord. A "SocialReins connected" message was sent to it.')).toBeFocused();
  await page.reload();
  await expect(region(page, "#alerts")).toContainText("discord.com/…AB12");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("tokenAB12");
});

test("a Telegram chat is added with a bot token and a link to a message in the chat", async ({ page }) => {
  const state = await brain(page, "owner");
  await page.goto("/team/chat");
  await page.getByRole("button", { name: "Add channel" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add channel" });
  await dialog.getByLabel("Telegram").check();
  await expect(dialog.getByLabel("Incoming webhook URL")).toHaveCount(0);
  await dialog.getByLabel("Name").fill("Team chat");
  await dialog.getByLabel("Bot token").fill(" 123456:fake-token ");
  await dialog.getByLabel("Chat", { exact: true }).fill("https://t.me/c/1234567890/12");
  await dialog.getByRole("button", { name: "Connect and send test" }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.bodies[0]).toMatchObject({ kind: "telegram", name: "Team chat", url: "https://api.telegram.org/bot123456:fake-token/sendMessage?chat_id=-1001234567890" });
  await expect(region(page, "Team chat")).toContainText("Telegram");
});

test("a refused test message keeps the dialog open with the reason", async ({ page }) => {
  const state = await brain(page, "admin");
  state.refuse = true;
  await page.goto("/team/chat");
  await page.getByRole("button", { name: "Add channel" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add channel" });
  await dialog.getByLabel("Name").fill("#alerts");
  await dialog.getByLabel("Incoming webhook URL").fill(SECRET_URL);
  await dialog.getByRole("button", { name: "Connect and send test" }).click();
  await expect(dialog.getByRole("alert")).toContainText("did not take the test message");
  await expect(dialog.getByLabel("Incoming webhook URL")).toHaveAttribute("aria-invalid", "true");
  state.refuse = false;
  await dialog.getByRole("button", { name: "Connect and send test" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(region(page, "#alerts")).toBeVisible();
});

// The boxes follow brain's answer, so they are clicked and then read, not checked.
test("event checkboxes save at once", async ({ page }) => {
  const state = await brain(page, "owner", [slack]);
  await page.goto("/team/chat");
  const card = region(page, "#social-alerts");
  await expect(card.getByLabel("A post failed")).toBeChecked();
  await expect(card.getByLabel("A post was published")).not.toBeChecked();
  await card.getByLabel("A post was published").click();
  await expect(card.getByLabel("A post was published")).toBeChecked();
  expect(state.bodies[0]).toEqual({ events: ["post_failed", "inbox_digest", "post_published"] });
  await card.getByLabel("A post failed").click();
  await expect(card.getByLabel("A post failed")).not.toBeChecked();
  expect(state.bodies[1]).toEqual({ events: ["inbox_digest", "post_published"] });
  await card.getByLabel("Include a short snippet").click();
  await expect(card.getByLabel("Include a short snippet")).toBeChecked();
  expect(state.bodies[2]).toEqual({ snippets: true });
  await page.reload();
  await expect(region(page, "#social-alerts").getByLabel("A post was published")).toBeChecked();
});

test("send test says what the platform answered", async ({ page }) => {
  const state = await brain(page, "owner", [slack]);
  await page.goto("/team/chat");
  await page.getByRole("button", { name: "Send test to #social-alerts" }).click();
  await expect(page.getByText("The channel answered 200. Test message sent.")).toBeFocused();
  state.test = { status: null, error: "timeout" };
  await page.getByRole("button", { name: "Send test to #social-alerts" }).click();
  await expect(page.getByText("Test not delivered: it didn't answer within 10 seconds.")).toBeVisible();
});

test("remove asks first", async ({ page }) => {
  const state = await brain(page, "owner", [slack]);
  await page.goto("/team/chat");
  const remove = page.getByRole("button", { name: "Remove #social-alerts" });
  await remove.click();
  const yes = page.getByRole("dialog", { name: "Remove channel" }).getByRole("button", { name: "Yes, remove" });
  await expect(yes).toBeFocused();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(remove).toBeFocused();
  expect(state.channels).toHaveLength(1);
  await remove.click();
  await yes.click();
  await expect(page.getByText("Removed #social-alerts. Nothing more will be sent to it.")).toBeFocused();
  await expect(page.getByText("No channel yet.")).toBeVisible();
  expect(state.channels).toHaveLength(0);
});

test("five channels is the most, and a member sees nothing to manage", async ({ page }) => {
  await brain(
    page,
    "owner",
    [1, 2, 3, 4, 5].map((n) => ({ ...slack, id: `ch${n}`, name: `#c${n}` })),
  );
  await page.goto("/team/chat");
  await expect(region(page, "#c5")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add channel" })).toHaveCount(0);
});

test("a member is told only owners and admins can manage it", async ({ page }) => {
  let read = false;
  await brain(page, "member");
  await page.route(/\/v1\/team\/chat-channels$/, (route) => {
    read = true;
    return route.fallback();
  });
  await page.goto("/team/chat");
  await expect(page.getByText("Only team owners and admins can manage chat alerts.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Chat alerts" })).toHaveCount(0);
  expect(read).toBe(false);
});

test("a channel the platform dropped says it needs reconnecting, and a test that works clears it", async ({ page }) => {
  const state = await brain(page, "owner", [{ ...slack, needs_reconnect: true }]);
  await page.goto("/team/chat");
  const card = region(page, "#social-alerts");
  await expect(card.getByRole("alert")).toContainText("Channel needs reconnecting");
  await card.getByRole("button", { name: "Send test to #social-alerts" }).click();
  await expect(page.getByText("The channel answered 200. Test message sent.")).toBeVisible();
  await expect(card.getByText("Channel needs reconnecting")).toHaveCount(0);
  state.test = { status: 404, error: null };
  await card.getByRole("button", { name: "Send test to #social-alerts" }).click();
  await expect(card.getByRole("alert").filter({ hasText: "Channel needs reconnecting" })).toBeVisible();
});
