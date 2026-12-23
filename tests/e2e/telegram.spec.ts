import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Telegram: a channel or group connected with the team's own bot (a token and a chat, no sign-in page), and its
// limits in the composer.
type Role = "owner" | "admin" | "member";
const me = (role: Role) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
});
const alice = {
  id: "c1",
  provider: "bluesky",
  external_id: "did:plc:alice",
  handle: "alice.bsky.social",
  display_name: "Alice",
  avatar_url: null,
  token_expires_at: null,
  set_ids: ["d"],
  created_at: "2026-10-20T10:00:00Z",
};
// brain keeps a chat's handle with its @, and its title as the name. A chat has no picture.
const channel = { ...alice, id: "t1", provider: "telegram", external_id: "-1001234567890", handle: "@acme_news", display_name: "Acme News" };
const privateGroup = { ...channel, id: "t2", external_id: "-1009876543210", handle: null, display_name: "Acme Staff" };
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1", "t1"], account_count: 2, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
const older = [
  { provider: "bluesky", configured: true },
  { provider: "meta", configured: true },
  { provider: "pinterest", configured: false },
];
const providers = [...older, { provider: "telegram", configured: true }];

// `after`: what the list holds once it is loaded again (a connect reloads it).
async function signedIn(page: Page, role: Role, accounts: unknown[] = [alice], { after = accounts, listed = providers }: { after?: unknown[]; listed?: unknown[] } = {}) {
  const loads = { list: 0 };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role) }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: sets }));
  await page.route("**/v1/connections", (route) => {
    loads.list++;
    return route.fulfill({ json: loads.list === 1 ? accounts : after });
  });
  await page.route("**/v1/connections/providers", (route) => route.fulfill({ json: listed }));
  return loads;
}

const openTelegram = async (page: Page) => {
  await page.getByRole("button", { name: "Add account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Telegram" }).click();
};
const token = (page: Page) => page.getByLabel("Bot token");
const chat = (page: Page) => page.getByLabel("Channel or group");

test("connect Telegram asks for the bot token and the chat, says how to get them, and connects", { tag: "@cross-browser" }, async ({ page }) => {
  const loads = await signedIn(page, "owner", [alice], { after: [alice, channel] });
  const bodies: unknown[] = [];
  await page.route("**/v1/connections/telegram", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: channel });
  });
  await page.goto("/connections");
  await openTelegram(page);
  const dialog = page.getByRole("dialog", { name: "Connect Telegram" });
  await expect(dialog).toBeVisible();
  // The step's first field takes focus, and the token is never shown.
  await expect(token(page)).toBeFocused();
  await expect(token(page)).toHaveAttribute("type", "password");
  await expect(token(page)).toHaveAttribute("autocomplete", "off");
  await expect(dialog).toContainText("Make a bot with @BotFather in Telegram");
  await expect(dialog).toContainText("Add the bot to your channel as an administrator that can post messages.");
  await expect(dialog).toContainText("Then paste the token and the channel's @username or numeric id here.");
  await expect(dialog).toContainText("A private channel or group has no @username, so use its numeric id.");
  const link = dialog.getByRole("link", { name: "open @BotFather" });
  await expect(link).toHaveAttribute("href", "https://t.me/BotFather");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");

  await token(page).fill(" 123456:ABC-DEF ");
  await chat(page).fill(" @acme_news ");
  await page.getByRole("button", { name: "Connect Telegram" }).click();
  // The dialog closes, the page says what happened and shows the chat on its own tab, its handle with one @.
  await expect(page.getByText("Connected Acme News.")).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /^Telegram/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("Acme News");
  await expect(page.getByText(/^Telegram, @acme_news\./)).toBeVisible();
  expect(bodies).toEqual([{ bot_token: "123456:ABC-DEF", chat: "@acme_news" }]);
  expect(loads.list).toBe(2);
});

