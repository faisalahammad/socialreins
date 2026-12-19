import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// axe-core on the public and sign-in surfaces, at the desktop width the site is designed at, and on the
// signed-in app at 390 with the system theme on dark. The whole file takes a few seconds: one browser, one page
// per address, no server of its own beyond Playwright's.
//
// A page fails on a serious or critical violation. Moderate and minor rules are reported by axe but do not
// fail the run, since those are judgement calls a person makes at review time.

// A team's public wall: the quotes it published, read in the browser like a public post page.
const wall = {
  team: "Acme Co.",
  items: [
    { text: "Best shop I know, and the packaging is lovely.", author_name: "Fan One", author_handle: "fan.test", platform: "bluesky", published_at: "2026-11-28T10:00:00Z" },
    { text: "They answered in minutes.", author_name: null, author_handle: "quick.fan", platform: "x", published_at: "2026-11-27T10:00:00Z" },
  ],
};

// The pages the marketing site and the sign-in flow are made of. Each is scanned as a signed-out visitor sees it.
// They stay light in a dark browser: app/globals.css scopes the dark theme to the app shell (.app-root and
// .admin-root), so these pages draw the same markup in either theme and a second scan would read itself.
const pages: [string, string][] = [
  ["landing", "/"],
  ["pricing", "/pricing"],
  ["features", "/features"],
  ["features inboxes", "/features/inboxes"],
  ["guides", "/guides"],
  ["guide article", "/guides/schedule-post-to-several-networks"],
  ["compare", "/compare"],
  ["compare buffer", "/compare/buffer"],
  ["tools", "/tools"],
  ["character counter", "/tools/character-counter"],
  ["thread splitter", "/tools/thread-splitter"],
  ["character limits", "/tools/character-limits"],
  ["x counter", "/tools/x-character-counter"],
  ["docs", "/docs"],
  ["docs self-hosted", "/docs/self-hosted"],
  ["docs comments", "/docs/self-hosted/comments"],
  ["docs cloud comments", "/docs/cloud/comments"],
  ["docs cloud inbox", "/docs/cloud/inbox"],
  ["docs self-hosted inbox", "/docs/self-hosted/inbox"],
  ["docs self-hosted networks", "/docs/self-hosted/networks"],
  ["docs self-hosted operate", "/docs/self-hosted/operate"],
  ["docs cloud networks", "/docs/cloud/networks"],
  ["wall", "/wall/acme"],
  ["login", "/login"],
  ["login with an email link", "/login/email"],
  ["contact", "/contact"],
  ["status", "/status"],
  ["app status", "/app-status"],
];

// The rules a page keeps on purpose, with the reason. Nothing belongs here without a written trade-off, and
// the rule is how a reader tells a kept problem from a missed one. Empty: every finding axe raised is fixed.
const allowlist: Record<string, string> = {};

