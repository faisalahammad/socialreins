import { expect, test, type Page } from "@playwright/test";

// A phone in portrait. Every page is checked at this size; the shell's desktop sizes are checked once at 1280.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "Europe/Berlin" });

// Public pages and the newsletter on: the Team tabs then draw their toggles, the subscriber list and the wall, not an off state.
const team = { id: "t1", name: "Acme", code: "acme22", role: "owner", public_pages: true, newsletter: true };
const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: team, is_admin: true };
const sets = [
  { id: "d", name: "All sets", is_default: true, account_ids: ["c1", "c2"], account_count: 2, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
  { id: "s1", name: "Clients", is_default: false, account_ids: ["c1"], account_count: 1, created_at: "2026-10-01T10:00:00Z", deleted_at: null },
];
const account = (id: string, provider: string, name: string) => ({
  id,
  provider,
  external_id: `ext-${id}`,
  handle: `${name.toLowerCase()}.test`,
  display_name: name,
  avatar_url: null,
  token_expires_at: null,
  set_ids: ["d", "s1"],
  dm_access: true,
  created_at: "2026-10-20T10:00:00Z",
});
const alice = account("c1", "bluesky", "Alice");
const bill = account("c2", "linkedin", "Bill");
const members = [
  { id: "u-me", name: "Me", email: "me@example.com", role: "owner", joined_at: "2026-10-02T10:00:00Z" },
  { id: "u-max", name: "Max", email: "max@example.com", role: "member", joined_at: "2026-10-03T10:00:00Z" },
];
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
const posts = [
  post("p-sched", { status: "scheduled", scheduled_at: "2026-11-12T09:30:00Z", body: "Launch day for the new collection with a long enough line to wrap on a phone" }),
  post("p-pub", { status: "published", published_at: "2026-11-08T08:00:00Z", body: "Hello Bluesky" }),
  post("p-fail", { status: "failed", scheduled_at: "2026-11-09T09:00:00Z", error: "Bluesky refused the image", body: "Broken" }),
  post("p-draft", { status: "draft", body: "An unfinished thought" }),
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
const rows = [
  item("c1", "comment", "Love this post, where can I get one?", 5),
  item("m1", "mention", "Thanks @alice for the tip", 25),
  item("d1", "dm", "Hi, can we talk about the order I placed last week?", 30),
];
// Enough messages that the conversation has to scroll in its own box.
const conversation = Array.from({ length: 10 }, (_, n) =>
  item(`d${n + 1}`, "dm", `Message ${n + 1} about the order, with enough words to take a line or two on a phone.`, 120 - n * 5, { number: n + 1 }),
);
const inbox = [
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
const automation = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: "Price to DM",
  active: true,
  activated_at: "2026-10-28T10:00:00Z",
  trigger: "comment_received",
  conditions: { social_set_id: null, account_ids: ["c1"], post_remote_ids: [], keywords: ["price", "link"], first_per_author: false },
  actions: [{ type: "send_dm", text: "Hi {name}, here it is" }],
  fallback_public_reply: "Check your DMs, {name}",
  created_by: "u-me",
  created_at: "2026-10-28T10:00:00Z",
  updated_at: "2026-10-28T10:00:00Z",
  ...extra,
});
const zero = { posts: 0, likes: 0, comments: 0, shares: 0, views: 0 };

// A mock brain with enough in it that every page draws its real layout rather than an empty state.
async function brain(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await page.addInitScript(() => {
    localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now()));
    localStorage.setItem("current-set:t1", "d");
  });
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route("**/auth/passkeys", (r) => r.fulfill({ json: [] }));
  // Turnstile off: its widget is Cloudflare's markup, and the wall's report form waits for the answer.
  await page.route("**/auth/providers", (r) => r.fulfill({ json: { google: false, turnstile_site_key: null } }));
  await page.route("https://cdn.bsky.app/**", (r) => r.fulfill({ status: 404 }));
  await page.route(/\/v1\//, (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const method = req.method();
    // Check my setup runs on a button: a POST, answered before the other writes get an empty reply.
    if (method === "POST" && /\/v1\/admin\/diagnostics$/.test(p)) return r.fulfill({ json: { checked_at: "2026-12-16T10:00:00+00:00", checks: [
      { id: "database", label: "Database", status: "ok", detail: "Postgres answered in 4 ms.", fix: null, fix_link: null },
      { id: "scheduler", label: "Background jobs", status: "ok", detail: "All 34 background loops (publishing, replies, mail, clean-up) ran on time.", fix: null, fix_link: null },
      { id: "mail", label: "Email", status: "ok", detail: "Sign-in links and notices go out through Resend. Send a test email to see one arrive.", fix: null, fix_link: null },
      { id: "storage", label: "Media storage", status: "fail", detail: "Could not write a test file on the bucket.", fix: "Check the bucket name, the keys and their permissions, or that the folder is writable.", fix_link: "/admin/settings/storage" },
      { id: "urls", label: "Public addresses", status: "warn", detail: "You opened this page at https://admin.example-self-hosted-install.com, but WEB_URL is https://app.example-self-hosted-install.com: sign-in links and notices point at https://app.example-self-hosted-install.com.", fix: "Set WEB_URL and BRAIN_URL to the public https addresses people really use, then restart the server.", fix_link: "/docs/self-hosted/start" },
      { id: "backup", label: "Database backup", status: "skipped", detail: "No backup job has reported to this server's storage, so it cannot tell whether the database is backed up.", fix: "Run the backup job, or make sure your host backs the database up, and test a restore.", fix_link: "/docs/self-hosted/operate" },
    ], loops: [{ name: "publish", period_seconds: 60, last_tick_at: "2026-12-16T09:59:30+00:00", stale: false }, { name: "operator digest", period_seconds: 600, last_tick_at: null, stale: true }] } });
    if (method !== "GET") return r.fulfill({ status: 204 });

    if (/\/v1\/social-sets$/.test(p)) return r.fulfill({ json: sets });
    if (/\/v1\/social-sets\/[^/]+\/queue$/.test(p)) return r.fulfill({ json: { time_zone: "Europe/Berlin", slots: [{ weekday: 1, time: "09:00" }, { weekday: 3, time: "15:30" }], next: ["2026-11-12T08:00:00Z", "2026-11-16T14:30:00Z"] } });
    if (/\/v1\/connections$/.test(p)) return r.fulfill({ json: [alice, bill] });
    if (/\/v1\/connections\/providers$/.test(p)) return r.fulfill({ json: [{ provider: "bluesky", configured: true }, { provider: "linkedin", configured: true }, { provider: "facebook", configured: true }] });
    if (/\/v1\/teams$/.test(p)) return r.fulfill({ json: [team] });
    if (/\/v1\/current-team$/.test(p)) return r.fulfill({ json: team });
    if (/\/v1\/team$/.test(p)) return r.fulfill({ json: team });
    if (/\/v1\/team\/members$/.test(p)) return r.fulfill({ json: members });
    if (/\/v1\/team\/invitations$/.test(p)) return r.fulfill({ json: [] });
    // The Plans and AI tabs, the Webhooks tab and the tokens tab each read their own address.
    if (/\/v1\/team\/billing$/.test(p)) return r.fulfill({ json: { enabled: true, plan: { id: "pl1", name: "Scheduler", status: "active", trial_ends_at: null, current_period_end: "2026-12-10T00:00:00Z", cancel_at_period_end: false }, limits: { accounts: 10, members: 5, automation: true, contacts: 500, inboxes: 5 }, usage: { accounts: 2, members: 2, inboxes: 1 }, trial_available: false } });
    if (/\/v1\/team\/credits$/.test(p)) return r.fulfill({ json: { x: 120, ai: 40 } });
    if (/\/v1\/team\/ai$/.test(p)) return r.fulfill({ json: { source: "ours", tone: "Friendly and short", features: { comment_replies: { mode: "suggest", skip_handled: true } }, ours_available: true, metered: true, usage: null, key: { provider: "openai", base_url: null, model: null, last4: "9f2c", updated_at: "2026-11-02T10:00:00Z" }, auto_automation: null } });
    if (/\/v1\/team\/webhook$/.test(p)) return r.fulfill({ json: { url: "https://hooks.example.test/socialreins", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-05T10:00:00Z" } });
    if (/\/v1\/team\/chat-channels$/.test(p)) return r.fulfill({ json: [{ id: "ch1", kind: "slack", name: "#social-alerts", host: "hooks.slack.com", last4: "WXYZ", events: ["post_failed", "inbox_digest"], snippets: false, needs_reconnect: false, created_at: "2026-12-01T10:00:00Z" }] });
    if (/\/v1\/api-tokens$/.test(p)) return r.fulfill({ json: [{ id: "at1", name: "Zapier", social_set_id: null, read_only: false, prefix_hint: "sr_live_7f2", created_by: "u-me", last_used_at: "2026-11-09T09:00:00Z", expires_at: null, created_at: "2026-11-01T10:00:00Z" }] });
    if (/\/v1\/admin\/failed-posts(\?.*)?$/.test(p)) return r.fulfill({ json: { total: 1, posts: [
      { id: "f1", team: { id: "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b", name: "Acme" }, platform: "bluesky", scheduled_at: "2026-11-11T08:30:00Z", failed_at: "2026-11-11T08:31:00Z", error: "acme.bsky.social: the network refused the post.", accounts: [{ social_account_id: "a1", provider: "bluesky", handle: "acme.bsky.social", display_name: "Acme", error: "the network refused the post." }] },
    ] } });
    if (/\/v1\/admin\/page-reports$/.test(p)) return r.fulfill({ json: { reports: [
      { id: "r2", kind: "wall", target: "acme", team_id: "t1", team: "Acme", reason: "spam", message: "A quote nobody said", contact: "me@example.com", created_at: "2026-11-09T08:00:00Z", reports: 1, taken_down: false },
      { id: "r1", kind: "page", target: "k7q2mfx4ab", team_id: "t9", team: "Shady Co", reason: "phishing", message: "Asks for a password", contact: null, created_at: "2026-11-08T08:00:00Z", reports: 2, taken_down: true },
    ] } });
    // The public wall's quotes, read in the browser from brain's public route.
    if (/\/v1\/public\/testimonials\/[^/]+$/.test(p)) return r.fulfill({ json: { team: "Acme Co.", items: [
      { text: "Best shop I know, and the packaging is lovely.", author_name: "Fan One", author_handle: "fan.test", platform: "bluesky", published_at: "2026-11-28T10:00:00Z" },
      { text: "They answered in minutes.", author_name: null, author_handle: "quick.fan", platform: "x", published_at: "2026-11-27T10:00:00Z" },
    ] } });
    if (/\/v1\/posts(\?.*)?$/.test(p)) return r.fulfill({ json: posts });
    if (/\/v1\/post-groups/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/analytics$/.test(p)) return r.fulfill({ json: { supported: ["bluesky"], totals: { ...zero, posts: 4, likes: 12 }, by_platform: [], by_day: [{ date: "2026-11-08", engagement: 12 }], top_posts: [] } });
    if (/\/v1\/lists$/.test(p)) return r.fulfill({ json: [{ id: "l1", social_set_id: null, name: "Series", remote_ids: {}, created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z" }] });
    if (/\/v1\/media-library$/.test(p)) return r.fulfill({ json: { items: [{ id: "m1", url: "https://cdn.example.com/photo-1.png", name: "Photo one", created_at: "2026-11-01T10:00:00Z", created_by: "u-me" }], next_cursor: null } });
    if (/\/v1\/snippets$/.test(p)) return r.fulfill({ json: [{ id: "sn1", kind: "reply", name: "Refund", body: "We have sent your refund.", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z" }] });
    if (/\/v1\/feeds$/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/inboxes$/.test(p)) return r.fulfill({ json: inbox });
    if (/\/v1\/inboxes\/[^/]+\/count$/.test(p)) return r.fulfill({ json: { count: 3 } });
    if (/\/v1\/inboxes\/[^/]+\/items/.test(p)) return r.fulfill({ json: { items: rows, next_cursor: null } });
    if (/\/v1\/inbox-items\/[^/]+\/actions$/.test(p)) return r.fulfill({ json: { viewer: null, viewer_error: null, convo: null, hidden: false, log: [] } });
    if (/\/v1\/inbox-items\/[^/]+\/thread/.test(p)) return r.fulfill({ json: { posts: [], truncated: false } });
    if (/\/v1\/inbox-items\/[^/]+\/conversation/.test(p)) return r.fulfill({ json: { items: conversation, has_more: false } });
    if (/\/v1\/inbox-items\/[^/]+$/.test(p)) {
      const id = p.split("/").pop();
      return r.fulfill({ json: [...rows, ...conversation].find((i) => i.id === id) ?? rows[0] });
    }
    if (/\/v1\/contact-tags$/.test(p)) return r.fulfill({ json: [{ tag: "vip", count: 2 }] });
    if (/\/v1\/contacts$/.test(p)) return r.fulfill({ json: { items: [], next_cursor: null } });
    if (/\/v1\/views$/.test(p)) return r.fulfill({ json: [] });
    if (/\/v1\/testimonials$/.test(p)) return r.fulfill({ json: { items: [testimonial("t1"), testimonial("t2", { permission: "not_asked", text: "Good value." })], next_cursor: null } });
    if (/\/v1\/tasks(\?.*)?$/.test(p)) {
      const overdue = new Date(Date.now() - 86_400_000).toISOString();
      return r.fulfill({ json: { items: [{ id: "k1", title: "Answer the refund question", notes: "Ask Sam first.", status: "open", assignee_id: "u-max", due_at: overdue, inbox_item_id: "c1", post_id: null, created_by: "u-me", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", completed_at: null }], next_cursor: null } });
    }
    if (/\/v1\/tasks(\?.*)?$/.test(p)) {
      return r.fulfill({ json: { items: [{ id: "k1", title: "Answer the refund question", notes: "Ask Sam first.", status: "open", assignee_id: "u-max", due_at: new Date(Date.now() - 86_400_000).toISOString(), inbox_item_id: "c1", post_id: null, created_by: "u-me", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-01T10:00:00Z", completed_at: null }], next_cursor: null } });
    }
    if (/\/v1\/automations\/[^/]+\/misses$/.test(p)) return r.fulfill({ json: { misses: [] } });
    if (/\/v1\/automations\/[^/]+\/runs(\?.*)?$/.test(p)) return r.fulfill({ json: { runs: [], next_cursor: null } });
    if (/\/v1\/automations\/[^/]+$/.test(p)) return r.fulfill({ json: automation("a1", { runs: { sent: 12, skipped: 3, failed: 1, waiting: 0, count: 16, last_at: "2026-10-29T10:00:00Z" } }) });
    if (/\/v1\/automations$/.test(p)) {
      return r.fulfill({ json: [automation("a1", { runs: { sent: 12, skipped: 3, failed: 1, waiting: 0, count: 16, last_at: "2026-10-29T10:00:00Z" } }), automation("a2", { name: "Guide flow", active: false, trigger: "mention_received", actions: [], steps: [{ type: "send_dm", text: "Hello" }], runs: { sent: 2, skipped: 0, failed: 0, waiting: 1, count: 3, last_at: null } })] });
    }
    if (/\/v1\/admin\/overview$/.test(p)) return r.fulfill({ json: { users: 1234, new_users_7d: 12, teams: 300, accounts: { total: 7, by_provider: { bluesky: 4 } }, posts: { scheduled: 5, published: 40, failed: 2, draft: 9 }, waitlist: { total: 1200, verified: 700, approved: 30, signed_up: 12 } } });
    if (/\/v1\/admin\/teams(\?.*)?$/.test(p)) return r.fulfill({ json: { total: 2, teams: [
      { id: "t1", name: "Acme", created_at: "2026-10-01T10:00:00Z", members: 3, accounts: 4, posts: 1500, owner_email: "ada@example.com", plan: "automation", plan_status: "active", plan_provider: "comp", storage_used: 1288490189, storage_budget: 5 * 1024 ** 3, storage_budget_override: null },
      { id: "t2", name: "Globex", created_at: "2026-10-02T10:00:00Z", members: 1, accounts: 0, posts: 0, owner_email: null, plan: null, plan_status: null, plan_provider: null, storage_used: 0, storage_budget: 0, storage_budget_override: 0 },
    ] } });
    if (/\/v1\/admin\/server-settings$/.test(p)) return r.fulfill({ json: { groups: [{ group: "email", label: "Email", help: "Mail.", configured: false, provider: "log", settings: [{ key: "mail.resend_api_key", label: "Resend API key", help: "h", secret: true, env: "RESEND_API_KEY", restart: false, source: "none", has_value: false, value: null }, { key: "mail.smtp_url", label: "SMTP address", help: "h", secret: true, env: "SMTP_URL", restart: false, source: "none", has_value: false, value: null }, { key: "mail.from", label: "Send mail from", help: "h", secret: false, env: "MAIL_FROM", restart: false, source: "none", has_value: false, value: null }] }, { group: "storage", label: "Media storage", help: "Media.", provider: "disk", restart_pending: false, settings: [{ key: "storage.s3_bucket", label: "Bucket name", help: "h", secret: false, env: "S3_BUCKET", restart: true, source: "none", has_value: false, value: null }, { key: "storage.s3_secret_access_key", label: "Secret access key", help: "h", secret: true, env: "S3_SECRET_ACCESS_KEY", restart: true, source: "none", has_value: false, value: null }] }, { group: "ai", label: "AI", help: "AI.", configured: false, settings: [{ key: "ai.anthropic_api_key", label: "Anthropic API key", help: "h", secret: true, env: "ANTHROPIC_API_KEY", restart: false, source: "none", has_value: false, value: null }, { key: "ai.daily_cap", label: "AI calls a team may use each day", help: "h", secret: false, env: "AI_DAILY_CAP", restart: false, source: "none", has_value: false, value: null }] }, { group: "billing", label: "Billing", help: "Billing.", configured: false, restart_pending: false, settings: [{ key: "billing.enabled", label: "Charge for plans", help: "h", secret: false, env: "BILLING_ENABLED", restart: true, source: "none", has_value: false, value: null }, { key: "billing.stripe_secret_key", label: "Stripe secret key", help: "h", secret: true, env: "STRIPE_SECRET_KEY", restart: true, source: "none", has_value: false, value: null }] }, { group: "site", label: "Spam protection and contact", help: "Site.", configured: false, restart_pending: false, settings: [{ key: "site.turnstile_site_key", label: "Turnstile site key", help: "h", secret: false, env: "TURNSTILE_SITE_KEY", restart: true, source: "none", has_value: false, value: null }, { key: "site.contact_to", label: "Contact address", help: "h", secret: false, env: "CONTACT_TO", restart: true, source: "none", has_value: false, value: null }] }] } });
    if (/\/v1\/admin\/settings\/apps$/.test(p)) return r.fulfill({ json: [{ provider: "meta", name: "Facebook and Instagram", configured: false, source: "none", client_id: null, has_secret: false, id_label: "App ID", secret_label: "App secret", redirect_uri: "https://api.example.com/connect/meta/callback", redirect_uris: ["https://api.example.com/connect/meta/callback"], docs_url: "https://developers.facebook.com/apps", extra: [{ name: "webhook_verify_token", label: "Webhook verify token (optional)", set: false }] }, { provider: "x", name: "X", configured: true, source: "saved", client_id: "x-id", has_secret: true, id_label: "Client ID", secret_label: "Client secret", redirect_uri: "https://api.example.com/connect/x/callback", redirect_uris: ["https://api.example.com/connect/x/callback"], docs_url: "https://developer.x.com", extra: [] }] });
    if (/\/v1\/admin\/settings\/signup$/.test(p)) return r.fulfill({ json: { mode: "closed", domains: [], source: "env" } });
    if (/\/v1\/admin\/waitlist/.test(p)) return r.fulfill({ json: { total: 0, verified: 0, matched: 0, signups: [] } });
    if (/\/v1\/admin\/users/.test(p)) return r.fulfill({ json: { total: 0, users: [] } });
    if (/\/v1\/subscribers/.test(p)) return r.fulfill({ json: { subscribers: [], total: 0 } });
    if (/\/v1\/newsletter/.test(p)) return r.fulfill({ json: [] });
    return r.fulfill({ json: [] });
  });
}

const main = (page: Page) => page.locator("#main");

// A deliberate sideways scroller, with the reason the page keeps it. Each must also be named and reachable.
const scrollAllowlist = [
  { selector: ':is(nav[aria-label="Team"], nav[aria-label="Publishing rules"], nav[aria-label="Developers"])', reason: "a menu's tabs stay on one line and scroll sideways on a phone; each tab is a link, and the current one is brought into view" },
  { selector: 'ul[aria-label="Status"]', reason: "the Posts status chips stay on one line and scroll sideways on a phone; each chip is a focusable button" },
  { selector: "div.card.overflow-x-auto", reason: "a wide table keeps its columns and scrolls sideways inside its card, which is named and holds focusable links" },
  { selector: 'div[role="region"][aria-label].overflow-x-auto', reason: "a docs table keeps its columns and scrolls sideways on a phone; its wrapper is a named region that takes focus, so it scrolls from the keyboard" },
];
// A control a thumb aims at that is smaller on purpose. Empty: every control on these pages reaches 44 by 44.
const tapAllowlist: { selector: string; reason: string }[] = [];

type Audit = {
  docOverflow: number;
  sideways: string[];
  small: { tag: string; name: string; w: number; h: number }[];
  clipped: string[];
  scrollers: { name: string; label: string | null; reachable: boolean; allowed: boolean; matched: string | null }[];
};

// What is wrong with the page at 390 wide, read from the live DOM.
async function audit(page: Page): Promise<Audit> {
  return page.evaluate(({ scrollAllowlist, tapAllowlist }) => {
    const describe = (el: Element) => {
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 3).join(".")}` : "";
      const text = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `${el.tagName.toLowerCase()}${id}${cls} "${text}"`;
    };
    const shown = (el: Element) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.display !== "none" && s.visibility !== "hidden" && r.width > 1 && r.height > 1 && !el.closest(".sr-only") && !el.closest("details:not([open]) > :not(summary)");
    };
    const matchedAllow = (el: Element, list: { selector: string }[]) => list.find((a) => el.matches(a.selector))?.selector ?? null;
    const allScrollers = [...document.querySelectorAll("body *")].filter((el) => {
      const s = getComputedStyle(el);
      return shown(el) && /(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1;
    });
    const scrollers = allScrollers.map((el) => ({
      name: describe(el),
      label: el.getAttribute("aria-label") ?? el.querySelector("table")?.getAttribute("aria-label") ?? el.querySelector("table")?.querySelector("caption")?.textContent?.trim() ?? null,
      reachable: el.matches("a, button, input, select, textarea, [tabindex]") || !!el.querySelector("a, button, input, select, textarea, [tabindex]"),
      allowed: matchedAllow(el, scrollAllowlist) !== null,
      matched: matchedAllow(el, scrollAllowlist),
    }));
    const sideways = allScrollers.filter((el) => matchedAllow(el, scrollAllowlist) === null).map(describe);

    const small: Audit["small"] = [];
    const act = [...document.querySelectorAll('button, [role="button"], a[role="button"], a.btn, [role="tab"], [role="switch"], a[aria-pressed]')].filter(shown);
    for (const el of act) {
      if (tapAllowlist.some((a) => el.matches(a.selector))) continue;
      const r = el.getBoundingClientRect();
      // A hair of tolerance: a rect read under a CSS transform (a dialog easing in) can come back as 43.9999 for a 44px box.
      if (r.width < 43.99 || r.height < 43.99) small.push({ tag: el.tagName.toLowerCase(), name: describe(el), w: Number(r.width.toFixed(2)), h: Number(r.height.toFixed(2)) });
    }

    // Text cut off by a fixed height, rather than wrapped: a card or row with hidden overflow that holds more than it shows.
    const clipped: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      const s = getComputedStyle(el);
      if (!shown(el) || (!/(hidden|clip)/.test(s.overflow) && !/(hidden|clip)/.test(s.overflowY))) continue;
      if (el.closest(".truncate, .scroll-fade, .overflow-x-auto, [data-scroll-x]")) continue;
      if (el.scrollHeight > el.clientHeight + 1 && (el.textContent ?? "").trim()) clipped.push(describe(el));
    }
    return { docOverflow: Math.max(0, document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth), sideways, small, clipped, scrollers };
  }, { scrollAllowlist, tapAllowlist });
}

const pages: { name: string; url: string; ready: (page: Page) => Promise<void> }[] = [
  { name: "Home", url: "/home", ready: async (page) => expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible() },
  { name: "Posts", url: "/posts", ready: async (page) => expect(main(page).getByText("Launch day").first()).toBeVisible() },
  { name: "Calendar", url: "/calendar", ready: async (page) => expect(page.getByRole("heading", { name: "Calendar", level: 1 })).toBeVisible() },
  { name: "Composer", url: "/posts/new", ready: async (page) => expect(page.getByLabel("Post", { exact: true })).toBeVisible() },
  { name: "Time slots", url: "/calendar/slots", ready: async (page) => expect(page.getByRole("heading", { name: "Time slots", level: 1 })).toBeVisible() },
  { name: "Lists", url: "/lists", ready: async (page) => expect(page.getByRole("heading", { name: "Lists", level: 1 })).toBeVisible() },
  { name: "Library", url: "/library", ready: async (page) => expect(page.getByRole("heading", { name: "Library", level: 1 })).toBeVisible() },
  { name: "Comments", url: "/comments", ready: async (page) => expect(page.getByRole("heading", { name: "Comments", level: 1 })).toBeVisible() },
  { name: "Inbox", url: "/inbox", ready: async (page) => expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible() },
  { name: "Inbox item", url: "/inbox/all?item=c1", ready: async (page) => expect(page.getByRole("region", { name: "Item" })).toBeVisible() },
  { name: "Testimonials", url: "/testimonials", ready: async (page) => expect(page.getByRole("heading", { name: "Testimonials", level: 1 })).toBeVisible() },
  { name: "Tasks", url: "/tasks", ready: async (page) => expect(page.getByText("Answer the refund question", { exact: true })).toBeVisible() },
  { name: "Automations", url: "/automations", ready: async (page) => expect(page.getByRole("heading", { name: "Automations", level: 1 })).toBeVisible() },
  { name: "Automation detail", url: "/automations/a1", ready: async (page) => expect(page.getByRole("heading", { name: "Price to DM" })).toBeVisible() },
  { name: "Accounts", url: "/connections", ready: async (page) => expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible() },
  { name: "Sets", url: "/sets", ready: async (page) => expect(page.getByRole("heading", { name: "Sets", level: 1 })).toBeVisible() },
  { name: "Team", url: "/team", ready: async (page) => expect(page.getByRole("heading", { name: "Team", level: 1 })).toBeVisible() },
  // Each menu's tabs, one address each: the tab rail scrolls on a phone, so each is checked where it is current.
  { name: "Team members", url: "/team/members", ready: async (page) => expect(page.getByRole("heading", { name: "Members", level: 1 })).toBeVisible() },
  { name: "Team approvals", url: "/team/approvals", ready: async (page) => expect(page.getByRole("heading", { name: "Approvals", level: 1 })).toBeVisible() },
  { name: "Team public pages", url: "/team/public-pages", ready: async (page) => expect(page.getByRole("heading", { name: "Public pages", level: 1 })).toBeVisible() },
  { name: "Team pause automations", url: "/team/automations", ready: async (page) => expect(page.getByRole("heading", { name: "Pause automations", level: 1 })).toBeVisible() },
  { name: "Team AI", url: "/ai", ready: async (page) => expect(page.getByRole("heading", { name: "AI", level: 1 })).toBeVisible() },
  { name: "Team plans", url: "/billing", ready: async (page) => expect(page.getByRole("heading", { name: "Plans", level: 1 })).toBeVisible() },
  { name: "Team API tokens", url: "/team/tokens", ready: async (page) => expect(page.getByRole("heading", { name: "API tokens", level: 1 })).toBeVisible() },
  { name: "Team webhooks", url: "/team/webhooks", ready: async (page) => expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible() },
  { name: "Team chat alerts", url: "/team/chat", ready: async (page) => expect(page.getByRole("heading", { name: "Chat alerts", level: 1 })).toBeVisible() },
  { name: "Team danger zone", url: "/team/danger", ready: async (page) => expect(page.getByRole("heading", { name: "Danger zone", level: 1 })).toBeVisible() },
  { name: "Wall", url: "/wall/acme", ready: async (page) => expect(page.getByRole("heading", { name: "Acme Co.", level: 1 })).toBeVisible() },
  { name: "Guides", url: "/guides", ready: async (page) => expect(page.getByRole("heading", { name: "Guides", level: 1 })).toBeVisible() },
  { name: "Guide", url: "/guides/schedule-post-to-several-networks", ready: async (page) => expect(page.getByRole("heading", { level: 1, name: "Post to several social networks at once" })).toBeVisible() },
  { name: "Docs comments", url: "/docs/cloud/comments", ready: async (page) => expect(page.getByRole("heading", { level: 1, name: "Comments on SocialReins Cloud" })).toBeVisible() },
  { name: "Docs inbox", url: "/docs/self-hosted/inbox", ready: async (page) => expect(page.getByRole("heading", { level: 1, name: "Inbox: DMs and conversations, self-hosted" })).toBeVisible() },
  { name: "Admin failed posts", url: "/admin/failed-posts", ready: async (page) => expect(page.getByRole("heading", { name: "Failed posts", level: 1 })).toBeVisible() },
  { name: "Admin reports", url: "/admin/reports", ready: async (page) => expect(page.getByRole("heading", { name: "Page reports", level: 1 })).toBeVisible() },
  { name: "Admin email", url: "/admin/settings/email", ready: async (page) => expect(page.getByRole("heading", { name: "Email", level: 1 })).toBeVisible() },
  { name: "Admin storage", url: "/admin/settings/storage", ready: async (page) => expect(page.getByRole("heading", { name: "Media storage", level: 1 })).toBeVisible() },
  { name: "Admin AI", url: "/admin/settings/ai", ready: async (page) => expect(page.getByRole("heading", { name: "AI", level: 1 })).toBeVisible() },
  { name: "Admin billing", url: "/admin/settings/billing", ready: async (page) => expect(page.getByRole("heading", { name: "Billing", level: 1 })).toBeVisible() },
  { name: "Admin site", url: "/admin/settings/site", ready: async (page) => expect(page.getByRole("heading", { name: "Spam protection and contact", level: 1 })).toBeVisible() },
  { name: "Admin social apps", url: "/admin/settings/apps", ready: async (page) => expect(page.getByRole("heading", { name: "Social apps", level: 1 })).toBeVisible() },
  {
    name: "Admin check my setup",
    url: "/admin/settings/diagnostics",
    ready: async (page) => {
      await page.getByRole("button", { name: "Run checks" }).click();
      await expect(page.getByTestId("check-storage")).toBeVisible();
      await page.getByText("Show the 2 loops").click();
    },
  },
  { name: "Admin teams", url: "/admin/teams", ready: async (page) => expect(page.getByRole("heading", { name: "Teams", level: 1 })).toBeVisible() },
];

const notes = (a: Audit) =>
  [
    a.sideways.length ? `sideways: ${a.sideways.join(" | ")}` : "",
    a.small.length ? `under 44: ${a.small.map((s) => `${s.w}x${s.h} ${s.name}`).join(" | ")}` : "",
    a.clipped.length ? `cut off: ${a.clipped.join(" | ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

// One test for each page: a single test that walked every page grew with each new page until the 30 second limit cut it off
// on a slow runner, and a failure named no page until the whole walk had run.
for (const p of pages) {
  test(`every page fits a phone and every control is thumb-sized: ${p.name}`, async ({ page }) => {
    await brain(page);
    await page.goto(p.url);
    await p.ready(page);
    const a = await audit(page);
    expect(a.docOverflow, `${p.name}: the page scrolls sideways\n${notes(a)}`).toBeLessThanOrEqual(1);
    expect(a.sideways, `${p.name}: an unnamed sideways scroller\n${notes(a)}`).toEqual([]);
    expect(a.small, `${p.name}: a control under 44 by 44\n${notes(a)}`).toEqual([]);
    expect(a.clipped, `${p.name}: text cut off by a fixed height\n${notes(a)}`).toEqual([]);
    // A deliberate scroller is only allowed while it is named and reachable.
    const unnamed = a.scrollers.filter((s) => s.allowed && (!s.label || !s.reachable)).map((s) => `${s.name}: label=${s.label} reachable=${s.reachable}`);
    expect(unnamed, `${p.name}: a deliberate sideways scroller that cannot be named or reached`).toEqual([]);
  });
}

test("the composer with an account on every network stays as wide as the phone", async ({ page }) => {
  await brain(page);
  // Nine networks give the version tabs and the count row more than fit: each scrolls inside itself. A tab's sr-only
  // text is absolute, so a scroller that is not positioned lets it escape and widen the page (830 px on a real team).
  const providers = ["bluesky", "threads", "linkedin", "facebook", "instagram", "youtube", "x", "tiktok", "pinterest"];
  const many = providers.map((p, i) => account(`n${i}`, p, `Net${i}`));
  await page.route("**/v1/connections", (r) => r.fulfill({ json: many }));
  await page.route("**/v1/social-sets", (r) => r.fulfill({ json: [{ ...sets[0], account_ids: many.map((a) => a.id), account_count: many.length }, sets[1]] }));
  await page.route("**/v1/connections/*/tiktok", (r) => r.fulfill({ json: { nickname: "Net7", username: "net7", privacy_level_options: ["PUBLIC_TO_EVERYONE"], comment_disabled: false, duet_disabled: false, stitch_disabled: false, max_video_post_duration_sec: 600, can_post: true, reason: null } }));
  await page.goto("/posts/new");
  await page.getByLabel("Post", { exact: true }).fill("Launch day for the new collection");
  await expect(page.locator("#post-count li").nth(providers.length - 1)).toBeAttached();
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(w.scroll, "the composer scrolls sideways at 390").toBe(w.client);
});

test("the phone menu opens without pushing the page sideways, and its controls are thumb-sized", async ({ page }) => {
  await brain(page);
  await page.goto("/home");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("navigation", { name: "App" })).toBeVisible();
  const a = await audit(page);
  expect(a.docOverflow, notes(a)).toBeLessThanOrEqual(1);
  expect(a.small, notes(a)).toEqual([]);
  expect(a.sideways, notes(a)).toEqual([]);
  await page.getByRole("button", { name: "Menu" }).click();
});

test("the Inbox and Comments panes stack, the conversation scrolls in its box, and the reply box clears a phone keyboard", async ({ page }) => {
  await brain(page);
  // Comments with no item open: the filters and the list are both on screen, one above the other, each as wide as the phone.
  await page.goto("/comments");
  const views = page.getByRole("complementary", { name: "Views and filters" });
  const firstRow = page.getByRole("link", { name: /Fan c1/ }).first();
  await expect(views).toBeVisible();
  await expect(firstRow).toBeVisible();
  const [v, l] = [await views.boundingBox(), await firstRow.boundingBox()];
  expect(v!.y + v!.height, "the filters and the list stack, filters first").toBeLessThanOrEqual(l!.y + 1);

  // With an item open, one pane at a time: the reader replaces the list, and Back leads to it.
  await page.goto("/comments?item=c1");
  await expect(page.getByRole("region", { name: "Item" })).toBeVisible();
  await expect(views).toBeHidden();

  // A DM conversation scrolls inside its own box, not with the window.
  await page.goto("/inbox/all?item=d1");
  const thread = page.getByRole("list", { name: "Conversation" });
  await expect(thread).toBeVisible();
  const scrollBox = await thread.evaluate((el) => {
    const s = getComputedStyle(el);
    return { overflowY: s.overflowY, taller: el.scrollHeight > el.clientHeight + 1, before: window.scrollY };
  });
  expect(scrollBox.overflowY, "the conversation has its own scroll").toMatch(/auto|scroll/);
  expect(scrollBox.taller, "the conversation is longer than its box").toBe(true);
  await thread.evaluate((el) => (el.scrollTop = 0));
  const moved = await thread.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    return { box: el.scrollTop, window: window.scrollY };
  });
  expect(moved.box).toBeGreaterThan(0);
  expect(moved.window, "the window did not move with it").toBe(scrollBox.before);

  // The reply box, with the keyboard up (a 400px viewport), is in reach once it is focused.
  await page.setViewportSize({ width: 390, height: 400 });
  const reply = page.locator("#reply-text");
  await reply.scrollIntoViewIfNeeded();
  await reply.focus();
  const r = await reply.boundingBox();
  expect(r!.y, "the reply box starts on screen").toBeGreaterThanOrEqual(0);
  expect(r!.y + r!.height, "the reply box ends above the keyboard").toBeLessThanOrEqual(400);
});

test("the composer's action bar covers neither the last field nor the last row", async ({ page }) => {
  await brain(page);
  await page.goto("/posts/new");
  await expect(page.getByLabel("Post", { exact: true })).toBeVisible();
  await page.getByLabel("Post", { exact: true }).fill("Launch day");
  const lastField = page.getByLabel("First comment", { exact: true });
  const lastRow = page.getByRole("button", { name: "Add to thread" });
  const bar = page.getByRole("button", { name: "Save draft" }).locator("xpath=ancestor::div[contains(@class,'sticky')][1]");
  const under = async (locator: typeof lastField) => {
    const [field, box] = await Promise.all([locator.boundingBox(), bar.boundingBox()]);
    return field!.y + field!.height - box!.y;
  };
  const scrollToEnd = () =>
    page.locator("#main").evaluate((el) => {
      for (let n: Element | null = el; n; n = n.parentElement) n.scrollTop = n.scrollHeight;
    });
  await scrollToEnd();
  await expect.poll(() => under(lastField), "the last field stays above the bar").toBeLessThanOrEqual(0);
  await expect.poll(() => under(lastRow), "the last row stays above the bar").toBeLessThanOrEqual(0);
  await expect(lastField).toBeInViewport();
  await expect(lastRow).toBeInViewport();
});

test("dialogs fit a phone and their buttons are in reach", async ({ page }) => {
  await brain(page);
  const fits = async (role: "dialog" | "alertdialog", label: string) => {
    const d = page.getByRole(role).last();
    await expect(d, label).toBeVisible();
    const box = (await d.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.x, `${label}: starts off the left`).toBeGreaterThanOrEqual(0);
    expect(box.y, `${label}: starts off the top`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${label}: runs off the right`).toBeLessThanOrEqual(vp.width + 1);
    expect(box.y + box.height, `${label}: runs off the bottom`).toBeLessThanOrEqual(vp.height + 1);
    for (const btn of await d.getByRole("button").all()) {
      const b = await btn.boundingBox();
      if (!b) continue;
      expect(b.y, `${label}: a button starts off screen`).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `${label}: a button ends below the fold`).toBeLessThanOrEqual(vp.height + 1);
    }
    const a = await audit(page);
    expect(a.small, `${label}: ${notes(a)}`).toEqual([]);
  };

  // The Move to dialog is only opened from the calendar's chips, which the phone's list layout does not draw:
  // open it at 1280 and shrink, so a phone that does show it is covered too.
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Calendar", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Move to/ }).first().click();
  await page.setViewportSize({ width: 390, height: 844 });
  await fits("dialog", "Move to");
  await page.keyboard.press("Escape");

  // The library picker, at 390 from the composer.
  await page.goto("/posts/new");
  await page.getByRole("button", { name: "Add from library" }).click();
  await fits("dialog", "Add from library");
  await page.keyboard.press("Escape");

  // A confirmation, the new inbox form and the account picker.
  // This confirmation is inline in the card, not a fixed overlay, so it scrolls with the page: check it never
  // runs sideways and that its buttons can be scrolled to and are thumb-sized.
  await page.goto("/testimonials");
  const del = page.getByRole("button", { name: "Delete" }).first();
  await del.scrollIntoViewIfNeeded();
  await del.click();
  const confirm = page.getByRole("alertdialog", { name: "Delete this testimonial?" });
  await expect(confirm).toBeVisible();
  const box = (await confirm.boundingBox())!;
  expect(box.x, "Delete testimonial: starts off the left").toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, "Delete testimonial: runs off the right").toBeLessThanOrEqual(391);
  for (const btn of await confirm.getByRole("button").all()) {
    await btn.scrollIntoViewIfNeeded();
    const b = (await btn.boundingBox())!;
    expect(b.height, "Delete testimonial: a button is under 44 tall").toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: "Keep it" }).click();

  await page.goto("/inbox");
  await page.getByRole("button", { name: "New inbox" }).click();
  await fits("dialog", "New inbox");
  await page.keyboard.press("Escape");

  await page.goto("/connections");
  await page.getByRole("button", { name: "Add account" }).click();
  await fits("dialog", "Add account");
  await page.keyboard.press("Escape");

  // A Team tab's own dialogs: the webhook editor and the confirm that deletes the team.
  await page.goto("/team/webhooks");
  await expect(page.getByRole("heading", { name: "Webhooks", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await fits("dialog", "Edit webhook");
  await page.keyboard.press("Escape");

  await page.goto("/team/chat");
  await page.getByRole("button", { name: "Add channel" }).click();
  await fits("dialog", "Add channel");
  await page.keyboard.press("Escape");

  await page.goto("/team/danger");
  await page.getByRole("button", { name: "Delete team" }).first().click();
  await fits("dialog", "Delete Acme");
  await page.keyboard.press("Escape");

  // The keyboard help on both pages, for a keyboard on a phone or a tablet: the dialog fits and its rows are readable.
  // The top bar's button is for a desktop; a phone has no room for it.
  for (const [url, title] of [["/inbox/i2", "Inbox"], ["/comments", "Comments"]] as const) {
    await page.goto(url);
    await expect(page.getByRole("button", { name: "Keyboard shortcuts" }), `${title}: no keyboard button on a phone`).toBeHidden();
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(async () => {
      await page.keyboard.press("?");
      await expect(help).toBeVisible({ timeout: 1000 });
    }).toPass();
    await fits("dialog", "Keyboard shortcuts");
    for (const group of ["Moving", "Acting", "Filters", "Go to", "Everywhere"]) await expect(help.getByRole("heading", { name: group }), `${title}: ${group}`).toBeVisible();
    // Longer than the screen, it scrolls in its own box, and nothing is cut off sideways.
    expect(await help.evaluate((el) => el.scrollWidth <= el.clientWidth), `${title}: a shortcut row is cut off`).toBe(true);
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);
  }
});

test("desktop keeps its dense sizes and never scrolls sideways", async ({ page }) => {
  await brain(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  for (const p of ["/home", "/posts", "/inbox", "/automations"]) {
    await page.goto(p);
    await expect(main(page)).toBeVisible();
    const a = await page.evaluate(() => {
      const doc = document.scrollingElement!;
      const h = (sel: string) => {
        const el = document.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().height) : null;
      };
      return {
        overflow: doc.scrollWidth - doc.clientWidth,
        primary: h(".btn-primary:not(.btn-sm)"),
        small: h(".btn-sm"),
        menu: getComputedStyle(document.querySelector(".icon-btn.md\\:hidden")!).display,
      };
    });
    expect(a.overflow, `${p} scrolls sideways at 1280`).toBeLessThanOrEqual(1);
    if (a.primary !== null) expect(a.primary, `${p}: a primary button stays 32 tall`).toBe(32);
    if (a.small !== null) expect(a.small, `${p}: a small button stays 28 tall`).toBe(28);
    expect(a.menu, `${p}: the phone menu button stays hidden`).toBe("none");
  }
  // Home's New post proves a full-size button is still 32 tall, not only the small ones.
  await page.goto("/home");
  await expect(page.getByRole("link", { name: "New post" })).toHaveCSS("height", "32px");
});