test("Back returns to the list of networks, on the Telegram tile", async ({ page }) => {
  await signedIn(page, "admin");
  await page.goto("/connections");
  await openTelegram(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("dialog", { name: "Add account" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Telegram" })).toBeFocused();
});

test("the Telegram form has no serious accessibility problem, with an error showing too", async ({ page }) => {
  await signedIn(page, "owner");
  await page.route("**/v1/connections/telegram", (route) => route.fulfill({ status: 422, json: { error: "chat_not_found" } }));
  await page.goto("/connections");
  await openTelegram(page);
  await token(page).fill("123456:ABC-DEF");
  await chat(page).fill("@acme_news");
  await page.getByRole("button", { name: "Connect Telegram" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  const results = await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ rule: v.id, elements: v.nodes.map((n) => n.html) }))).toEqual([]);
});

// Every refusal of POST /v1/connections/telegram, and what the dialog says for it. `field`: the box marked as wrong.
const refusals: { code: string; status: number; text: string; field?: "token" | "chat" }[] = [
  { code: "invalid_token", status: 422, field: "token", text: "Telegram didn't accept that bot token. Copy it again from @BotFather: it looks like 123456:ABC-DEF." },
  { code: "invalid_chat", status: 422, field: "chat", text: "That isn't a chat SocialReins can read. Use the channel's @username, its t.me link or its numeric id, for example -1001234567890." },
  { code: "chat_not_found", status: 422, field: "chat", text: "The bot can't see that chat. Add the bot to the channel or group first, then check the @username or numeric id." },
  { code: "chat_not_supported", status: 422, field: "chat", text: "That is a private chat with a person. Connect a channel or a group." },
  {
    code: "bot_cannot_post",
    status: 422,
    field: "chat",
    text: "The bot can't post there yet. In a channel, make it an administrator that can post messages. In a group, make it an administrator, or let members send messages, photos and videos.",
  },
  { code: "rate_limited", status: 429, text: "Too many connection attempts. Wait a while, then try again." },
  { code: "telegram_unreachable", status: 502, text: "Telegram couldn't be reached. Try again in a moment." },
  { code: "telegram_failed", status: 502, text: "Telegram didn't let SocialReins connect the chat. Try again in a moment." },
  { code: "forbidden", status: 403, text: "Only team owners and admins can connect or disconnect accounts." },
];

test("connect Telegram says what is wrong for every refusal, marks the field and keeps what was typed", async ({ page }) => {
  await signedIn(page, "owner");
  let n = 0;
  await page.route("**/v1/connections/telegram", (route) => {
    const r = refusals[n++];
    // After the last refusal: the team is at its plan's account limit.
    return r ? route.fulfill({ status: r.status, json: { error: r.code } }) : route.fulfill({ status: 402, json: { error: "plan_limit", limit: "accounts" } });
  });
  await page.goto("/connections");
  await openTelegram(page);
  await token(page).fill("123456:ABC-DEF");
  await chat(page).fill("@acme_news");
  const alert = page.getByRole("dialog").getByRole("alert");
  for (const r of refusals) {
    await page.getByRole("button", { name: "Connect Telegram" }).click();
    await expect(alert, r.code).toHaveText(r.text);
    if (r.field === "token") await expect(token(page), r.code).toHaveAttribute("aria-invalid", "true");
    else await expect(token(page), r.code).not.toHaveAttribute("aria-invalid");
    if (r.field === "chat") await expect(chat(page), r.code).toHaveAttribute("aria-invalid", "true");
    else await expect(chat(page), r.code).not.toHaveAttribute("aria-invalid");
  }
  await page.getByRole("button", { name: "Connect Telegram" }).click();
  await expect(alert).toContainText("Your plan's account limit is reached.");
  await expect(alert.getByRole("link", { name: "Upgrade" })).toBeVisible();
  // Nothing typed was lost, so only what was wrong needs fixing.
  await expect(token(page)).toHaveValue("123456:ABC-DEF");
  await expect(chat(page)).toHaveValue("@acme_news");
  expect(n).toBe(refusals.length + 1);
});

test("a Telegram chat that needs reconnecting opens the same form with its chat filled in", async ({ page }) => {
  const flagged = { ...channel, reconnect: true };
  await signedIn(page, "owner", [alice, flagged], { after: [alice, channel] });
  const bodies: unknown[] = [];
  await page.route("**/v1/connections/telegram", (route) => {
    bodies.push(route.request().postDataJSON());
    // 200: the team already had the chat, so its token was replaced.
    return route.fulfill({ status: 200, json: channel });
  });
  await page.goto("/connections");
  await page.getByRole("tab", { name: /^Telegram/ }).click();
  await expect(page.getByRole("tabpanel").getByText("Reconnect needed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Settings for Acme News" }).click();
  const settings = page.getByRole("dialog", { name: "Settings for Acme News" });
  await expect(settings).toContainText("Telegram no longer lets the bot post to this chat");
  // No sign-in page to go to: a button, not a link to Telegram.
  await expect(settings.getByRole("link", { name: /^Reconnect/ })).toHaveCount(0);
  await settings.getByRole("button", { name: "Reconnect Acme News" }).click();
  const form = page.getByRole("dialog", { name: "Connect Telegram" });
  await expect(form).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(chat(page)).toHaveValue("@acme_news");
  await expect(token(page)).toBeFocused();
  await token(page).fill("123456:NEW-TOKEN");
  await page.getByRole("button", { name: "Connect Telegram" }).click();
  await expect(page.getByText("Updated the bot token for Acme News.")).toBeFocused();
  await expect(page.getByText("Reconnect needed", { exact: true })).toHaveCount(0);
  expect(bodies).toEqual([{ bot_token: "123456:NEW-TOKEN", chat: "@acme_news" }]);
});

test("a Reconnect link for a private Telegram chat opens the form with its numeric id", async ({ page }) => {
  await signedIn(page, "admin", [alice, { ...privateGroup, status: "reconnect" }]);
  await page.goto("/connections?reconnect=t2");
  await expect(page.getByRole("dialog", { name: "Connect Telegram" })).toBeVisible();
  await expect(chat(page)).toHaveValue("-1009876543210");
  await expect(token(page)).toBeFocused();
  // The flag is gone from the address, so a reload does not open the form again.
  await expect(page).toHaveURL("/t/acme22/connections");
  // An account of another network is not connected this way.
  await page.goto("/connections?reconnect=c1");
  await expect(page.getByText("Alice", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Home's reconnect notice sends a Telegram chat to its form", async ({ page }) => {
  await signedIn(page, "owner", [alice, { ...channel, reconnect: true }]);
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/home");
  const link = page.getByRole("link", { name: "Reconnect Acme News" });
  await expect(link).toHaveAttribute("href", "/t/acme22/connections?reconnect=t1");
  await link.click();
  await expect(page.getByRole("dialog", { name: "Connect Telegram" })).toBeVisible();
  await expect(chat(page)).toHaveValue("@acme_news");
});

test("Telegram is not offered when brain does not list it", async ({ page }) => {
  await signedIn(page, "owner", [alice], { listed: older });
  await page.goto("/connections");
  await page.getByRole("button", { name: "Add account" }).click();
  const dialog = page.getByRole("dialog", { name: "Add account" });
  await expect(dialog.getByRole("button", { name: "Bluesky" })).toBeVisible();
  // Another network without an app on this server is still listed, as not set up. Telegram is not listed at all.
  await expect(dialog.getByRole("listitem").filter({ hasText: "Pinterest" })).toContainText("Coming soon");
  await expect(dialog.getByText("Telegram")).toHaveCount(0);
});

test("a member cannot connect or reconnect Telegram", async ({ page }) => {
  await signedIn(page, "member", [alice, { ...channel, reconnect: true }]);
  let posted = false;
  await page.route("**/v1/connections/telegram", (route) => {
    posted = true;
    return route.fulfill({ status: 403, json: { error: "forbidden" } });
  });
  await page.goto("/connections?reconnect=t1");
  await expect(page.getByText("Only team owners and admins can connect or disconnect accounts.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add account" })).toHaveCount(0);
  // The Reconnect address opens nothing for a member.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: /^Telegram/ }).click();
  await page.getByRole("button", { name: "Settings for Acme News" }).click();
  const settings = page.getByRole("dialog");
  await expect(settings.getByText("Ask a team owner or admin to reconnect it.")).toBeVisible();
  await expect(settings.getByRole("button", { name: /^Reconnect/ })).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Disconnect" })).toHaveCount(0);
  expect(posted).toBe(false);
});

test("disconnecting a Telegram chat says its bot token is forgotten", async ({ page }) => {
  await signedIn(page, "owner", [alice, channel]);
  await page.goto("/connections");
  await page.getByRole("tab", { name: /^Telegram/ }).click();
  await page.getByRole("button", { name: "Settings for Acme News" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Disconnect Acme News? SocialReins will forget its stored bot token.")).toBeVisible();
});

// The composer.
const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  social_set_id: "d",
  platform: "telegram",
  body: `Body of ${id}`,
  media: [] as string[],
  thread: [],
  status: "draft",
  scheduled_at: null as string | null,
  published_at: null as string | null,
  error: null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [] as Record<string, unknown>[],
  lists: [],
  group_id: null,
  ...extra,
});
const target = (extra: Record<string, unknown> = {}) => ({
  id: "tg1",
  social_account_id: "t1",
  status: "published",
  remote_id: "42",
  remote_url: "https://t.me/acme_news/42",
  error: null,
  published_at: "2026-11-03T08:00:00Z",
  parts: [],
  ...extra,
});

test("a Telegram post takes 4096 characters, an emoji counting 2, and no thread, first comment or cover", async ({ page }) => {
  await signedIn(page, "owner", [channel]);
  let sent: Record<string, unknown> | undefined;
  await page.route("**/v1/posts", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: post("p1", sent) });
  });
  await page.goto("/posts/new");
  const body = page.getByLabel("Post", { exact: true });
  await body.fill("a".repeat(4097));
  await expect(page.getByRole("alert").filter({ hasText: "1 over Telegram's limit of 4,096" })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Telegram takes at most 4,096 characters, where an emoji counts as 2." })).toBeVisible();
  expect(sent).toBeUndefined();
  // The controls Telegram has no use for are not there.
  await expect(page.getByRole("button", { name: "Add to thread" })).toHaveCount(0);
  await expect(page.getByLabel("First comment", { exact: true })).toHaveCount(0);
  await body.fill("\u{1F600}");
  await expect(page.getByText("Telegram 2/4,096")).toBeVisible();
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/pic.jpg");
  // Alt text is offered for every post, as on the other networks without one, and the hint names who gets it: not Telegram.
  await expect(page.getByText("Add alt text to each image below: Bluesky, Threads, Instagram, LinkedIn, X, Pinterest, Mastodon get it with the post.", { exact: false })).toBeAttached();
  await expect(page.getByLabel("Cover image link")).toHaveCount(0);
  await page.getByLabel("About images").click();
  await expect(page.getByText("Telegram takes up to 10 JPEG, PNG or WebP images and MP4 videos, in any mix.")).toBeVisible();
  await expect(page.getByText(/a video up to 50 MB on Telegram/)).toBeVisible();
  await page.keyboard.press("Escape");
  await body.fill("a".repeat(4096));
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL("/t/acme22/posts/p1");
  expect(sent).toMatchObject({ platform: "telegram", body: "a".repeat(4096), media: ["https://example.com/pic.jpg"] });
});