// brain is not running under the e2e server, so every call these pages make is answered here. Turnstile is off
// (no site key): its own widget is Cloudflare's markup, not this app's, and nothing about it is ours to fix.
async function signedOut(page: Page) {
  await page.route("**/auth/me", (r) => r.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.route("**/auth/providers", (r) => r.fulfill({ json: { google: true, turnstile_site_key: null } }));
  await page.route(/\/v1\//, (r) => r.fulfill({ json: {} }));
  // Registered last, so it answers before the catch-all above: the wall's own route is the one thing on these
  // pages that is read in the browser rather than at build time.
  await page.route("**/v1/public/testimonials/*", (r) => r.fulfill({ json: wall }));
}

// A readable report: the rule, what it means, and every element axe pointed at.
async function seriousViolations(page: Page, kept: Record<string, string> = allowlist) {
  // The root layout streams metadata when it reads headers, so the <title> can arrive after the page's heading
  // is visible. Waiting for it keeps a scan from catching that window and reporting a missing title.
  await expect.poll(() => page.title(), { timeout: 5_000 }).not.toBe("");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return results.violations
    .filter((v) => (v.impact === "serious" || v.impact === "critical") && !Object.hasOwn(kept, v.id))
    .map((v) => ({
      rule: v.id,
      what: v.help,
      elements: v.nodes.map((n) => ({ target: n.target.join(" "), html: n.html, why: n.failureSummary?.replace(/\s+/g, " ") })),
    }));
}

// What proves the page has hydrated and settled: a control the browser renders after its own calls come back.
// Without it a scan would run on the server's HTML and miss the buttons hydration adds.
const settled: Record<string, (page: Page) => Promise<void>> = {
  "/login": async (page) => {
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Login with a passkey" })).toBeVisible();
  },
};

for (const [name, path] of pages)
  test(`${name} has no serious accessibility violation`, async ({ page }) => {
    await signedOut(page);
    const response = await page.goto(path);
    expect(response?.status(), `${path} did not load`).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await settled[path]?.(page);
    // Firefox and WebKit measure line boxes differently, so the scan runs on the one project the config holds.
    expect(await seriousViolations(page), `${path} on ${test.info().project.name}`).toEqual([]);
  });

// The error state is the part of a form axe cannot see on a first load, and the part screen reader users rely
// on: the message has to be in the page, tied to its field, and the field marked invalid.
test("the contact form ties its error to the field it is about", async ({ page }) => {
  await signedOut(page);
  await page.route("**/v1/contact", (r) => r.fulfill({ status: 422, json: { error: "invalid_email" } }));
  await page.goto("/contact");
  await page.getByLabel("Name").fill("Ann Lee");
  await page.getByLabel("Email").fill("ann@example.com");
  await page.getByLabel("Message").fill("Hello from the contact form.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("That email address doesn't look right. Check it and try again.")).toBeVisible();

  const email = page.getByLabel("Email");
  await expect(email).toHaveAttribute("aria-invalid", "true");
  const described = (await email.getAttribute("aria-describedby"))!.split(" ");
  const text = await page.evaluate((ids) => ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" "), described);
  expect(text).toContain("That email address doesn't look right.");
  expect(await seriousViolations(page)).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------
// Dark theme.

// Dark is the signed-in app's own theme: the root layout's inline script sets data-theme from the system
// preference (or the person's choice), and app/globals.css darkens only the app shell. The marketing and
// sign-in pages above keep their light look on purpose, so the sweep above already covers them. These runs put
// the app at 390, where the shell draws its phone layout, with prefers-color-scheme: dark and a mocked brain.

const team = { id: "t1", name: "Acme", code: "acme22", role: "owner" };
const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: team, is_admin: false };
const sets = [
  { id: "d", name: "All sets", is_default: true, account_ids: ["c1", "c2"], account_count: 2, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
];
const members = [
  { id: "u-me", name: "Me", email: "me@example.com", role: "owner", joined_at: "2026-10-02T10:00:00Z" },
  { id: "u-max", name: "Max", email: "max@example.com", role: "member", joined_at: "2026-10-03T10:00:00Z" },
];
const account = (id: string, provider: string, name: string) => ({
  id,
  provider,
  external_id: `ext-${id}`,
  handle: `${name.toLowerCase()}.test`,
  display_name: name,
  avatar_url: null,
  token_expires_at: null,
  set_ids: ["d"],
  dm_access: true,
  created_at: "2026-10-20T10:00:00Z",
});
const alice = account("c1", "bluesky", "Alice");
const bill = account("c2", "linkedin", "Bill");
const post = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  social_set_id: "d",
  platform: "bluesky",
  body: `Body of ${id}`,
  media: [],
  thread: [],
  status: "draft",
  scheduled_at: null as string | null,
  published_at: null as string | null,
  error: null as string | null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [],
  lists: [],
  group_id: null,
  ...extra,
});
// One post per tone the lists draw: scheduled, queued, published, failed, draft and a half-published one.
const posts = [
  post("p-sched", { status: "scheduled", scheduled_at: "2026-11-12T09:30:00Z", approval: "pending", body: "Launch day for the new collection" }),
  post("p-queued", { status: "queued", body: "In the queue" }),
  post("p-pub", { status: "published", published_at: "2026-11-08T08:00:00Z", body: "Hello Bluesky" }),
  post("p-fail", { status: "failed", scheduled_at: "2026-11-09T09:00:00Z", error: "Bluesky refused the image", body: "Broken" }),
  post("p-draft", { status: "draft", body: "An unfinished thought" }),
  post("p-part", { status: "partial", body: "Half out" }),
];
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const item = (id: string, kind: string, text: string, minutes: number, extra: Record<string, unknown> = {}) => ({
  id,
  number: Number(id.replace(/\D/g, "")) || 1,
  social_account_id: "c1",
  platform: "bluesky",
  kind,
  remote_id: `r-${id}`,
  remote_url: kind === "dm" ? null : `https://example.test/${id}`,
  parent_remote_id: null,
  root_remote_id: null,
  convo_id: kind === "dm" ? "convo1" : null,
  post_id: null,
  author: { id: `a-${id}`, handle: `fan-${id}`, name: `Fan ${id}`, avatar_url: null },
  text,
  received_at: ago(minutes),
  state: "open",
  replied_at: null,
  replies: [],
  assigned_to: null,
  contact_tags: [],
  ai_draft: null,
  ...extra,
});
const rows = [item("c1", "comment", "Love this post, where can I get one?", 5), item("m1", "mention", "Thanks @alice for the tip", 25), item("d1", "dm", "Hi, can we talk about the order I placed last week?", 30)];
const conversation = Array.from({ length: 6 }, (_, n) => item(`d${n + 1}`, "dm", `Message ${n + 1} about the order.`, 120 - n * 5, { number: n + 1 }));
const inboxes = [
  { id: "all", name: "All", is_all: true, account_ids: [], filters: { kinds: [], keywords: [], unanswered: false }, created_at: "", updated_at: "" },
  { id: "i2", name: "Questions", is_all: false, account_ids: ["c1"], filters: { kinds: [], keywords: ["price"], unanswered: false }, created_at: "", updated_at: "" },
];
const testimonial = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  inbox_item_id: "c1",
  contact_id: null,
  text: "Best shop I know, and the packaging is lovely.",
  author_name: "Fan One",
  author_handle: "fan.test",
  platform: "bluesky",
  source_url: "https://example.test/c1",
  permission: "granted",
  published: false,
  published_at: null,
  note: null,
  created_by: "u-me",
  created_at: "2026-11-28T10:00:00Z",
  updated_at: "2026-11-28T10:00:00Z",
  ...extra,
});
const zero = { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 };