test("with media, a Telegram text over a caption's 1,024 characters is said to go out as a reply", async ({ page }) => {
  await signedIn(page, "owner", [channel]);
  await page.goto("/posts/new");
  const note = page.getByText("On Telegram a caption takes 1,024 characters. This text is longer, so it goes out as its own message, a reply under the photos or videos.");
  const body = page.getByLabel("Post", { exact: true });
  // Without media a long text is just the message.
  await body.fill("a".repeat(1025));
  await expect(page.getByText("Telegram 1,025/4,096")).toBeVisible();
  await expect(note).toHaveCount(0);
  await page.getByRole("button", { name: "Add image" }).click();
  await page.getByLabel("Image 1 link").fill("https://example.com/clip.mp4");
  await expect(note).toBeVisible();
  await body.fill("a".repeat(1024));
  await expect(note).toHaveCount(0);
  // A file type Telegram does not take is said before saving.
  await page.getByLabel("Video 1 link").fill("https://example.com/moving.gif");
  await expect(page.getByRole("listitem").filter({ hasText: /^Telegram takes JPEG, PNG or WebP images or MP4 videos\.$/ })).toBeVisible();
});

test("the Telegram tab of a post for two networks has its own note, and the thread goes to Bluesky only", async ({ page }) => {
  await signedIn(page, "owner", [alice, channel]);
  await page.goto("/posts/new");
  const to = page.getByRole("group", { name: "Post to" });
  await expect(to.getByRole("checkbox", { name: /Telegram/ })).toBeChecked();
  await page.getByLabel("Post", { exact: true }).fill("a".repeat(301));
  // Each network counts against its own limit.
  await expect(page.getByRole("alert").filter({ hasText: "1 over Bluesky's limit of 300" })).toBeVisible();
  await expect(page.getByText("Telegram 301/4,096")).toBeVisible();
  await expect(page.getByText(/Telegram can't post threads, so it gets only the first post\./)).toBeAttached();
});

test("a published Telegram post links to its message, and one in a private chat shows no link", async ({ page }) => {
  await signedIn(page, "owner", [channel, privateGroup]);
  const published = (id: string, t: Record<string, unknown>) => post(id, { status: "published", scheduled_at: "2026-11-03T08:00:00Z", published_at: "2026-11-03T08:00:00Z", targets: [target(t)] });
  await page.route("**/v1/posts/p1", (route) => route.fulfill({ json: published("p1", {}) }));
  await page.route("**/v1/posts/p2", (route) => route.fulfill({ json: published("p2", { social_account_id: "t2", remote_url: null }) }));
  await page.goto("/posts/p1");
  await expect(page.getByRole("link", { name: /View on Telegram/ }).first()).toHaveAttribute("href", "https://t.me/acme_news/42");
  await page.goto("/posts/p2");
  await expect(page.getByText("Acme Staff").first()).toBeVisible();
  await expect(page.getByText("Published", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Telegram/ })).toHaveCount(0);
  await expect(page.locator('a[href=""], a:not([href])')).toHaveCount(0);
});

test("a Telegram take down that Telegram refuses shows its reason", async ({ page }) => {
  await signedIn(page, "owner", [channel]);
  const published = post("p3", { status: "published", scheduled_at: "2026-11-03T08:00:00Z", published_at: "2026-11-03T08:00:00Z", targets: [target()] });
  const reason = "Telegram: Bad Request: message can't be deleted. A bot can delete a message only for 48 hours after it was sent.";
  await page.route("**/v1/posts/p3", (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: published }) : route.fulfill({ status: 422, json: { error: "takedown_failed", message: reason } }),
  );
  await page.goto("/posts/p3");
  await page.getByLabel("Actions", { exact: true }).click();
  await page.getByRole("button", { name: "Take down" }).click();
  await page.getByRole("button", { name: "Yes, take it down" }).click();
  await expect(page.getByRole("alert").filter({ hasText: reason })).toBeVisible();
  // The post stays as it is.
  await expect(page.getByText("Take down", { exact: true })).toBeAttached();
});

test("the guide says how to connect Telegram", async ({ page }) => {
  await page.goto("/docs/cloud/use");
  const article = page.getByRole("article");
  await expect(article.getByRole("navigation", { name: "How to" }).locator('a[href="#telegram"]')).toBeVisible();
  await expect(article.getByRole("heading", { name: "Connect a Telegram channel or group" })).toBeVisible();
  await expect(article).toContainText("make a bot with @BotFather and copy its token");
  await expect(article).toContainText("Add the bot to your channel as an administrator that can post messages.");
  await expect(article).toContainText("a text over 1,024 characters goes out as its own message");
});

test("the public pages have no Telegram page or link yet; only the landing page names it", async ({ page }) => {
  await page.goto("/socials");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Telegram")).toHaveCount(0);
  // The landing page names it beside the other networks, as text: there is no page of its own to open.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Telegram/ })).toHaveCount(0);
  await page.goto("/tools/character-counter");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Telegram")).toHaveCount(0);
});