// Enough of brain that each page draws its real layout, chips and buttons rather than an empty state.
async function appBrain(page: Page) {
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route("**/auth/passkeys", (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\//, (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const p = url.pathname;
    if (req.method() !== "GET") return r.fulfill({ status: 204 });

    if (/\/v1\/social-sets$/.test(p)) return r.fulfill({ json: sets });
    if (/\/v1\/social-sets\/[^/]+\/queue$/.test(p)) return r.fulfill({ json: { time_zone: "Europe/Berlin", slots: [], next: [] } });
    if (/\/v1\/connections$/.test(p)) return r.fulfill({ json: [alice, bill] });
    if (/\/v1\/teams$/.test(p)) return r.fulfill({ json: [team] });
    if (/\/v1\/current-team$/.test(p)) return r.fulfill({ json: team });
    if (/\/v1\/team$/.test(p)) return r.fulfill({ json: { ...team, public_pages: true, newsletter: true } });
    if (/\/v1\/team\/members$/.test(p)) return r.fulfill({ json: members });
    if (/\/v1\/team\/invitations$/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/team\/billing$/.test(p)) return r.fulfill({ json: { enabled: true, plan: { id: "pl1", name: "Scheduler", status: "active", trial_ends_at: null, current_period_end: "2026-12-10T00:00:00Z", cancel_at_period_end: false }, limits: { accounts: 10, members: 5, automation: true, contacts: 500, inboxes: 5 }, usage: { accounts: 2, members: 2, inboxes: 1 }, trial_available: false } });
    if (/\/v1\/team\/credits$/.test(p)) return r.fulfill({ json: { x: 120, ai: 40 } });
    if (/\/v1\/team\/ai$/.test(p)) return r.fulfill({ json: { source: "ours", tone: "Friendly and short", features: { comment_replies: { mode: "suggest", skip_handled: true } }, ours_available: true, metered: true, usage: null, key: { provider: "openai", base_url: null, model: null, last4: "9f2c", updated_at: "2026-11-02T10:00:00Z" }, auto_automation: null } });
    if (/\/v1\/team\/webhook$/.test(p)) return r.fulfill({ json: { url: "https://hooks.example.test/socialreins", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-05T10:00:00Z" } });
    if (/\/v1\/team\/chat-channels$/.test(p)) return r.fulfill({ json: [{ id: "ch1", kind: "slack", name: "#social-alerts", host: "hooks.slack.com", last4: "WXYZ", events: ["post_failed", "inbox_digest"], snippets: false, needs_reconnect: false, created_at: "2026-12-01T10:00:00Z" }] });
    if (/\/v1\/api-tokens$/.test(p)) return r.fulfill({ json: [{ id: "at1", name: "Zapier", social_set_id: null, read_only: false, prefix_hint: "sr_live_7f2", created_by: "u-me", last_used_at: "2026-11-09T09:00:00Z", expires_at: null, created_at: "2026-11-01T10:00:00Z" }] });
    if (/\/v1\/subscribers$/.test(p)) return r.fulfill({ json: { subscribers: [], total: 0 } });
    if (/\/v1\/tasks(\?.*)?$/.test(p)) return r.fulfill({ json: { items: [], next_cursor: null } });
    if (/\/v1\/admin\/server-settings$/.test(p)) return r.fulfill({ json: { groups: [{ group: "email", label: "Email", help: "Mail.", configured: false, provider: "log", settings: [{ key: "mail.resend_api_key", label: "Resend API key", help: "h", secret: true, env: "RESEND_API_KEY", restart: false, source: "none", has_value: false, value: null }, { key: "mail.smtp_url", label: "SMTP address", help: "h", secret: true, env: "SMTP_URL", restart: false, source: "none", has_value: false, value: null }, { key: "mail.from", label: "Send mail from", help: "h", secret: false, env: "MAIL_FROM", restart: false, source: "none", has_value: false, value: null }] }, { group: "storage", label: "Media storage", help: "Media.", provider: "disk", restart_pending: false, settings: [{ key: "storage.s3_bucket", label: "Bucket name", help: "h", secret: false, env: "S3_BUCKET", restart: true, source: "none", has_value: false, value: null }, { key: "storage.s3_secret_access_key", label: "Secret access key", help: "h", secret: true, env: "S3_SECRET_ACCESS_KEY", restart: true, source: "none", has_value: false, value: null }] }, { group: "ai", label: "AI", help: "AI.", configured: false, settings: [{ key: "ai.anthropic_api_key", label: "Anthropic API key", help: "h", secret: true, env: "ANTHROPIC_API_KEY", restart: false, source: "none", has_value: false, value: null }, { key: "ai.daily_cap", label: "AI calls a team may use each day", help: "h", secret: false, env: "AI_DAILY_CAP", restart: false, source: "none", has_value: false, value: null }] }, { group: "billing", label: "Billing", help: "Billing.", configured: false, restart_pending: false, settings: [{ key: "billing.enabled", label: "Charge for plans", help: "h", secret: false, env: "BILLING_ENABLED", restart: true, source: "none", has_value: false, value: null }, { key: "billing.stripe_secret_key", label: "Stripe secret key", help: "h", secret: true, env: "STRIPE_SECRET_KEY", restart: true, source: "none", has_value: false, value: null }] }, { group: "site", label: "Spam protection and contact", help: "Site.", configured: false, restart_pending: false, settings: [{ key: "site.turnstile_site_key", label: "Turnstile site key", help: "h", secret: false, env: "TURNSTILE_SITE_KEY", restart: true, source: "none", has_value: false, value: null }, { key: "site.contact_to", label: "Contact address", help: "h", secret: false, env: "CONTACT_TO", restart: true, source: "none", has_value: false, value: null }] }] } });
    if (/\/v1\/admin\/settings\/apps$/.test(p)) return r.fulfill({ json: [{ provider: "meta", name: "Facebook and Instagram", configured: false, source: "none", client_id: null, has_secret: false, id_label: "App ID", secret_label: "App secret", redirect_uri: "https://api.example.com/connect/meta/callback", redirect_uris: ["https://api.example.com/connect/meta/callback"], docs_url: "https://developers.facebook.com/apps", extra: [{ name: "webhook_verify_token", label: "Webhook verify token (optional)", set: false }] }, { provider: "x", name: "X", configured: true, source: "saved", client_id: "x-id", has_secret: true, id_label: "Client ID", secret_label: "Client secret", redirect_uri: "https://api.example.com/connect/x/callback", redirect_uris: ["https://api.example.com/connect/x/callback"], docs_url: "https://developer.x.com", extra: [] }] });
    if (/\/v1\/admin\/page-reports$/.test(p)) return r.fulfill({ json: { reports: [
      { id: "r2", kind: "wall", target: "acme", team_id: "t1", team: "Acme", reason: "spam", message: "A quote nobody said", contact: "me@example.com", created_at: "2026-11-09T08:00:00Z", reports: 1, taken_down: false },
      { id: "r1", kind: "page", target: "k7q2mfx4ab", team_id: "t9", team: "Shady Co", reason: "phishing", message: "Asks for a password", contact: null, created_at: "2026-11-08T08:00:00Z", reports: 2, taken_down: true },
    ] } });
    if (/\/v1\/posts(\?.*)?$/.test(p)) return r.fulfill({ json: posts });
    if (/\/v1\/analytics$/.test(p)) return r.fulfill({ json: { supported: ["bluesky"], totals: { ...zero, posts: 6, likes: 12 }, by_platform: [], by_day: [{ date: "2026-11-08", engagement: 12 }], top_posts: [] } });
    if (/\/v1\/lists$/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/media-library$/.test(p)) return r.fulfill({ json: { items: [], next_cursor: null } });
    if (/\/v1\/snippets$/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/inboxes$/.test(p)) return r.fulfill({ json: inboxes });
    if (/\/v1\/inboxes\/[^/]+\/count$/.test(p)) return r.fulfill({ json: { count: 3 } });
    if (/\/v1\/inboxes\/[^/]+\/items/.test(p)) return r.fulfill({ json: { items: rows, next_cursor: null } });
    if (/\/v1\/inbox-items\/[^/]+\/actions$/.test(p)) return r.fulfill({ json: { viewer: null, viewer_error: null, convo: null, hidden: false, log: [] } });
    if (/\/v1\/inbox-items\/[^/]+\/thread/.test(p)) return r.fulfill({ json: { posts: [], truncated: false } });
    if (/\/v1\/inbox-items\/[^/]+\/replies$/.test(p)) return r.fulfill({ json: { items: [] } });
    if (/\/v1\/inbox-items\/[^/]+\/conversation/.test(p)) return r.fulfill({ json: { items: conversation, has_more: false } });
    if (/\/v1\/inbox-items\/[^/]+$/.test(p)) {
      const id = p.split("/").pop();
      return r.fulfill({ json: [...rows, ...conversation].find((i) => i.id === id) ?? rows[0] });
    }
    if (/\/v1\/contact-tags$/.test(p)) return r.fulfill({ json: [{ tag: "vip", count: 2 }] });
    if (/\/v1\/contacts$/.test(p)) return r.fulfill({ json: { items: [], next_cursor: null } });
    if (/\/v1\/views$/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/testimonials$/.test(p)) return r.fulfill({ json: { items: [testimonial("t1"), testimonial("t2", { permission: "not_asked", text: "Good value." }), testimonial("t3", { permission: "declined", text: "Fine, I suppose." })], next_cursor: null } });
    if (/\/v1\/automations$/.test(p)) return r.fulfill({ json: [] });
    return r.fulfill({ json: [] });
  });
}

// A rule a page keeps in dark, with the reason. Empty: everything axe and the contrast check found is fixed.
const darkAllowlist: Record<string, string> = {};

type DarkPage = { name: string; url: string; ready: (page: Page) => Promise<void>; brain?: (page: Page) => Promise<void> };

// The admin console answers only a site admin, so its page brings its own session.
async function adminBrain(page: Page) {
  await appBrain(page);
  await page.route("**/auth/me", (r) => r.fulfill({ json: { ...me, is_admin: true } }));
}

// The Server page reads one group; the others have no part in it.
async function serverBrain(page: Page) {
  await adminBrain(page);
  const row = (key: string, label: string, env: string, more: Record<string, unknown> = {}) => ({ key, label, help: `Help for ${label}.`, secret: false, env, restart: false, source: "none", has_value: false, value: null, default: null, masked: null, ...more });
  const group = {
    group: "server",
    label: "Server",
    help: "Server.",
    configured: false,
    restart_pending: true,
    settings: [
      row("server.terms_required", "Ask people to accept Terms and Privacy Policy when they sign up", "TERMS_REQUIRED", { default: "true" }),
      row("server.terms_url", "Your Terms of Service address", "TERMS_URL"),
      row("server.privacy_url", "Your Privacy Policy address", "PRIVACY_URL"),
      row("server.inbox_retention_days", "Keep inbox items for this many days", "INBOX_RETENTION_DAYS", { default: "365" }),
      row("server.team_storage_bytes", "Upload storage each team may use", "TEAM_STORAGE_BYTES", { default: "5368709120", source: "env", has_value: true, value: "10737418240" }),
      row("server.media_max_bytes", "Largest video a post may carry", "MEDIA_MAX_BYTES", { default: "1073741824", restart: true, source: "saved", has_value: true, value: "524288000" }),
    ],
  };
  await page.route("**/v1/admin/server-settings", (r) => r.fulfill({ json: { groups: [group] } }));
}

// The open reader loads after the list, so on a busy runner it gets longer than the 5 s default (main CI after #373).
// The app's surfaces that carry the four things this pass names: a primary button, links, muted text and status
// chips. Home and the lists draw all of them; the open reader and the composer add the rest.
const darkPages: DarkPage[] = [
  { name: "Home", url: "/home", ready: async (page) => expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible() },
  { name: "Posts", url: "/posts", ready: async (page) => expect(page.getByRole("heading", { name: "Posts", level: 1 })).toBeVisible() },
  { name: "Comments", url: "/comments", ready: async (page) => expect(page.getByRole("heading", { name: "Comments", level: 1 })).toBeVisible() },
  { name: "Comments item", url: "/comments?item=c1", ready: async (page) => expect(page.getByRole("region", { name: "Item" })).toBeVisible({ timeout: 15_000 }) },
  { name: "Inbox", url: "/inbox/all", ready: async (page) => expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible() },
  { name: "Inbox conversation", url: "/inbox/all?item=d1", ready: async (page) => expect(page.getByRole("list", { name: "Conversation" })).toBeVisible({ timeout: 15_000 }) },
  { name: "Testimonials", url: "/testimonials", ready: async (page) => expect(page.getByRole("heading", { name: "Testimonials", level: 1 })).toBeVisible() },
  { name: "Tasks", url: "/tasks", ready: async (page) => expect(page.getByRole("heading", { name: "Tasks", level: 1 })).toBeVisible() },
  { name: "Composer", url: "/posts/new", ready: async (page) => expect(page.getByLabel("Post", { exact: true })).toBeVisible() },
  { name: "Admin page reports", url: "/admin/reports", ready: async (page) => expect(page.getByRole("heading", { name: "Page reports", level: 1 })).toBeVisible(), brain: adminBrain },
  { name: "Admin email", url: "/admin/settings/email", ready: async (page) => expect(page.getByRole("heading", { name: "Email", level: 1 })).toBeVisible(), brain: adminBrain },
  { name: "Admin storage", url: "/admin/settings/storage", ready: async (page) => expect(page.getByRole("heading", { name: "Media storage", level: 1 })).toBeVisible(), brain: adminBrain },
  { name: "Admin AI", url: "/admin/settings/ai", ready: async (page) => expect(page.getByRole("heading", { name: "AI", level: 1 })).toBeVisible(), brain: adminBrain },
  { name: "Admin billing", url: "/admin/settings/billing", ready: async (page) => expect(page.getByRole("heading", { name: "Billing", level: 1 })).toBeVisible(), brain: adminBrain },
  { name: "Admin site", url: "/admin/settings/site", ready: async (page) => expect(page.getByRole("heading", { name: "Spam protection and contact", level: 1 })).toBeVisible(), brain: adminBrain },
  { name: "Admin server", url: "/admin/settings/server", ready: async (page) => expect(page.getByTestId("legal-warning")).toBeVisible(), brain: serverBrain },
  { name: "Admin social apps", url: "/admin/settings/apps", ready: async (page) => expect(page.getByRole("heading", { name: "Social apps", level: 1 })).toBeVisible(), brain: adminBrain },
];

// The tabs of the Team, Publishing rules and Developers menus, one address each (Accounts is a page of its own). They share the shell and the tab rail, so one scan of each is the whole set;
// they are grouped into a single test rather than ten, since the rail is the only markup they differ in.
const tabPages: DarkPage[] = [
  { name: "General", url: "/team", ready: async (page) => expect(page.getByRole("heading", { name: "Team", level: 1 })).toBeVisible() },
  { name: "Members", url: "/team/members", ready: async (page) => expect(page.getByRole("heading", { name: "Members", level: 1 })).toBeVisible() },
  { name: "Accounts", url: "/connections", ready: async (page) => expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible() },
  { name: "Plans", url: "/billing", ready: async (page) => expect(page.getByRole("heading", { name: "Plans", level: 1 })).toBeVisible() },
  { name: "Approvals", url: "/team/approvals", ready: async (page) => expect(page.getByRole("heading", { name: "Approvals", level: 1 })).toBeVisible() },
  { name: "Public pages", url: "/team/public-pages", ready: async (page) => expect(page.getByRole("heading", { name: "Public pages", level: 1 })).toBeVisible() },
  { name: "Pause automations", url: "/team/automations", ready: async (page) => expect(page.getByRole("heading", { name: "Pause automations", level: 1 })).toBeVisible() },
  { name: "AI", url: "/ai", ready: async (page) => expect(page.getByRole("heading", { name: "AI", level: 1 })).toBeVisible() },
  { name: "API tokens", url: "/team/tokens", ready: async (page) => expect(page.getByRole("heading", { name: "API tokens", level: 1 })).toBeVisible() },
  { name: "Webhooks", url: "/team/webhooks", ready: async (page) => expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible() },
  { name: "Chat alerts", url: "/team/chat", ready: async (page) => expect(page.getByRole("heading", { name: "Chat alerts", level: 1 })).toBeVisible() },
  { name: "Danger zone", url: "/team/danger", ready: async (page) => expect(page.getByRole("heading", { name: "Danger zone", level: 1 })).toBeVisible() },
];

test.describe("dark theme", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: "dark" });

  // A section fades in over 150 ms with .enter. A scan taken mid-fade reads every colour as mixed with the card,
  // which invents a contrast problem. The settled look is the end of that fade, so the scan draws without it.
  const painted = (page: Page) => page.addStyleTag({ content: ".enter { animation: none !important; }" });

  for (const p of darkPages)
    test(`${p.name} has no serious accessibility violation in dark`, async ({ page }) => {
      await (p.brain ?? appBrain)(page);
      await page.goto(p.url);
      await p.ready(page);
      await expect(page.locator("html"), `${p.url} did not take the dark theme`).toHaveAttribute("data-theme", "dark");
      await painted(page);
      expect(await seriousViolations(page, darkAllowlist), `${p.url} at 390 in dark`).toEqual([]);
    });

  // These two sweep every Team tab and every dark page; on a busy runner four axe scans at once need more than the
  // default 30 seconds.
  test("every Team tab has no serious accessibility violation in dark", async ({ page }) => {
    test.setTimeout(90_000);
    await appBrain(page);
    for (const p of tabPages) {
      await page.goto(p.url);
      await p.ready(page);
      await expect(page.locator("html"), `${p.url} did not take the dark theme`).toHaveAttribute("data-theme", "dark");
      await painted(page);
      expect(await seriousViolations(page, darkAllowlist), `${p.url} at 390 in dark`).toEqual([]);
    }
  });

  // axe covers most text, but it skips a colour it cannot resolve to a pair of solid layers (a translucent chip
  // fill, a colour on a card over another card). The four things this pass was asked about are read here from
  // the app's own CSS in the browser, the same way tests/e2e/contrast.spec.ts reads the tokens, so a chip that
  // passes by accident of compositing is still measured against what a person sees.
  test("the primary button, links, muted text and status chips meet AA in dark", async ({ page }) => {
    test.setTimeout(90_000);
    for (const p of darkPages) {
      await (p.brain ?? appBrain)(page);
      await page.goto(p.url);
      await p.ready(page);
      await painted(page);
      const { failures, measured } = await contrastFailures(page);
      // A page that drew none of these would pass by measuring nothing: every surface here has links and muted
      // text, and the chips are measured wherever a page shows one.
      expect(measured.link, `${p.url}: no link measured`).toBeGreaterThan(0);
      expect(measured["muted text"], `${p.url}: no muted text measured`).toBeGreaterThan(0);
      expect(failures, `${p.url} at 390 in dark`).toEqual([]);
    }
    // The Team tabs draw the tab rail on every one of them, so a link is always measured; a tab with no chips
    // of its own simply measures none.
    await appBrain(page);
    for (const p of tabPages) {
      await page.goto(p.url);
      await p.ready(page);
      await painted(page);
      const { failures, measured } = await contrastFailures(page);
      expect(measured.link, `${p.url}: no link measured`).toBeGreaterThan(0);
      expect(measured["muted text"], `${p.url}: no muted text measured`).toBeGreaterThan(0);
      expect(failures, `${p.url} at 390 in dark`).toEqual([]);
    }
  });
});


// The same Comments and Inbox surfaces in the light theme, at the width where the three panes sit side by side.
// The dark sweep above draws them one pane at a time at 390; this one covers the desktop layout and the light
// palette the same markup paints in.
test.describe("light theme", () => {
  test.use({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
  const painted = (page: Page) => page.addStyleTag({ content: ".enter { animation: none !important; }" });
  const lightPages = darkPages.filter((p) => ["Comments", "Comments item", "Inbox", "Inbox conversation"].includes(p.name));

  for (const p of lightPages)
    test(`${p.name} has no serious accessibility violation in light`, async ({ page }) => {
      await appBrain(page);
      await page.goto(p.url);
      await p.ready(page);
      await painted(page);
      expect(await seriousViolations(page), `${p.url} at 1280 in light`).toEqual([]);
    });
});

type Failure = { kind: string; where: string; ratio: number; fg: string; bg: string; needs: number };


// Every measured pair: the text's colour against the layers it sits on, painted in order on a canvas so a
// translucent fill lands on the card under it. Large text is held to 3:1, everything else to 4.5:1.
async function contrastFailures(page: Page): Promise<{ failures: Failure[]; measured: Record<string, number> }> {
  return page.evaluate(() => {
    const shown = (el: Element) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.display !== "none" && s.visibility !== "hidden" && r.width > 1 && r.height > 1 && !el.closest(".sr-only, [aria-hidden='true']");
    };
    const describe = (el: Element) => {
      const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "";
      const text = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
      return `${el.tagName.toLowerCase()}${cls} "${text}"`;
    };
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const paint = (layers: string[]) => {
      ctx.clearRect(0, 0, 1, 1);
      for (const layer of layers) {
        ctx.fillStyle = layer;
        ctx.fillRect(0, 0, 1, 1);
      }
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    // The text laid over its surface at the opacity it is drawn with, as the eye sees it.
    const overText = (layers: string[], fg: string, alpha: number) => {
      paint(layers);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, 1, 1);
      ctx.globalAlpha = 1;
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const opaque = (color: string) => !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(color);
    // A faded card or a disabled row dims its text too: the opacity on it and its parents multiplies.
    const opacity = (el: Element) => {
      let a = 1;
      for (let n: Element | null = el; n; n = n.parentElement) a *= Number(getComputedStyle(n).opacity);
      return a;
    };
    // The layers under and including the element, bottom first. The page's own background is the floor.
    const surface = (el: Element) => {
      const layers: string[] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const color = getComputedStyle(n).backgroundColor;
        if (opaque(color)) layers.unshift(color);
      }
      layers.unshift(getComputedStyle(document.documentElement).backgroundColor);
      return layers;
    };
    const app = document.querySelector(".app-root")!;
    const token = (name: string) => {
      const probe = app.appendChild(document.createElement("span"));
      probe.style.color = `var(${name})`;
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    };
    // Muted text is whatever the app paints in its own muted tokens, wherever it is used, rather than a class list.
    const muted = new Set([token("--faint"), token("--color-ink-soft")]);

    const groups: { kind: string; elements: Element[] }[] = [
      { kind: "primary button", elements: [...document.querySelectorAll(".app-root .btn-primary")] },
      { kind: "link", elements: [...document.querySelectorAll(".app-root a[href]")].filter((a) => !a.classList.contains("btn")) },
      { kind: "status chip", elements: [...document.querySelectorAll(".app-root :is(.badge, .tone)")] },
      { kind: "muted text", elements: [...document.querySelectorAll(".app-root, .app-root *")].filter((el) => muted.has(getComputedStyle(el).color)) },
    ];

    const failures: Failure[] = [];
    const seen = new Set<string>();
    const measured: Record<string, number> = {};
    for (const group of groups)
      for (const el of group.elements) {
        if (!shown(el)) continue;
        // WCAG 1.4.3 leaves inactive controls out: a disabled button is meant to look unavailable.
        if (el.matches(":disabled, [aria-disabled='true']")) continue;
        const text = (el.textContent ?? "").trim();
        if (!text) continue;
        const s = getComputedStyle(el);
        const layers = surface(el);
        const fg = s.color;
        const bg = paint(layers);
        const over = overText(layers, fg, opacity(el));
        const [a, b] = [luminance(bg), luminance(over)];
        const ratio = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
        const size = parseFloat(s.fontSize);
        const bold = Number(s.fontWeight) >= 700;
        const needs = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
        measured[group.kind] = (measured[group.kind] ?? 0) + 1;
        if (ratio >= needs) continue;
        const key = `${group.kind}|${fg}|${bg.join(",")}|${needs}`;
        if (seen.has(key)) continue;
        seen.add(key);
        failures.push({ kind: group.kind, where: describe(el), ratio, fg, bg: `rgb(${bg.join(", ")})`, needs });
      }
    return { failures, measured };
  });
}
