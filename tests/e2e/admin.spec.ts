import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

test.use({ timezoneId: "Europe/Berlin", locale: "en-US" });

const me = (isAdmin: boolean) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" },
  is_admin: isAdmin,
});
// An approved signup got its invite email when it was approved, unless the test says it did not.
const signup = (id: string, email: string, created_at: string, verified_at: string | null = null, approved_at: string | null = null, invite_sent_at: string | null = approved_at, invite_unsure_at: string | null = null) => ({
  id,
  email,
  source: "landing",
  name: id === "w2" ? "Ann Lee" : null,
  created_at,
  verified_at,
  approved_at,
  invite_sent_at,
  invite_unsure_at,
});
const overview = {
  users: 1234,
  new_users_7d: 12,
  teams: 300,
  accounts: { total: 7, by_provider: { bluesky: 4, x: 2, friendster: 1 } },
  posts: { scheduled: 5, published: 40, failed: 2, draft: 9 },
  waitlist: { total: 1200, verified: 700, approved: 30, signed_up: 12 },
};
const users = Array.from({ length: 5 }, (_, i) => ({
  id: `u${i}`,
  email: `user${i}@example.com`,
  name: `User ${i}`,
  is_admin: i === 0,
  created_at: "2026-11-01T10:00:00Z",
  last_sign_in_at: i === 0 ? "2026-11-10T10:00:00Z" : null,
  teams: i === 0 ? [{ id: "t1", name: "Acme", code: "acme22", role: "owner" }, { id: "t2", name: "Globex", code: "beta33", role: "member" }] : [],
}));
const teams = [
  { id: "t1", name: "Acme", created_at: "2026-10-01T10:00:00Z", members: 3, accounts: 4, posts: 1500, owner_email: "ada@example.com", plan: "automation", plan_status: "active", plan_provider: "comp", storage_used: 1288490189, storage_budget: 5 * 1024 ** 3, storage_budget_override: null },
  { id: "t2", name: "Globex", created_at: "2026-10-02T10:00:00Z", members: 1, accounts: 0, posts: 0, owner_email: null, plan: null, plan_status: null, plan_provider: null, storage_used: 0, storage_budget: 0, storage_budget_override: 0 },
  { id: "t3", name: "Initech", created_at: "2026-10-03T10:00:00Z", members: 2, accounts: 1, posts: 9, owner_email: "bob@example.com", plan: "scheduler", plan_status: "active", plan_provider: "stripe", storage_used: 100_000_000, storage_budget: 200_000_000, storage_budget_override: 200_000_000 },
];

const TEAM_A = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const TEAM_B = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
// Newest failure first, as brain sends them.
const failedPosts = [
  { id: "f3", team: { id: TEAM_B, name: "Globex" }, platform: "mastodon", scheduled_at: null, failed_at: "2026-11-12T10:00:00Z", error: "The connection expired. Reconnect the account.", accounts: [] },
  { id: "f2", team: { id: TEAM_A, name: "Acme" }, platform: "bluesky", scheduled_at: "2026-11-11T08:30:00Z", failed_at: "2026-11-11T08:31:00Z", error: "acme.bsky.social: the network refused the post.", accounts: [{ social_account_id: "a1", provider: "bluesky", handle: "acme.bsky.social", display_name: "Acme", error: "the network refused the post." }] },
  { id: "f1", team: { id: TEAM_A, name: "Acme" }, platform: "x", scheduled_at: "2026-11-10T08:30:00Z", failed_at: "2026-11-10T08:31:00Z", error: null, accounts: [{ social_account_id: null, provider: null, handle: null, display_name: null, error: "The account was disconnected." }] },
];

// What brain shows of a secret: eight dots and its last four characters, only the dots under 12 characters.
const tail = (v: string) => (v.length < 12 ? "••••••••" : `••••••••${v.slice(-4)}`);

type AppExtra = { name: string; label: string; set: boolean; masked: string | null };
const socialApp = (provider: string, name: string, more: Record<string, unknown> = {}) => ({
  provider,
  name,
  configured: false,
  source: "none",
  client_id: null,
  has_secret: false,
  secret_masked: null as string | null,
  id_label: "Client ID",
  secret_label: "Client secret",
  redirect_uri: `https://api.example.com/connect/${provider}/callback`,
  redirect_uris: [`https://api.example.com/connect/${provider}/callback`],
  docs_url: `https://developers.example.com/${provider}`,
  extra: [] as AppExtra[],
  ...more,
});
const hook: AppExtra = { name: "webhook_verify_token", label: "Webhook verify token (optional)", set: false, masked: null };
const socialApps = () => [
  socialApp("meta", "Facebook and Instagram", { id_label: "App ID", secret_label: "App secret", extra: [hook] }),
  socialApp("x", "X", { configured: true, source: "env", client_id: "env-x-id", has_secret: true, secret_masked: "••••••••6789" }),
  socialApp("google", "Google (YouTube and sign-in)", {
    configured: true,
    source: "saved",
    client_id: "g-id",
    has_secret: true,
    secret_masked: "••••••••abcd",
    redirect_uri: "https://api.example.com/connect/youtube/callback",
    redirect_uris: ["https://api.example.com/connect/youtube/callback", "https://api.example.com/auth/google/callback"],
  }),
];

const mailSetting = (key: string, label: string, secret: boolean, env: string, more: Record<string, unknown> = {}) => ({
  key,
  label,
  help: `Help for ${label}.`,
  secret,
  env,
  restart: false,
  source: "none",
  has_value: false,
  value: null as string | null,
  default: null as string | null,
  masked: null as string | null,
  ...more,
});
// The email group brain lists: the key and the mail server address are secrets (never returned), the address is plain.
const emailGroup = (provider: "resend" | "smtp" | "log", more: Record<string, Record<string, unknown>> = {}) => ({
  groups: [
    {
      group: "email",
      label: "Email",
      help: "Mail.",
      configured: provider !== "log",
      provider,
      settings: [
        mailSetting("mail.resend_api_key", "Resend API key", true, "RESEND_API_KEY", more.key ?? {}),
        mailSetting("mail.smtp_url", "SMTP address", true, "SMTP_URL", more.smtp ?? {}),
        mailSetting("mail.from", "Send mail from", false, "MAIL_FROM", more.from ?? {}),
      ],
    },
  ],
});

// The storage group: a bucket's name, address and keys are the five settings; the keys are secrets. `provider` is what the running server uses.
const storageGroup = (provider: "bucket" | "disk", more: Record<string, Record<string, unknown>> = {}, restartPending = false) => ({
  group: "storage",
  label: "Media storage",
  help: "Media.",
  provider,
  restart_pending: restartPending,
  settings: [
    { ...mailSetting("storage.s3_bucket", "Bucket name", false, "S3_BUCKET", more.bucket ?? {}), restart: true },
    { ...mailSetting("storage.s3_endpoint", "Endpoint", false, "S3_ENDPOINT", more.endpoint ?? {}), restart: true },
    { ...mailSetting("storage.s3_access_key_id", "Access key ID", true, "S3_ACCESS_KEY_ID", more.keyId ?? {}), restart: true },
    { ...mailSetting("storage.s3_secret_access_key", "Secret access key", true, "S3_SECRET_ACCESS_KEY", more.secret ?? {}), restart: true },
    { ...mailSetting("storage.s3_region", "Region", false, "S3_REGION", more.region ?? {}), restart: true },
  ],
});

// The AI group: the key is a secret, the daily limit is plain. `configured` says the server has a key.
const aiGroup = (more: Record<string, Record<string, unknown>> = {}) => {
  const settings = [
    mailSetting("ai.anthropic_api_key", "Anthropic API key", true, "ANTHROPIC_API_KEY", more.key ?? {}),
    mailSetting("ai.daily_cap", "AI calls a team may use each day", false, "AI_DAILY_CAP", more.cap ?? {}),
  ];
  return { group: "ai", label: "AI", help: "AI.", configured: settings[0].has_value, settings };
};

// The billing group: applied at once; the Stripe keys are secrets and the on switch is the text "true".
const billingGroup = (more: Record<string, Record<string, unknown>> = {}) => ({
  group: "billing",
  label: "Billing",
  help: "Billing.",
  configured: false,
  settings: [
    mailSetting("billing.enabled", "Charge for plans", false, "BILLING_ENABLED", more.enabled ?? {}),
    mailSetting("billing.stripe_secret_key", "Stripe secret key", true, "STRIPE_SECRET_KEY", more.key ?? {}),
    mailSetting("billing.price_scheduler", "Scheduler plan, monthly price", false, "STRIPE_PRICE_SCHEDULER", more.scheduler ?? {}),
  ],
});

// The site group: Turnstile's two keys (the secret one is a secret) and the contact address.
const siteGroup = (more: Record<string, Record<string, unknown>> = {}) => {
  const settings = [
    mailSetting("site.turnstile_site_key", "Turnstile site key", false, "TURNSTILE_SITE_KEY", more.site ?? {}),
    mailSetting("site.turnstile_secret_key", "Turnstile secret key", true, "TURNSTILE_SECRET_KEY", more.secret ?? {}),
    mailSetting("site.contact_to", "Contact address", false, "CONTACT_TO", more.contact ?? {}),
  ].map((x) => ({ ...x, restart: true }));
  return { group: "site", label: "Spam protection and contact", help: "Site.", configured: false, restart_pending: false, settings };
};

// The error tracking group: one plain setting (a DSN is public, so brain shows it back). `configured` says an address is in force and `provider`
// is its host.
const monitoringGroup = (more: Record<string, unknown> = {}, restartPending = false) => {
  const dsn = { ...mailSetting("monitoring.sentry_dsn", "Sentry DSN", false, "SENTRY_DSN", more), restart: true };
  return {
    group: "monitoring",
    label: "Error tracking (Sentry)",
    help: "Monitoring.",
    configured: dsn.has_value,
    ...(dsn.value ? { provider: new URL(dsn.value).hostname } : {}),
    restart_pending: restartPending,
    settings: [dsn],
  };
};

// The Server group: Terms and Privacy (a switch with a default of on, two addresses), retention, the team storage default and the video cap (the
// only one that waits for a restart). `configured` is brain's word: false while people are asked and an address of the operator's is missing.
const serverGroup = (more: Record<string, Record<string, unknown>> = {}, restartPending = false) => {
  const settings = [
    mailSetting("server.terms_required", "Ask people to accept Terms and Privacy Policy when they sign up", false, "TERMS_REQUIRED", { default: "true", ...more.terms }),
    mailSetting("server.terms_url", "Your Terms of Service address", false, "TERMS_URL", { default: null, ...more.termsUrl }),
    mailSetting("server.privacy_url", "Your Privacy Policy address", false, "PRIVACY_URL", { default: null, ...more.privacyUrl }),
    mailSetting("server.inbox_retention_days", "Keep inbox items for this many days", false, "INBOX_RETENTION_DAYS", { default: "365", ...more.retention }),
    mailSetting("server.team_storage_bytes", "Upload storage each team may use", false, "TEAM_STORAGE_BYTES", { default: "5368709120", ...more.storage }),
    { ...mailSetting("server.media_max_bytes", "Largest video a post may carry", false, "MEDIA_MAX_BYTES", { default: "1073741824", ...more.media }), restart: true },
  ];
  const asked = (settings[0].value ?? settings[0].default) !== "false";
  return { group: "server", label: "Server", help: "Server.", configured: !asked || (!!settings[1].value && !!settings[2].value), restart_pending: restartPending, settings };
};

// The Google Drive group: the Picker API key (a secret) and the project number, set together; `offered` is what the server tells teams.
const driveGroup = (more: Record<string, Record<string, unknown>> = {}, configured = false) => ({
  group: "google_drive",
  label: "Google Drive for media",
  help: "Drive.",
  configured,
  settings: [
    mailSetting("google_drive.picker_api_key", "Picker API key", true, "GOOGLE_PICKER_API_KEY", more.key ?? {}),
    mailSetting("google_drive.app_id", "Project number", false, "GOOGLE_APP_ID", more.app ?? {}),
  ],
});

const serverAdmins = [
  { email: "me@example.com", source: "env", removable: false },
  { email: "owner@example.com", source: "owner", removable: false },
];

// What brain answers to "Check my setup": a broken storage, an address to look at, a fine mail setup (so the test email shows) and no backup record.
const diagnosticsReport = () => ({
  checked_at: "2026-12-16T10:00:00+00:00",
  checks: [
    { id: "database", label: "Database", status: "ok", detail: "Postgres answered in 4 ms.", fix: null, fix_link: null },
    { id: "scheduler", label: "Background jobs", status: "ok", detail: "All 2 background loops ran on time.", fix: null, fix_link: null },
    { id: "mail", label: "Email", status: "ok", detail: "Sign-in links and notices go out through Resend. Send a test email to see one arrive.", fix: null, fix_link: null },
    { id: "storage", label: "Media storage", status: "fail", detail: "Could not write a test file on the bucket.", fix: "Check the bucket name, the keys and their permissions, or that the folder is writable.", fix_link: "/admin/settings/storage" },
    { id: "webhook", label: "Webhooks from the internet", status: "warn", detail: "This server could not open a connection to https://api.example.com.", fix: "Open the address from another computer with /health added.", fix_link: "/docs/self-hosted/start" },
    { id: "backup", label: "Database backup", status: "skipped", detail: "No backup job has reported to this server's storage.", fix: "Run the backup job, or make sure your host backs the database up.", fix_link: "/docs/self-hosted/operate" },
  ],
  loops: [
    { name: "publish", period_seconds: 60, last_tick_at: "2026-12-16T09:59:30+00:00", stale: false },
    { name: "operator digest", period_seconds: 600, last_tick_at: null, stale: true },
  ],
});

async function brain(page: Page, isAdmin = true) {
  const state = {
    signups: [
      signup("w3", "newest@example.com", "2026-11-02T10:00:00Z"),
      signup("w2", "new@example.com", "2026-11-01T10:00:00Z"),
      signup("w1", "old@example.com", "2026-10-20T10:00:00Z", "2026-10-21T08:00:00Z", "2026-10-22T08:00:00Z"),
    ],
    // Every admin GET as path and query, in order.
    asked: [] as string[],
    writes: [] as string[],
    // Each batch of ids invited, as sent.
    invited: [] as string[][],
    inviteAnswer: null as object | null,
    mail: "sent" as "sent" | "failed" | "unsure" | "already_approved",
    // What a resend answers: the mail went out, it did not, the mail service gave no answer in time, or the day's limit is used up.
    resend: "sent" as "sent" | "failed" | "unsure" | "limit",
    settings: { mode: "closed", domains: [] as string[], source: "env" } as { mode: string; domains: string[]; source: string; env_set?: boolean },
    // The setup steps skipped on the server (what brain keeps), and the lines the overview says are wrong with its settings.
    skipped: [] as string[],
    configWarnings: [] as string[],
    // The warnings a current brain lists with an id each (null: an older brain that sends only the lines), and each hide or undo as "id true|false".
    warningItems: null as { id: string; text: string; hidden: boolean }[] | null,
    warningWrites: [] as string[],
    warningError: false,
    // The accounts the overview counts.
    accounts: overview.accounts.total,
    saves: [] as unknown[],
    plans: [] as string[],
    // Each upload storage budget call, as sent: "PUT t1 {\"bytes\":200}".
    storage: [] as string[],
    planAnswer: { status: 204 } as { status: number; json?: object },
    saveError: null as { status: number; error: string } | null,
    // The social apps brain lists, each write as "PUT x {json}" or "DELETE x", and the refusal to give next.
    apps: socialApps(),
    appWrites: [] as string[],
    appError: null as { status: number; error: string } | null,
    // The admins brain lists (named here, so nothing is left to set up), each write as "POST {json}" or "DELETE email", and the refusal to give next.
    admins: { admins: [...serverAdmins, { email: "ann@example.com", source: "saved", removable: true }], notice: null as string | null },
    adminWrites: [] as string[],
    adminError: null as { status: number; error: string } | null,
    // The server settings brain lists (mail is set up, so nothing is left to set up), each write as "PUT {json}", "DELETE key" or
    // "TEST to", and the refusal to give next.
    storageSettings: storageGroup("disk"),
    aiSettings: aiGroup(),
    billingSettings: billingGroup(),
    siteSettings: siteGroup(),
    monitoringSettings: monitoringGroup(),
    serverSettings: serverGroup(),
    mailSettings: emailGroup("resend", { key: { source: "env", has_value: true, masked: "••••••••1234" }, from: { source: "env", has_value: true, value: "Env <env@example.com>" } }),
    // The "Check my setup" answer brain gives, and each address the page said it was opened at.
    diagnostics: diagnosticsReport() as object,
    diagnosticsOrigins: [] as (string | null)[],
    settingWrites: [] as string[],
    settingError: null as { status: number; error: string } | null,
  };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(isAdmin) }));
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/lists$/, (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [] }));

  const get = (route: Route) => {
    const url = new URL(route.request().url());
    state.asked.push(url.pathname.replace("/v1/admin/", "") + url.search);
    return url.searchParams;
  };
  await page.route(/\/v1\/admin\/overview$/, (route) => {
    get(route);
    const items = state.warningItems;
    const warnings = items ? { config_warnings: items.filter((i) => !i.hidden).map((i) => i.text), config_warning_items: items } : { config_warnings: state.configWarnings };
    return route.fulfill({ json: { ...overview, accounts: { ...overview.accounts, total: state.accounts }, ...warnings } });
  });
  await page.route(/\/v1\/admin\/config-warnings\/[^/]+$/, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop()!;
    const { hidden } = route.request().postDataJSON() as { hidden: boolean };
    state.warningWrites.push(`${id} ${hidden}`);
    const found = state.warningItems?.find((i) => i.id === id);
    if (state.warningError || !state.warningItems || !found) return route.fulfill({ status: state.warningError ? 500 : 404, json: { error: state.warningError ? "internal" : "not_found" } });
    found.hidden = hidden;
    return route.fulfill({ json: { config_warnings: state.warningItems.filter((i) => !i.hidden).map((i) => i.text), config_warning_items: state.warningItems } });
  });
  await page.route(/\/v1\/admin\/diagnostics$/, (route) => {
    state.diagnosticsOrigins.push((route.request().postDataJSON() as { origin: string | null }).origin);
    return route.fulfill({ json: state.diagnostics });
  });
  await page.route(/\/v1\/admin\/setup$/, (route) => {
    const req = route.request();
    if (req.method() === "PUT") state.skipped = (req.postDataJSON() as { skipped: string[] }).skipped;
    return route.fulfill({ json: { skipped: state.skipped } });
  });
  const first = { count: state.signups.length, verified: state.signups.filter((s) => s.verified_at).length };
  await page.route(/\/v1\/admin\/waitlist(\?.*)?$/, (route) => {
    const params = get(route);
    const verified = params.get("verified");
    const q = params.get("q") ?? "";
    // Without a limit brain gives up to 1000 rows; the web always asks for a page.
    const limit = Number(params.get("limit") ?? 1000);
    const offset = Number(params.get("offset") ?? 0);
    // Stands in for brain's 30 day rule: w2 is the stale unverified entry.
    const hideStale = params.get("hide_stale") === "true";
    const rows = state.signups.filter((s) => !(hideStale && s.id === "w2")).filter((s) => (verified === null || (verified === "true") === (s.verified_at !== null)) && s.email.includes(q));
    // Totals count the whole list, so they follow what the test adds and removes.
    const total = 1200 + state.signups.length - first.count;
    const verifiedTotal = 700 + state.signups.filter((s) => s.verified_at).length - first.verified;
    return route.fulfill({ json: { total, verified: verifiedTotal, matched: rows.length, signups: rows.slice(offset, offset + limit) } });
  });
  await page.route(/\/v1\/admin\/waitlist\/[^/]+(\/approve|\/resend-invite)?$/, (route) => {
    const req = route.request();
    const [, id, verb] = new URL(req.url()).pathname.match(/waitlist\/([^/]+)(\/approve|\/resend-invite)?$/)!;
    state.writes.push(`${req.method()} ${id}${verb ?? ""}`);
    const found = state.signups.find((s) => s.id === id);
    if (!found) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (req.method() === "DELETE") {
      state.signups = state.signups.filter((s) => s.id !== id);
      return route.fulfill({ status: 204 });
    }
    if (verb === "/resend-invite") {
      if (!found.approved_at) return route.fulfill({ status: 422, json: { error: "not_approved" } });
      if (state.resend === "limit") return route.fulfill({ status: 429, json: { error: "rate_limited" } });
      if (state.resend === "sent") {
        found.invite_sent_at = "2026-11-20T09:00:00Z";
        found.invite_unsure_at = null;
      } else if (state.resend === "unsure") {
        found.invite_unsure_at = "2026-11-20T09:05:00Z";
      }
      return route.fulfill({ json: { signup: found, mail: state.resend } });
    }
    const first = !found.approved_at;
    found.approved_at ??= "2026-11-12T09:00:00Z";
    if (first && state.mail === "sent") {
      found.invite_sent_at = "2026-11-12T09:00:00Z";
      found.invite_unsure_at = null;
    } else if (first && state.mail === "unsure") {
      found.invite_unsure_at = "2026-11-12T09:05:00Z";
    }
    return route.fulfill({ json: { signup: found, mail: state.mail } });
  });
  await page.route(/\/v1\/admin\/waitlist-invites(\?.*)?$/, (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const { ids } = req.postDataJSON() as { ids: string[] };
      state.invited.push(ids);
      // A batch approves each one whatever happens to its mail, and records a time only for the mails that went out.
      const answer = state.inviteAnswer as { failed_signups?: { id: string }[]; unsure_signups?: { id: string }[] } | null;
      const unsure = new Set((answer?.unsure_signups ?? []).map((s) => s.id));
      const unmailed = [...(answer?.failed_signups ?? []), ...(answer?.unsure_signups ?? [])].map((s) => s.id);
      for (const s of state.signups) {
        if (!ids.includes(s.id)) continue;
        s.approved_at ??= "2026-11-27T09:00:00Z";
        if (unsure.has(s.id)) s.invite_unsure_at = "2026-11-27T09:05:00Z";
        if (!s.invite_sent_at && !unmailed.includes(s.id)) {
          s.invite_sent_at = "2026-11-27T09:00:00Z";
          s.invite_unsure_at = null;
        }
      }
      return route.fulfill({ json: state.inviteAnswer ?? { sent: ids.length, failed: 0, capped: 0, skipped: 0, unsure: 0, failed_signups: [], unsure_signups: [] } });
    }
    const count = Number(get(route).get("count"));
    const waiting = state.signups.filter((s) => s.verified_at && !s.approved_at).sort((a, b) => a.created_at.localeCompare(b.created_at));
    return route.fulfill({ json: { eligible: waiting.length, left_today: 98, selected: waiting.slice(0, count) } });
  });
  // 5 users in all; the page asked for is cut from them.
  await page.route(/\/v1\/admin\/users(\?.*)?$/, (route) => {
    const params = get(route);
    const q = params.get("q") ?? "";
    const offset = Number(params.get("offset") ?? 0);
    const found = users.filter((u) => u.email.includes(q));
    return route.fulfill({ json: { total: found.length, users: found.slice(offset, offset + Number(params.get("limit") ?? 50)) } });
  });
  await page.route(/\/v1\/admin\/teams(\?.*)?$/, (route) => {
    const q = get(route).get("q") ?? "";
    const found = teams.filter((t) => t.name.toLowerCase().includes(q));
    return route.fulfill({ json: { total: found.length, teams: found } });
  });
  await page.route(/\/v1\/admin\/failed-posts(\?.*)?$/, (route) => {
    const params = get(route);
    const team = params.get("team_id");
    const platform = params.get("platform");
    const offset = Number(params.get("offset") ?? 0);
    const found = failedPosts.filter((f) => (!team || f.team.id === team) && (!platform || f.platform === platform));
    return route.fulfill({ json: { total: found.length, posts: found.slice(offset, offset + Number(params.get("limit") ?? 50)) } });
  });
  await page.route(/\/v1\/admin\/teams\/[^/]+\/storage-budget$/, (route) => {
    const req = route.request();
    const id = req.url().split("/teams/")[1].split("/")[0];
    const { bytes } = req.postDataJSON() as { bytes: number | null };
    state.storage.push(`PUT ${id} ${JSON.stringify(req.postDataJSON())}`);
    const team = teams.find((t) => t.id === id)!;
    const budget = bytes ?? 5 * 1024 ** 3;
    return route.fulfill({ json: { used: team.storage_used, budget } });
  });
  await page.route(/\/v1\/admin\/teams\/[^/]+\/plan$/, (route) => {
    const req = route.request();
    state.plans.push(`${req.method()} ${req.url().split("/teams/")[1]}${req.method() === "PUT" ? ` ${JSON.stringify(req.postDataJSON())}` : ""}`);
    return route.fulfill(state.planAnswer);
  });
  await page.route(/\/v1\/admin\/settings\/signup$/, (route) => {
    const req = route.request();
    if (req.method() !== "PUT") return route.fulfill({ json: state.settings });
    state.saves.push(req.postDataJSON());
    if (state.saveError) return route.fulfill({ status: state.saveError.status, json: { error: state.saveError.error } });
    state.settings = { ...req.postDataJSON(), source: "saved" };
    return route.fulfill({ json: state.settings });
  });
  await page.route(/\/v1\/admin\/server-settings(\/.*)?$/, (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const all = () => ({ groups: [state.mailSettings.groups[0], state.storageSettings, state.aiSettings, state.billingSettings, state.siteSettings, state.monitoringSettings, state.serverSettings, driveGroup()] });
    if (req.method() === "GET") return route.fulfill({ json: all() });
    const body = req.postDataJSON();
    const removed = req.method() === "DELETE" ? decodeURIComponent(path.split("/").pop()!) : null;
    const values: Record<string, string> = req.method() === "PUT" ? body.values : {};
    const isSite = (removed ?? Object.keys(values)[0] ?? "").startsWith("site.");
    const isBilling = (removed ?? Object.keys(values)[0] ?? "").startsWith("billing.");
    const isAi = (removed ?? Object.keys(values)[0] ?? "").startsWith("ai.");
    const isServer = (removed ?? Object.keys(values)[0] ?? "").startsWith("server.");
    const isMonitoring = path.endsWith("/monitoring/test") || (removed ?? Object.keys(values)[0] ?? "").startsWith("monitoring.");
    const isStorage = path.endsWith("/storage/test") || (removed ?? Object.keys(values)[0] ?? "").startsWith("storage.");
    state.settingWrites.push(
      path.endsWith("/storage/test")
        ? "TEST storage"
        : path.endsWith("/monitoring/test")
          ? "TEST monitoring"
          : req.method() === "PUT"
          ? `PUT ${JSON.stringify(body.values)}`
          : req.method() === "DELETE"
            ? `DELETE ${removed}`
            : `TEST ${body.to}`,
    );
    if (state.settingError) return route.fulfill({ status: state.settingError.status, json: { error: state.settingError.error } });
    if (path.endsWith("/monitoring/test"))
      return route.fulfill({ json: { ok: true, host: state.monitoringSettings.provider, event_id: "0123456789abcdef0123456789abcdef", running: false } });
    if (req.method() === "POST") return route.fulfill({ json: path.endsWith("/storage/test") ? { ok: true, provider: state.storageSettings.provider } : { ok: true } });
    const update = <T extends { settings: { key: string; secret: boolean }[] }>(group: T): T["settings"] =>
      group.settings.map((x) => {
        if (x.key === removed) return { ...x, source: "none", has_value: false, value: null, masked: null };
        const v = values[x.key];
        if (v === undefined) return x;
        if (v === "") return x.secret ? x : { ...x, source: "none", has_value: false, value: null };
        return { ...x, source: "saved", has_value: true, value: x.secret ? null : v, masked: x.secret ? tail(v) : null };
      });
    if (isServer) {
      const settings = update(state.serverSettings) as typeof state.serverSettings.settings;
      const next = serverGroup({}, false);
      const by = (k: string) => settings.find((x) => x.key === k)!;
      // Rebuilt from what is saved now, as brain answers: the group's own words follow the values.
      state.serverSettings = {
        ...next,
        restart_pending: by("server.media_max_bytes").source === "saved",
        configured: (by("server.terms_required").value ?? by("server.terms_required").default) === "false" || (!!by("server.terms_url").value && !!by("server.privacy_url").value),
        settings,
      } as typeof state.serverSettings;
      return route.fulfill({ json: all() });
    }
    if (isMonitoring) {
      const settings = update(state.monitoringSettings) as typeof state.monitoringSettings.settings;
      const dsn = settings[0];
      state.monitoringSettings = {
        ...state.monitoringSettings,
        configured: dsn.has_value,
        provider: dsn.value ? new URL(dsn.value).hostname : undefined,
        restart_pending: dsn.source === "saved",
        settings,
      } as typeof state.monitoringSettings;
      return route.fulfill({ json: all() });
    }
    if (isSite) {
      const settings = update(state.siteSettings) as typeof state.siteSettings.settings;
      state.siteSettings = { ...state.siteSettings, restart_pending: true, settings };
      return route.fulfill({ json: all() });
    }
    if (isBilling) {
      const settings = update(state.billingSettings) as typeof state.billingSettings.settings;
      state.billingSettings = { ...state.billingSettings, settings };
      return route.fulfill({ json: all() });
    }
    if (isAi) {
      const settings = update(state.aiSettings) as typeof state.aiSettings.settings;
      state.aiSettings = { ...state.aiSettings, configured: settings[0].has_value, settings };
      return route.fulfill({ json: all() });
    }
    if (isStorage) {
      const settings = update(state.storageSettings) as typeof state.storageSettings.settings;
      state.storageSettings = { ...state.storageSettings, restart_pending: true, settings };
      return route.fulfill({ json: all() });
    }
    const email = state.mailSettings.groups[0];
    const settings = update(email) as typeof email.settings;
    const has = (k: string) => settings.find((x) => x.key === k)!.has_value;
    const provider = has("mail.resend_api_key") ? "resend" : has("mail.smtp_url") ? "smtp" : "log";
    state.mailSettings = { groups: [{ ...email, configured: provider !== "log", provider, settings }] } as typeof state.mailSettings;
    return route.fulfill({ json: all() });
  });
  await page.route(/\/v1\/admin\/admins(\/[^/]+)?$/, (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: state.admins });
    const sent = req.method() === "POST" ? req.postDataJSON().email : decodeURIComponent(new URL(req.url()).pathname.split("/").pop()!);
    // brain lowercases an address; the write is recorded as it was sent.
    const email = sent.toLowerCase();
    state.adminWrites.push(req.method() === "POST" ? `POST ${JSON.stringify({ email: sent })}` : `DELETE ${sent}`);
    if (state.adminError) return route.fulfill({ status: state.adminError.status, json: { error: state.adminError.error } });
    const list = state.admins.admins;
    state.admins = {
      notice: null,
      admins:
        req.method() === "POST"
          ? [...list.filter((a) => a.email !== email), { email, source: "saved", removable: true }]
          : list.filter((a) => a.email !== email),
    };
    return route.fulfill({ json: state.admins });
  });
  await page.route(/\/v1\/admin\/settings\/apps(\/[^/]+)?$/, (route) => {
    const req = route.request();
    const name = new URL(req.url()).pathname.split("/").pop()!;
    if (req.method() === "GET") return route.fulfill({ json: state.apps });
    const body = req.method() === "PUT" ? req.postDataJSON() : null;
    state.appWrites.push(`${req.method()} ${name}${body ? ` ${JSON.stringify(body)}` : ""}`);
    if (state.appError) return route.fulfill({ status: state.appError.status, json: { error: state.appError.error } });
    const i = state.apps.findIndex((a) => a.provider === name);
    const old = state.apps[i];
    const next = body
      ? {
          ...old,
          configured: true,
          source: "saved",
          client_id: body.client_id,
          has_secret: true,
          secret_masked: body.client_secret ? tail(body.client_secret) : (old.secret_masked ?? "••••••••"),
          extra: old.extra.map((e: typeof hook) => ({ ...e, set: e.set || !!body.extra, masked: body.extra ? tail(body.extra) : e.masked })),
        }
      : socialApp(name, old.name, { id_label: old.id_label, secret_label: old.secret_label, redirect_uris: old.redirect_uris, redirect_uri: old.redirect_uri });
    state.apps[i] = next;
    return route.fulfill({ json: next });
  });
  return state;
}

const main = (page: Page) => page.getByRole("main");
const rows = (page: Page) => page.getByRole("table").locator("tbody tr");
// The waitlist shows addresses masked (`newest@example.com` is `ne***@ex***.com`), so a row is found by its mask.
const masked = { w3: "ne***@ex***.com", w2: "n***@ex***.com", w1: "o***@ex***.com" };
// Opens the actions menu of the row with that masked address and picks one item.
const act = async (page: Page, mask: string, item: string) => {
  await page.getByRole("button", { name: `Actions for ${mask}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
};
// What a row's actions menu holds, closed again after.
const menuOf = async (page: Page, mask: string) => {
  await page.getByRole("button", { name: `Actions for ${mask}` }).click();
  const items = await page.getByRole("menuitem").allTextContents();
  await page.keyboard.press("Escape");
  return items;
};

test("only site admins get the Admin console link in the sidebar, not in the account menu, and it opens a separate console", async ({ page }) => {
  await brain(page, false);
  await page.goto("/posts");
  await expect(page.getByRole("link", { name: "Posts", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Admin console" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Waitlist", exact: true })).toHaveCount(0);
  // Everyone gets the Home page link under Install app, to the landing page; a person who is not an admin gets nothing else there.
  await expect(page.locator("aside").getByRole("link", { name: "Home page" })).toHaveAttribute("href", "/");

  await page.unrouteAll();
  await brain(page, true);
  await page.goto("/posts");
  await expect(page.getByRole("link", { name: "Waitlist", exact: true })).toHaveCount(0);
  await page.locator("aside button[data-account]:visible").click();
  // The sidebar foot carries the one Admin console link; the account menu replaces its old entry with keyboard shortcuts.
  await expect(page.locator(".account-menu").getByRole("link", { name: "Admin console" })).toHaveCount(0);
  await expect(page.locator(".account-menu").getByRole("button", { name: "Keyboard shortcuts", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("aside").getByRole("link", { name: "Admin console" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  await expect(page.locator(".admin-root")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Admin console");
  await expect(page.getByRole("link", { name: "Posts", exact: true })).toHaveCount(0);
  await page.locator("aside button[data-account]:visible").click();
  await expect(page.locator(".account-menu").getByRole("link", { name: "Back to the app" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator("aside:visible").getByRole("link", { name: "Back to the app" }).click();
  await expect(page).toHaveURL("/t/acme22/home");
});

test("the sidebar's own Admin console and Back to the app links sit under Install app, above the account, and the app is not pushed down by the admin bar after leaving", async ({ page }) => {
  await brain(page, true);
  await page.goto("/home");
  const side = page.locator("aside:visible");
  const foot = side.locator("#app-menu > div:last-child");
  // The session arrives after the page: the admin link and the account are there only then.
  await expect(foot.getByRole("link", { name: "Admin console" })).toBeVisible();
  await expect(foot.locator("[data-account]")).toBeVisible();
  // Install app, Admin console, Home page, then the account, top to bottom.
  const order = await foot.locator("a, button").evaluateAll((els) => els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()));
  expect(order.slice(0, 3)).toEqual(["Install app", "Admin console", "Home page"]);
  const y = async (name: string) => (await foot.getByRole(name === "Install app" ? "button" : "link", { name }).boundingBox())!.y;
  const account = (await foot.locator("[data-account]").boundingBox())!.y;
  expect(await y("Install app")).toBeLessThan(await y("Admin console"));
  expect(await y("Admin console")).toBeLessThan(await y("Home page"));
  expect(await y("Home page")).toBeLessThan(account);
  await expect(foot.getByRole("link", { name: "Admin console" })).not.toHaveAttribute("aria-current", /.*/);

  await foot.getByRole("link", { name: "Admin console" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(page.getByRole("note", { name: "Admin console warning" })).toBeVisible();
  // In the admin console the same place reads Back to the app, and the console's own link out and menu entry are still there.
  const adminFoot = page.locator("aside:visible #app-menu > div:last-child");
  await expect(adminFoot.getByRole("link", { name: "Admin console" })).toHaveCount(0);
  await expect(adminFoot.getByRole("link", { name: "Home page" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Leave the admin console" })).toBeVisible();
  await adminFoot.getByRole("link", { name: "Back to the app" }).click();
  await expect(page).toHaveURL("/t/acme22/home");
  await expect(page.getByRole("note", { name: "Admin console warning" })).toHaveCount(0);
  // No blank strip left at the top by the admin bar: the sidebar and the top bar start at the top of the window.
  expect((await page.locator("aside:visible").boundingBox())?.y).toBe(0);
  expect((await page.locator("header:visible").first().boundingBox())?.y).toBe(0);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--admin-bar"))).toBe("0px");
});

test("the Home page link in the sidebar opens the landing page in the same tab", async ({ page }) => {
  await brain(page, false);
  await page.goto("/home");
  // Wait for the team code in the address to be replaced by its slug, or the click can race that replace.
  await expect(page).toHaveURL("/t/acme22/home");
  await page.locator("aside:visible").getByRole("link", { name: "Home page" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("every admin page carries the permanent warning bar above the sidebar, and the app does not", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/users");
  const bar = page.getByRole("note", { name: "Admin console warning" });
  await expect(bar).toContainText("You are in the admin console. Changes here apply to the whole server at once and are permanent. Be careful.");
  await expect(bar.getByRole("button")).toHaveCount(0);
  // Scrolled, with the sidebar collapsed: the bar is still the first thing on screen, and the sidebar starts under it.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  const barBox = await bar.boundingBox();
  const sideBox = await page.locator("aside").boundingBox();
  expect(barBox?.y).toBe(0);
  expect(barBox?.width).toBe(page.viewportSize()?.width);
  expect(sideBox?.y).toBeGreaterThanOrEqual((barBox?.height ?? 0) - 1);
  await bar.getByRole("link", { name: "Leave the admin console" }).click();
  await expect(page).toHaveURL("/t/acme22/home");
  await expect(page.getByRole("note", { name: "Admin console warning" })).toHaveCount(0);
});

test("the admin console sends a non-admin to the app", async ({ page }) => {
  await brain(page, false);
  for (const path of ["/admin", "/admin/users", "/admin/teams", "/admin/waitlist", "/admin/settings", "/admin/settings/apps"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/t/acme22/home");
  }
});

test("the sidebar lists the fifteen admin pages and marks the current one", async ({ page }) => {
  await brain(page);
  await page.goto("/admin");
  const nav = page.getByRole("navigation", { name: "App" });
  await expect(nav.getByRole("link")).toHaveText(["Overview", "Users", "Teams", "Failed posts", "Waitlist", "Page reports", "Sign-up settings", "Social apps", "Email", "Media storage", "AI", "Billing", "Spam protection", "Server", "Error tracking and updates", "Check my setup", "Admins"]);
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Users" }).click();
  await expect(page).toHaveURL("/admin/users");
  await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
  // Overview is the parent path of every page, and must not stay marked.
  await expect(nav.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
  await nav.getByRole("link", { name: "Sign-up settings" }).click();
  await expect(page).toHaveURL("/admin/settings");
  await expect(page.getByRole("heading", { name: "Sign-up settings", level: 1 })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Sign-up settings" })).toHaveAttribute("aria-current", "page");
  // Social apps is under /admin/settings too, but only its own page marks it.
  await expect(nav.getByRole("link", { name: "Social apps" })).not.toHaveAttribute("aria-current");
  await nav.getByRole("link", { name: "Social apps" }).click();
  await expect(page).toHaveURL("/admin/settings/apps");
  await expect(page.getByRole("heading", { name: "Social apps", level: 1 })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Social apps" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Sign-up settings" })).not.toHaveAttribute("aria-current");
});

test("the overview shows the totals and links to the pages", async ({ page }) => {
  await brain(page);
  await page.goto("/admin");
  const card = (name: string) => main(page).getByRole("region", { name });
  await expect(card("Users")).toContainText("1,234");
  await expect(card("Users")).toContainText("New in 7 days12");
  await expect(card("Teams")).toContainText("300");
  await expect(card("Waitlist")).toContainText("1,200");
  await expect(card("Waitlist")).toContainText("Verified700");
  await expect(card("Waitlist")).toContainText("Invited30");
  await expect(card("Connected accounts")).toContainText("7");
  // The app's own order and names, then a network this build doesn't know by its id.
  await expect(card("Connected accounts").locator("dl > div")).toHaveText(["Bluesky4", "X2", "friendster1"]);
  await expect(card("Posts")).toContainText("56");
  await expect(card("Posts").locator("dl > div")).toHaveText(["Scheduled5", "Published40", "Failed2", "Draft9"]);

  await expect(card("Posts").getByRole("link", { name: "See failed posts" })).toHaveAttribute("href", "/admin/failed-posts");
  await expect(card("Teams").getByRole("link", { name: "Teams" })).toHaveAttribute("href", "/admin/teams");
  await expect(card("Waitlist").getByRole("link", { name: "Waitlist" })).toHaveAttribute("href", "/admin/waitlist");
  await card("Users").getByRole("link", { name: "Users" }).click();
  await expect(page).toHaveURL("/admin/users");
});

test("users: the table, search and paging in the URL", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/users?limit=2");
  await expect(rows(page)).toHaveCount(2);
  const first = rows(page).nth(0);
  await expect(first.getByRole("rowheader")).toHaveText("User 0Admin");
  await expect(first).toContainText("us***@ex***.com");
  await expect(first).toContainText("Acme (Owner)");
  await expect(first).toContainText("Globex (Member)");
  await expect(first).toContainText("Nov 1, 2026");
  await expect(first).toContainText("Nov 10, 2026");
  await expect(rows(page).nth(1)).toContainText("Never, or signed out");
  await expect(rows(page).nth(1)).not.toContainText("Admin");
  await expect(main(page).getByText("Showing 1 to 2 of 5")).toBeVisible();

  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages.getByRole("link", { name: "Previous" })).toHaveCount(0);
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL("/admin/users?limit=2&offset=2");
  await expect(main(page).getByText("Showing 3 to 4 of 5")).toBeVisible();
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(main(page).getByText("Showing 5 to 5 of 5")).toBeVisible();
  await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);

  // A reload keeps the page.
  await page.reload();
  await expect(page).toHaveURL("/admin/users?limit=2&offset=4");
  await expect(rows(page)).toHaveText([/User 4/]);
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL("/admin/users?limit=2&offset=2");

  // Past the end (a hand-edited URL, or rows gone): Previous goes to the last page with rows, and a huge number is ignored.
  await page.goto("/admin/users?limit=2&offset=40");
  await expect(main(page).getByText("Showing 0 of 5")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("link")).toHaveText(["Previous"]);
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL("/admin/users?limit=2&offset=4");
  await expect(rows(page)).toHaveText([/User 4/]);
  await page.goto(`/admin/users?limit=2&offset=${"9".repeat(30)}`);
  await expect(main(page).getByText("Showing 1 to 2 of 5")).toBeVisible();
  await page.goto("/admin/users?limit=2&offset=2");
  await expect(main(page).getByText("Showing 3 to 4 of 5")).toBeVisible();

  // A search starts again at the first page.
  await page.getByRole("searchbox", { name: "Search by name or email" }).fill("user3");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL("/admin/users?q=user3&limit=2");
  await expect(rows(page)).toHaveText([/User 3/]);
  await expect(main(page).getByText("Showing 1 to 1 of 1")).toBeVisible();
  await page.getByRole("searchbox").fill("nobody");
  await page.getByRole("searchbox").press("Enter");
  await expect(main(page).getByText('No users match "nobody".')).toBeVisible();
  await expect(main(page).getByText("Showing 0 of 0")).toBeVisible();
  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL("/admin/users?limit=2");
  await expect(page.getByRole("searchbox")).toHaveValue("");

  expect(state.asked).toEqual([
    "users?limit=2",
    "users?limit=2&offset=2",
    "users?limit=2&offset=4",
    "users?limit=2&offset=4",
    "users?limit=2&offset=2",
    "users?limit=2&offset=40",
    "users?limit=2&offset=4",
    "users?limit=2",
    "users?limit=2&offset=2",
    "users?q=user3&limit=2",
    "users?q=nobody&limit=2",
    "users?limit=2",
  ]);
});

test("failed posts: every team's failures with their reason, filtered by network and by team, paged in the address", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/failed-posts");
  await expect(page.getByRole("heading", { name: "Failed posts", level: 1 })).toBeVisible();
  await expect(rows(page)).toHaveCount(3);
  const first = rows(page).nth(0);
  await expect(first.getByRole("rowheader")).toContainText("Globex");
  await expect(first).toContainText("Mastodon");
  await expect(first).toContainText("Not scheduled");
  await expect(first).toContainText("The connection expired. Reconnect the account.");
  const second = rows(page).nth(1);
  await expect(second).toContainText("Bluesky");
  await expect(second).toContainText("acme.bsky.social");
  await expect(second).toContainText("Nov 11, 2026");
  await expect(second).toContainText("acme.bsky.social: the network refused the post.");
  // No reason on the post: the failed account's own stands in, and the account is gone.
  await expect(rows(page).nth(2)).toContainText("The account was disconnected.");
  await expect(rows(page).nth(2)).toContainText("Disconnected account");
  await expect(main(page).getByText("Showing 1 to 3 of 3")).toBeVisible();

  // One network, in the address.
  await page.getByLabel("Network").selectOption("bluesky");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL("/admin/failed-posts?platform=bluesky");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Acme");
  expect(state.asked).toContain("failed-posts?platform=bluesky&limit=50");
  await page.getByRole("link", { name: "All networks" }).click();
  await expect(page).toHaveURL("/admin/failed-posts");

  // One team, from its row.
  await rows(page).nth(1).getByRole("link", { name: /^Only this team/ }).click();
  await expect(page).toHaveURL(`/admin/failed-posts?team_id=${TEAM_A}`);
  await expect(rows(page)).toHaveCount(2);
  await expect(main(page).getByText("Showing one team.")).toBeVisible();
  await page.getByLabel("Network").selectOption("x");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(`/admin/failed-posts?team_id=${TEAM_A}&platform=x`);
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole("link", { name: "All teams" }).click();
  await expect(page).toHaveURL("/admin/failed-posts?platform=x");

  // Nothing matches: said in words, with no table.
  await page.goto("/admin/failed-posts?platform=tiktok");
  await expect(main(page).getByText("No failed post matches these filters.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);

  // Paging keeps the filters, and a reload keeps the page.
  await page.goto("/admin/failed-posts?limit=2");
  await expect(rows(page)).toHaveCount(2);
  await expect(main(page).getByText("Showing 1 to 2 of 3")).toBeVisible();
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL("/admin/failed-posts?limit=2&offset=2");
  await expect(rows(page)).toHaveCount(1);
  await page.reload();
  await expect(main(page).getByText("Showing 3 to 3 of 3")).toBeVisible();
});

test("failed posts: a site with none says so, and the overview and the sidebar lead there", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/admin\/failed-posts(\?.*)?$/, (route) => route.fulfill({ json: { total: 0, posts: [] } }));
  await page.goto("/admin");
  await main(page).getByRole("region", { name: "Posts" }).getByRole("link", { name: "See failed posts" }).click();
  await expect(page).toHaveURL("/admin/failed-posts");
  await expect(main(page).getByText("No post has failed to publish.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Failed posts" })).toHaveAttribute("aria-current", "page");
});

test("teams: the table and search", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/teams");
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByRole("columnheader")).toHaveText(["Name", "Owner", "Plan", "Upload storage", "Members", "Accounts", "Posts", "Created"]);
  await expect(rows(page).nth(0).getByRole("rowheader")).toHaveText("Acme");
  await expect(rows(page).nth(0).getByRole("cell")).toHaveText(["a***@ex***.com", /Scheduler and Automation, comped/, /Upload storage: 1.2 GB of 5 GB/, "3", "4", "1,500", "Oct 1, 2026"]);
  await expect(rows(page).nth(1)).toContainText("No owner");
  await expect(main(page).getByText("Showing 1 to 3 of 3")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Search by team name" }).fill("glob");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL("/admin/teams?q=glob");
  await expect(rows(page)).toHaveText([/Globex/]);
  expect(state.asked).toEqual(["teams", "teams?q=glob"]);
});

test("teams: comp a plan, end a comp, and a paid plan offers neither", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/teams");
  await expect(rows(page)).toHaveCount(3);
  // A paid plan is changed in Stripe, not here.
  await expect(rows(page).nth(2)).toContainText("Scheduler, active");
  await expect(rows(page).nth(2).getByRole("button", { name: /Comp|End comp/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Comp Globex" }).click();
  await expect(rows(page).nth(1)).toContainText("Scheduler and Automation, comped");
  await expect(rows(page).nth(1).getByRole("status")).toHaveText("Comped Scheduler and Automation.");
  await page.getByRole("button", { name: "End comp for Acme" }).click();
  const ending = page.getByRole("dialog", { name: "End the comp for Acme?" });
  await expect(ending).toContainText("The free plan stops at once.");
  expect(state.plans).toHaveLength(1);
  await ending.getByRole("button", { name: "Yes, end it" }).click();
  await expect(ending).toHaveCount(0);
  await expect(rows(page).nth(0)).toContainText("Scheduler and Automation, canceled");
  await expect(rows(page).nth(0).getByRole("button", { name: "Comp Acme" })).toBeVisible();

  state.planAnswer = { status: 403, json: { error: "reauth_required" } };
  await page.getByRole("button", { name: "Comp Acme" }).click();
  // brain wants a fresh sign-in: the Confirm it's you dialog asks, and closing it changes nothing.
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Use passkey" })).toBeVisible();
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmYou).toHaveCount(0);
  await expect(rows(page).nth(0).getByRole("alert")).toContainText("You did not confirm it is you");
  expect(state.plans).toEqual(['PUT t2/plan {"plan":"automation"}', "DELETE t1/plan", 'PUT t1/plan {"plan":"automation"}']);
});

test("teams: the upload storage budget is shown and set", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/teams");
  await expect(rows(page)).toHaveCount(3);
  // The env default (no override) and a team with none of its own.
  await expect(rows(page).nth(0)).toContainText("Upload storage: 1.2 GB of 5 GB");
  await expect(rows(page).nth(1)).toContainText("Upload storage: 0 bytes of unlimited");
  const box = (n: number) => rows(page).nth(n).getByLabel("Upload storage budget in bytes, blank for the default, 0 for unlimited");
  await expect(box(0)).toHaveValue("");
  await expect(box(0)).toHaveAttribute("placeholder", "Default");
  await expect(box(2)).toHaveValue("200000000");

  // Bytes, then Save: brain answers the numbers after the change.
  await box(0).fill("2147483648");
  await rows(page).nth(0).getByRole("button", { name: "Save" }).click();
  await expect(rows(page).nth(0).getByRole("status")).toHaveText("Upload storage budget saved: 2 GB.");
  expect(state.storage).toEqual(['PUT t1 {"bytes":2147483648}']);

  // A blank box clears the override, back to brain's default.
  await box(1).fill("");
  await rows(page).nth(1).getByRole("button", { name: "Save" }).click();
  await expect(rows(page).nth(1).getByRole("status")).toHaveText("Budget back to the default.");
  expect(state.storage).toEqual(['PUT t1 {"bytes":2147483648}', 'PUT t2 {"bytes":null}']);

  // Not whole bytes: refused here, before the call.
  await box(0).fill("5 GB");
  await expect(rows(page).nth(0).getByRole("alert")).toContainText("Whole bytes only");
  await expect(rows(page).nth(0).getByRole("button", { name: "Save" })).toBeDisabled();
  expect(state.storage).toHaveLength(2);
});

test("the waitlist shows totals and signups, filtered in ?verified= and searched in ?q=", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/waitlist");
  await expect(page.getByRole("heading", { name: "Signups" })).toBeVisible();
  const total = page.locator("dl > div");
  await expect(total).toHaveText(["Total1,200", "Verified700", "Unverified500", "Invited30", "Signed up12"]);
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).nth(1)).toContainText(masked.w2);
  await expect(rows(page).nth(1)).toContainText("landing");
  await expect(rows(page).nth(1)).toContainText("Nov 1, 2026");
  await expect(rows(page).nth(1)).toContainText("Not verified");
  await expect(rows(page).nth(1)).toContainText("Ann Lee");
  await expect(rows(page).nth(2)).toContainText("Verified Oct 21, 2026");
  await expect(rows(page).nth(2)).toContainText("Approved Oct 22, 2026");
  await expect(rows(page).nth(2)).toContainText("Invite sent Oct 22, 2026");
  await expect(rows(page).nth(0)).not.toContainText("Invite");
  // The table is one page of brain's list; the line under it says what is shown of what matches.
  await expect(main(page).getByText("Showing 1 to 3 of 3")).toBeVisible();
  // An approved entry has nothing left to approve, but its invite can be sent again.
  expect(await menuOf(page, masked.w1)).toEqual(["Resend invite", "Remove"]);
  expect(await menuOf(page, masked.w3)).toEqual(["Approve and send invite (not verified)", "Remove"]);

  const filter = page.getByRole("navigation", { name: "Filter" });
  await filter.getByRole("link", { name: "Verified", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/waitlist\?verified=true$/);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).nth(0)).toContainText(masked.w1);
  await filter.getByRole("link", { name: "Not verified" }).click();
  await expect(page).toHaveURL(/\/admin\/waitlist\?verified=false$/);
  await expect(rows(page).nth(0)).toContainText(masked.w3);
  await expect(filter.getByRole("link", { name: "Not verified" })).toHaveAttribute("aria-current", "true");

  // The search keeps the filter, and the filter keeps the search.
  await page.getByRole("searchbox", { name: "Search by email" }).fill("new@");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL("/admin/waitlist?verified=false&q=new%40");
  await expect(rows(page)).toHaveText([/n\*\*\*@ex\*\*\*\.com/]);
  await filter.getByRole("link", { name: "All" }).click();
  await expect(page).toHaveURL("/admin/waitlist?q=new%40");
  await page.getByRole("searchbox").fill("zzz");
  await page.getByRole("searchbox").press("Enter");
  await expect(main(page).getByText('No signups match "zzz".')).toBeVisible();
  expect(state.asked.filter((a) => a.startsWith("waitlist"))).toEqual([
    "waitlist?limit=50",
    "waitlist?verified=true&limit=50",
    "waitlist?verified=false&limit=50",
    "waitlist?verified=false&q=new%40&limit=50",
    "waitlist?q=new%40&limit=50",
    "waitlist?q=zzz&limit=50",
  ]);
});

test("an unverified entry's Approve says so, and stale entries can be hidden", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/waitlist");
  await page.getByRole("button", { name: `Actions for ${masked.w3}` }).click();
  await expect(page.getByRole("menuitem", { name: "Approve and send invite (not verified)" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Hide stale entries" }).click();
  await expect(page).toHaveURL("/admin/waitlist?hide_stale=true");
  await expect(rows(page)).toHaveCount(2);
  await expect(main(page)).toContainText("Leaving out unverified signups older than 30 days.");
  await page.getByRole("link", { name: "Show stale entries" }).click();
  await expect(rows(page)).toHaveCount(3);
});

test("approve says what happened to the email, for each of brain's three answers", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/waitlist");
  const status = main(page).locator(".waitlist-done");

  await act(page, masked.w3, "Approve and send invite (not verified)");
  await expect(status).toHaveText("Approved ne***@ex***.com and sent the invite email. This email was not verified.");
  await expect(status).toBeFocused();
  // The row changes in place: the badge shows, Approve is gone, the total goes up.
  await expect(rows(page).nth(0)).toContainText("Approved Nov 12, 2026");
  await expect(rows(page).nth(0)).toContainText("Invite sent Nov 12, 2026");
  expect(await menuOf(page, masked.w3)).toEqual(["Resend invite", "Remove"]);
  await expect(page.locator("dl > div").nth(3)).toHaveText("Invited31");

  state.mail = "failed";
  await act(page, masked.w2, "Approve and send invite (not verified)");
  await expect(status).toHaveText(
    "Approved n***@ex***.com, so they can sign up, but the invite email could not be sent. Check that email is set up, then choose Resend invite. This email was not verified.",
  );
  await expect(rows(page).nth(1)).toContainText("Approved Nov 12, 2026");
  // The row says the invite did not go out, and where to look.
  await expect(rows(page).nth(1)).toContainText("Invite email not sent");
  await expect(rows(page).nth(1).getByRole("link", { name: "Email settings" })).toHaveAttribute("href", "/admin/settings/email");
  await expect(page.locator("dl > div").nth(3)).toHaveText("Invited32");
  expect(state.writes).toEqual(["POST w3/approve", "POST w2/approve"]);
});

test("an approved entry whose invite email failed says so and sends it again, asking first only when one went out", async ({ page }) => {
  const state = await brain(page);
  state.mail = "failed";
  await page.goto("/admin/waitlist");
  const status = main(page).locator(".waitlist-done");
  await act(page, masked.w3, "Approve and send invite (not verified)");
  await expect(rows(page).nth(0)).toContainText("Invite email not sent");
  expect(await menuOf(page, masked.w3)).toEqual(["Resend invite", "Remove"]);

  // Still failing: the row keeps saying so, and nothing is asked first.
  state.resend = "failed";
  await act(page, masked.w3, "Resend invite");
  await expect(status).toHaveText("The invite email to ne***@ex***.com could not be sent. Check that email is set up, then choose Resend invite again.");
  await expect(rows(page).nth(0)).toContainText("Invite email not sent");
  // Mail works now: it goes out, and the row shows when.
  state.resend = "sent";
  await act(page, masked.w3, "Resend invite");
  await expect(status).toHaveText("Sent the invite email to ne***@ex***.com.");
  await expect(rows(page).nth(0)).toContainText("Invite sent Nov 20, 2026");
  await expect(rows(page).nth(0)).not.toContainText("Invite email not sent");
  expect(state.writes).toEqual(["POST w3/approve", "POST w3/resend-invite", "POST w3/resend-invite"]);

  // One went out: Resend asks first, and Cancel sends nothing.
  await act(page, masked.w3, "Resend invite");
  await expect(rows(page).nth(0)).toContainText("Send the invite email to ne***@ex***.com again? They got one on Nov 20, 2026.");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: `Actions for ${masked.w3}` })).toBeFocused();
  expect(state.writes).toHaveLength(3);
  await act(page, masked.w3, "Resend invite");
  await page.getByRole("button", { name: "Yes, resend" }).click();
  await expect(status).toHaveText("Sent the invite email to ne***@ex***.com.");
  expect(state.writes).toHaveLength(4);
});

test("an approved entry with no invite on record says not sent, and the daily limit is told", async ({ page }) => {
  const state = await brain(page);
  // w1 was approved and its mail is not on record.
  state.signups[2].invite_sent_at = null;
  state.resend = "limit";
  await page.goto("/admin/waitlist");
  await expect(rows(page).nth(2)).toContainText("Approved Oct 22, 2026");
  await expect(rows(page).nth(2)).toContainText("Invite email not sent");
  await expect(rows(page).nth(2).getByText("Email may not be set up")).toBeVisible();
  await act(page, masked.w1, "Resend invite");
  await expect(main(page).getByRole("alert")).toHaveText("The daily limit of invite emails was reached. Try again tomorrow.");
  await expect(rows(page).nth(2)).toContainText("Invite email not sent");
});

test("approve tells an entry someone else approved meanwhile, and a missing one", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/waitlist");
  await expect(rows(page)).toHaveCount(3);
  // Another admin approved it after this page loaded.
  state.mail = "already_approved";
  await act(page, masked.w3, "Approve and send invite (not verified)");
  await expect(main(page).locator(".waitlist-done")).toHaveText("ne***@ex***.com was already approved. No new invite email was sent. This email was not verified.");
  await expect(rows(page).nth(0)).toContainText("Approved Nov 12, 2026");
  await expect(page.locator("dl > div").nth(3)).toHaveText("Invited30");

  // Another admin removed it: the page says so, and the row and the total follow.
  state.signups = state.signups.filter((s) => s.id !== "w2");
  await act(page, masked.w2, "Approve and send invite (not verified)");
  const alert = main(page).getByRole("alert");
  await expect(alert).toHaveText("Someone else already removed that entry. It is gone from the list.");
  await expect(rows(page)).toHaveText([/ne\*\*\*@ex\*\*\*\.com/, /o\*\*\*@ex\*\*\*\.com/]);
  await expect(page.locator("dl > div")).toHaveText(["Total1,199", "Verified700", "Unverified499", "Invited30", "Signed up12"]);

  // The same for Remove, here of an approved, verified entry.
  state.signups = state.signups.filter((s) => s.id !== "w1");
  await act(page, masked.w1, "Remove");
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(alert).toHaveText("Someone else already removed that entry. It is gone from the list.");
  await expect(rows(page)).toHaveText([/ne\*\*\*@ex\*\*\*\.com/]);
  await expect(page.locator("dl > div")).toHaveText(["Total1,198", "Verified699", "Unverified499", "Invited29", "Signed up12"]);
});

test("approve and remove tell an admin whose rights are gone, in the console's words", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/waitlist");
  await expect(rows(page)).toHaveCount(3);
  await page.route(/\/v1\/admin\/waitlist\/[^/]+(\/approve)?$/, (route) => route.fulfill({ status: 403, json: { error: "forbidden" } }));
  await act(page, masked.w3, "Approve and send invite (not verified)");
  await expect(main(page).getByRole("alert")).toHaveText("You don't have access to the admin panel.");
  await act(page, masked.w2, "Remove");
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(main(page).getByRole("alert")).toHaveText("You don't have access to the admin panel.");
  await expect(rows(page)).toHaveCount(3);
});

test("remove asks first, warns about an approval, and drops the row", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/waitlist");

  // Cancel changes nothing and puts focus back on the row's Actions button.
  await act(page, masked.w2, "Remove");
  await expect(main(page).getByText("Remove n***@ex***.com from the waitlist?")).toBeVisible();
  await expect(main(page).getByText(/takes the approval away/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Yes, remove" })).toBeFocused();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: `Actions for ${masked.w2}` })).toBeFocused();
  expect(state.writes).toEqual([]);
  await expect(rows(page)).toHaveCount(3);

  // An approved, verified entry: the warning, then every total follows.
  await act(page, masked.w1, "Remove");
  await expect(
    main(page).getByText(
      "Remove o***@ex***.com from the waitlist? It is approved: removing it takes the approval away, so this person may no longer be able to sign up.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(main(page).locator(".waitlist-done")).toHaveText("Removed o***@ex***.com from the waitlist.");
  await expect(main(page).locator(".waitlist-done")).toBeFocused();
  await expect(rows(page)).toHaveCount(2);
  await expect(main(page).getByText("o***@ex***.com", { exact: true })).toHaveCount(0);
  await expect(page.locator("dl > div")).toHaveText(["Total1,199", "Verified699", "Unverified500", "Invited29", "Signed up12"]);
  expect(state.writes).toEqual(["DELETE w1"]);
});

test("the waitlist hides every address until its eye is clicked by hand", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const state = await brain(page);
  await page.goto("/admin/waitlist");
  await expect(rows(page)).toHaveCount(3);
  const everything = async () => (await page.content()) + (await page.locator("body").innerText()) + (await page.evaluate(() => document.title));
  const emails = ["newest@example.com", "new@example.com", "old@example.com"];

  // Hidden: the masks show, and no full address is in the page's HTML, its text or any attribute.
  await expect(rows(page).nth(0)).toContainText(masked.w3);
  for (const email of emails) expect(await everything()).not.toContain(email);
  await expect(page.locator("a[href^='mailto:']")).toHaveCount(0);
  // Selecting everything and copying gives masks only.
  await page.getByRole("heading", { name: "Signups" }).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  for (const email of emails) expect(copied).not.toContain(email);

  // The eye is a toggle button next to the address, reached by Tab, pressed with Enter or Space.
  const eye = rows(page).nth(0).getByRole("button", { name: "Show email" });
  await expect(eye).toHaveAttribute("aria-pressed", "false");
  await eye.focus();
  await page.keyboard.press("Enter");
  await expect(rows(page).nth(0)).toContainText("newest@example.com");
  const hide = rows(page).nth(0).getByRole("button", { name: "Hide email" });
  await expect(hide).toHaveAttribute("aria-pressed", "true");
  await expect(hide).toBeFocused();
  // Only that one address is shown.
  expect(await everything()).not.toContain("new@example.com");
  expect(await everything()).not.toContain("old@example.com");
  await page.keyboard.press("Space");
  await expect(rows(page).nth(0)).toContainText(masked.w3);
  expect(await everything()).not.toContain("newest@example.com");

  // Shown, it is only in the page while it is shown, and it is kept nowhere: not in the address, not in the browser's storage.
  await rows(page).nth(1).getByRole("button", { name: "Show email" }).click();
  await expect(rows(page).nth(1)).toContainText("new@example.com");
  expect(page.url()).not.toContain("example.com");
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie]))).not.toContain("example.com");
  await page.reload();
  await expect(rows(page)).toHaveCount(3);
  for (const email of emails) expect(await everything()).not.toContain(email);

  // A new page masks them again: reveal one, go to the next page, come back.
  for (let i = 0; i < 52; i++) state.signups.push(signup(`x${i}`, `extra${i}@example.com`, `2026-09-${String((i % 28) + 1).padStart(2, "0")}T10:00:00Z`));
  await page.goto("/admin/waitlist");
  await rows(page).nth(0).getByRole("button", { name: "Show email" }).click();
  await expect(rows(page).nth(0)).toContainText("newest@example.com");
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL("/admin/waitlist?offset=50");
  await page.getByRole("link", { name: "Previous" }).click();
  await expect(rows(page)).toHaveCount(50);
  expect(await everything()).not.toContain("newest@example.com");
});

// The same mask and the same eye on every admin table that shows an address: Users, Teams, Admins, Reports, and the waitlist's Name.
test("every admin table masks its emails, with an eye that shows one row by hand and nothing kept", async ({ page }) => {
  const state = await brain(page);
  const everything = async () => (await page.content()) + (await page.locator("body").innerText());
  const stored = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie]));

  // Users: user0 is masked, its eye shows it and only it, and a reload masks it again.
  await page.goto("/admin/users?limit=2");
  await expect(rows(page)).toHaveCount(2);
  expect(await everything()).not.toContain("user0@example.com");
  expect(await everything()).not.toContain("user1@example.com");
  const eye = rows(page).nth(0).getByRole("button", { name: "Show email" });
  await expect(eye).toHaveAttribute("aria-pressed", "false");
  await eye.click();
  await expect(rows(page).nth(0)).toContainText("user0@example.com");
  expect(await everything()).not.toContain("user1@example.com");
  expect(page.url()).not.toContain("example.com");
  expect(await stored()).not.toContain("example.com");
  await rows(page).nth(0).getByRole("button", { name: "Hide email" }).click();
  expect(await everything()).not.toContain("user0@example.com");
  await rows(page).nth(0).getByRole("button", { name: "Show email" }).click();
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  expect(await everything()).not.toContain("user0@example.com");
  // Search works on the real value: the box takes a real address, and the address carries it, not the mask.
  await page.getByRole("searchbox", { name: "Search by name or email" }).fill("user0@example.com");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users\?.*q=user0%40example\.com/);
  await expect(rows(page).nth(0)).toContainText("us***@ex***.com");

  // Teams: the owner is masked, a team with no owner has no eye.
  await page.goto("/admin/teams");
  await expect(rows(page)).toHaveCount(3);
  expect(await everything()).not.toContain("ada@example.com");
  expect(await everything()).not.toContain("bob@example.com");
  await expect(rows(page).nth(1).getByRole("button", { name: /email$/ })).toHaveCount(0);
  await rows(page).nth(0).getByRole("button", { name: "Show email" }).click();
  await expect(rows(page).nth(0)).toContainText("ada@example.com");
  expect(await everything()).not.toContain("bob@example.com");

  // Admins: each address masked, the Remove button and its question named by the mask too.
  await page.goto("/admin/admins");
  const admins = page.getByRole("region", { name: "Admins" }).getByRole("listitem");
  await expect(admins).toHaveCount(3);
  // The page's own header names the signed-in admin, so the list is read on its own.
  const listText = async () => (await admins.evaluateAll((els) => els.map((el) => el.outerHTML + el.textContent).join(" ")));
  for (const email of ["me@example.com", "owner@example.com", "ann@example.com"]) expect(await listText()).not.toContain(email);
  await admins.nth(2).getByRole("button", { name: "Show email" }).click();
  await expect(admins.nth(2)).toContainText("ann@example.com");
  await expect(admins.nth(2).getByRole("button", { name: "Remove ann@example.com" })).toBeVisible();
  expect(await listText()).not.toContain("me@example.com");
  expect(await listText()).not.toContain("owner@example.com");
  expect(state.adminWrites).toEqual([]);

  // The waitlist's Name column: a name that is an address is masked and a plain name is not.
  state.signups[0] = { ...state.signups[0], name: "typed.name@example.org" };
  await page.goto("/admin/waitlist");
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).nth(0)).toContainText("ty***@ex***.org");
  await expect(rows(page).nth(1)).toContainText("Ann Lee");
  expect(await everything()).not.toContain("typed.name@example.org");
  await rows(page).nth(0).getByRole("button", { name: "Show email" }).last().click();
  await expect(rows(page).nth(0)).toContainText("typed.name@example.org");
  await expect(rows(page).nth(0)).toContainText("newest@example.com");
  await page.reload();
  await expect(rows(page)).toHaveCount(3);
  expect(await everything()).not.toContain("typed.name@example.org");
});

test("the waitlist pages with Previous and Next, in the address, with its filter and search", async ({ page }) => {
  const state = await brain(page);
  // 57 signups in all (the 3 of the mock and 54 more), newest first.
  for (let i = 0; i < 54; i++) state.signups.push(signup(`x${i}`, `extra${String(i).padStart(2, "0")}@example.com`, `2026-09-01T${String(i % 24).padStart(2, "0")}:${String(Math.floor(i / 24)).padStart(2, "0")}:00Z`, "2026-09-02T10:00:00Z"));
  await page.goto("/admin/waitlist");
  await expect(rows(page)).toHaveCount(50);
  await expect(main(page).getByText("Showing 1 to 50 of 57")).toBeVisible();
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages.getByRole("link", { name: "Previous" })).toHaveCount(0);

  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL("/admin/waitlist?offset=50");
  await expect(rows(page)).toHaveCount(7);
  await expect(main(page).getByText("Showing 51 to 57 of 57")).toBeVisible();
  await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);
  // Back and Forward keep the page, and a reload stays on it.
  await page.reload();
  await expect(main(page).getByText("Showing 51 to 57 of 57")).toBeVisible();
  await pages.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL("/admin/waitlist");
  await expect(main(page).getByText("Showing 1 to 50 of 57")).toBeVisible();
  await page.goBack();
  await expect(main(page).getByText("Showing 51 to 57 of 57")).toBeVisible();

  // A filter or a search starts at the first page again; the next page keeps both.
  await page.getByRole("navigation", { name: "Filter" }).getByRole("link", { name: "Verified", exact: true }).click();
  await expect(page).toHaveURL("/admin/waitlist?verified=true");
  await expect(main(page).getByText("Showing 1 to 50 of 55")).toBeVisible();
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL("/admin/waitlist?verified=true&offset=50");
  await expect(main(page).getByText("Showing 51 to 55 of 55")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search by email" }).fill("extra1");
  await page.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL("/admin/waitlist?verified=true&q=extra1");
  await expect(main(page).getByText("Showing 1 to 10 of 10")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0);
  expect(state.asked.at(-1)).toBe("waitlist?verified=true&q=extra1&limit=50");

  // A page past the end says so and links back to the last page with rows.
  await page.goto("/admin/waitlist?offset=500");
  await expect(main(page).getByText("No signups on this page.")).toBeVisible();
  await expect(main(page).getByText("Showing 0 of 57")).toBeVisible();
  await pages.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL("/admin/waitlist?offset=50");
  // A hand-edited page size brain would refuse is replaced by the default, and a small one is kept.
  await page.goto("/admin/waitlist?limit=9999&offset=-3");
  await expect(rows(page)).toHaveCount(50);
  await page.goto("/admin/waitlist?limit=20");
  await expect(main(page).getByText("Showing 1 to 20 of 57")).toBeVisible();
  await expect(pages.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/admin/waitlist?limit=20&offset=20");
});

test("removing a row on a page with more behind it pulls the next row up, and the page links follow", async ({ page }) => {
  const state = await brain(page);
  for (let i = 0; i < 52; i++) state.signups.push(signup(`x${i}`, `extra${String(i).padStart(2, "0")}@example.com`, `2026-09-01T${String(i % 24).padStart(2, "0")}:${String(Math.floor(i / 24)).padStart(2, "0")}:00Z`, "2026-09-02T10:00:00Z"));
  await page.goto("/admin/waitlist");
  await expect(main(page).getByText("Showing 1 to 50 of 55")).toBeVisible();
  await act(page, masked.w2, "Remove");
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(main(page).getByText("Showing 1 to 50 of 54")).toBeVisible();
  await expect(rows(page)).toHaveCount(50);
  await page.getByRole("link", { name: "Next" }).click();
  await expect(main(page).getByText("Showing 51 to 54 of 54")).toBeVisible();
});

test("the row actions menu opens with the keyboard, moves with the arrows and closes with Escape", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/waitlist");
  const actions = page.getByRole("button", { name: `Actions for ${masked.w3}` });
  await expect(actions).toHaveAttribute("aria-haspopup", "menu");
  await expect(actions).toHaveAttribute("aria-expanded", "false");
  await actions.focus();
  await page.keyboard.press("Enter");
  await expect(actions).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("menuitem", { name: "Approve and send invite (not verified)" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Remove" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(actions).toBeFocused();
  // A click elsewhere closes it too, and the menu is not cut off by the table's own scrolling.
  await actions.click();
  const box = await page.getByRole("menu").boundingBox();
  expect(box && box.width > 0 && box.height > 0).toBe(true);
  await page.getByRole("heading", { name: "Signups" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  // Remove still asks first, from the last row too.
  await act(page, masked.w1, "Remove");
  await expect(page.getByRole("button", { name: "Yes, remove" })).toBeFocused();
});

test("the waitlist says what Approve and send invite does", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/waitlist");
  await expect(main(page)).toContainText(
    "Approve and send invite lets one person sign up, whatever the sign-up setting says, and emails them how to start. Resend invite sends that email again. The box above does the same for the oldest verified signups in one batch. Everyone approved counts as Invited.",
  );
});

test("sign-up settings: shows the current rules and saves a domain list", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings");
  const group = page.getByRole("group", { name: "Who can create an account" });
  await expect(group.getByRole("radio")).toHaveCount(3);
  await expect(group.getByRole("radio", { name: /^Closed/ })).toBeChecked();
  await expect(main(page).getByText("Invited people, approved waitlist entries and the owner can always sign up, whatever is chosen here.")).toBeVisible();
  await expect(main(page).getByText("The current setting comes from the server's environment. Saving here takes over from it.")).toBeVisible();
  // The list shows only with the third choice.
  await expect(page.getByRole("textbox", { name: "Domains and addresses" })).toHaveCount(0);

  await group.getByRole("radio", { name: /^Only these domains or addresses/ }).check();
  await page.getByRole("textbox", { name: "Domains and addresses" }).fill("Example.com, acme.io\nada@example.org\nexample.com");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Sign-up settings saved.");
  expect(state.saves).toEqual([{ mode: "domains", domains: ["example.com", "acme.io", "ada@example.org"] }]);
  // brain's answer is shown: the cleaned list, and where it now comes from.
  await expect(page.getByRole("textbox", { name: "Domains and addresses" })).toHaveValue("example.com\nacme.io\nada@example.org");
  await expect(main(page).getByText("The current setting was saved here, and takes the place of the server's environment.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("radio", { name: /^Only these domains or addresses/ })).toBeChecked();
  await expect(page.getByRole("textbox", { name: "Domains and addresses" })).toHaveValue("example.com\nacme.io\nada@example.org");
});

test("sign-up settings: Closed and Open send the saved list, never the hidden draft", async ({ page }) => {
  const state = await brain(page);
  state.settings = { mode: "domains", domains: ["example.com"], source: "saved" };
  await page.goto("/admin/settings");
  const list = page.getByRole("textbox", { name: "Domains and addresses" });
  await expect(list).toHaveValue("example.com");
  // A draft brain would refuse, then another choice hides the box.
  await list.fill("not a domain!");
  await page.getByRole("radio", { name: /^Closed/ }).check();
  await expect(list).toHaveCount(0);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Sign-up settings saved.");
  expect(state.saves).toEqual([{ mode: "closed", domains: ["example.com"] }]);
  // The saved list is back when the third choice is picked again.
  await page.getByRole("radio", { name: /^Only these domains or addresses/ }).check();
  await expect(list).toHaveValue("example.com");
});

test("sign-up settings: opening to everyone asks once more", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings");
  await page.getByRole("radio", { name: /^Open to everyone/ }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(main(page).getByText("Open sign-up to everyone? Anyone will be able to create an account, with no invitation or approval.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Yes, open sign-up" })).toBeFocused();
  expect(state.saves).toEqual([]);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
  expect(state.saves).toEqual([]);

  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Yes, open sign-up" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Sign-up settings saved.");
  expect(state.saves).toEqual([{ mode: "open", domains: [] }]);

  // Already open: saving again has nothing to warn about, and closing never asks.
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => state.saves.length).toBe(2);
  await page.getByRole("radio", { name: /^Closed/ }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => state.saves.length).toBe(3);
  expect(state.saves[2]).toEqual({ mode: "closed", domains: [] });
});

test("sign-up settings: a stale sign-in and brain's refusals are explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings");
  await page.getByRole("radio", { name: /^Only these domains or addresses/ }).check();
  const list = page.getByRole("textbox", { name: "Domains and addresses" });
  await list.fill("example.com");

  state.saveError = { status: 403, error: "reauth_required" };
  await page.getByRole("button", { name: "Save" }).click();
  // brain wants a fresh sign-in: the Confirm it's you dialog asks, and closing it changes nothing.
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Use passkey" })).toBeVisible();
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmYou).toHaveCount(0);
  const alert = main(page).getByRole("alert");
  await expect(alert).toContainText("You did not confirm it is you");
  // Nothing typed is lost.
  await expect(list).toHaveValue("example.com");

  state.saveError = { status: 422, error: "invalid_domains" };
  await list.fill("not a domain");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(alert).toHaveText(
    "That list can't be saved. Give at least one entry and at most 50, each a plain domain like example.com or a full email address.",
  );
  await expect(list).toHaveAttribute("aria-invalid", "true");

  state.saveError = { status: 422, error: "invalid_mode" };
  await page.getByRole("button", { name: "Save" }).click();
  await expect(alert).toHaveText("Pick one of the three choices.");
  await expect(list).not.toHaveAttribute("aria-invalid");

  state.saveError = null;
  await list.fill("example.com");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(main(page).getByRole("status")).toHaveText("Sign-up settings saved.");
  await expect(alert).toHaveCount(0);
});

test("every admin page tells a non-admin they have no access", async ({ page }) => {
  await brain(page, true);
  // brain decides; an admin flag that is stale still gets brain's refusal shown.
  await page.route(/\/v1\/admin\//, (route) => route.fulfill({ status: 403, json: { error: "forbidden" } }));
  for (const path of ["/admin", "/admin/users", "/admin/teams", "/admin/failed-posts", "/admin/waitlist", "/admin/settings", "/admin/settings/apps", "/admin/settings/email", "/admin/admins"]) {
    await page.goto(path);
    await expect(main(page).getByRole("alert")).toHaveText("You don't have access to the admin panel.");
    await expect(page.getByRole("table")).toHaveCount(0);
  }
});

test("a failed load says so on each page", async ({ page }) => {
  await brain(page, true);
  await page.route(/\/v1\/admin\//, (route) => route.fulfill({ status: 500, json: { error: "internal" } }));
  for (const [path, what] of [
    ["/admin", "The overview"],
    ["/admin/users", "The users"],
    ["/admin/teams", "The teams"],
    ["/admin/failed-posts", "The failed posts"],
    ["/admin/waitlist", "The waitlist"],
    ["/admin/settings", "The sign-up settings"],
    ["/admin/settings/apps", "The social apps"],
    ["/admin/settings/email", "The email settings"],
    ["/admin/admins", "The admins"],
  ]) {
    await page.goto(path);
    await expect(main(page).getByRole("alert")).toHaveText(`${what} couldn't be loaded. Something went wrong. Try again in a moment.`);
  }
});

test("the invite notice, the resend question and the batch panel fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const state = await brain(page);
  // w1 was approved with no invite on record; w6 got its invite; w4 waits.
  state.signups[2].invite_sent_at = null;
  state.signups.push(
    signup("w4", "first@example.com", "2026-10-01T10:00:00Z", "2026-10-01T12:00:00Z"),
    signup("w6", "sixth@example.com", "2026-10-02T10:00:00Z", "2026-10-02T12:00:00Z", "2026-10-03T08:00:00Z"),
  );
  state.inviteAnswer = { sent: 0, failed: 1, capped: 0, skipped: 0, unsure: 0, failed_signups: [state.signups[3]], unsure_signups: [] };
  await page.goto("/admin/waitlist");
  await expect(rows(page).nth(2)).toContainText("Invite email not sent");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(await fits()).toBe(true);

  // A sent invite asks before it goes again: the question and its buttons are on the screen, and the page does not widen.
  await act(page, "si***@ex***.com", "Resend invite");
  const yes = page.getByRole("button", { name: "Yes, resend" });
  await expect(yes).toBeVisible();
  await expect(yes).toBeInViewport();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeInViewport();
  expect(await fits()).toBe(true);
  await page.getByRole("button", { name: "Cancel" }).click();

  const batch = main(page).getByRole("region", { name: "Invite from the waitlist" });
  await batch.getByRole("button", { name: "Preview" }).click();
  await batch.getByRole("button", { name: "Invite 1 person" }).click();
  const panel = main(page).getByRole("region", { name: "Invite emails that did not go out" });
  await expect(panel).toBeVisible();
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  for (const b of await panel.getByRole("button").all()) {
    const r = (await b.boundingBox())!;
    expect(r.x + r.width).toBeLessThanOrEqual(390);
  }
  expect(await fits()).toBe(true);
});

test("the tables scroll sideways at phone width instead of widening the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await brain(page);
  for (const path of ["/admin/users", "/admin/teams", "/admin/failed-posts", "/admin/waitlist"]) {
    await page.goto(path);
    await expect(rows(page).first()).toBeVisible();
    const box = page.locator(".card.overflow-x-auto");
    expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  for (const path of ["/admin", "/admin/settings", "/admin/settings/apps", "/admin/settings/email", "/admin/admins"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("the admin previews a batch of the oldest verified signups, then confirms it once", async ({ page }) => {
  const state = await brain(page);
  state.signups.push(
    signup("w5", "second@example.com", "2026-10-02T10:00:00Z", "2026-10-03T08:00:00Z"),
    signup("w4", "first@example.com", "2026-10-01T10:00:00Z", "2026-10-01T12:00:00Z"),
    signup("w6", "third@example.com", "2026-10-03T10:00:00Z", "2026-10-04T08:00:00Z"),
  );
  await page.goto("/admin/waitlist");
  const card = main(page).getByRole("region", { name: "Invite from the waitlist" });
  await expect(card).toBeVisible();
  // Nothing is asked until the admin previews, and nobody is invited by a preview.
  expect(state.asked.filter((a) => a.startsWith("waitlist-invites"))).toEqual([]);
  await card.getByLabel("How many").fill("2");
  await card.getByRole("button", { name: "Preview" }).click();
  await expect(card.getByRole("listitem")).toHaveText(["fi***@ex***.com joined Oct 1, 2026", "se***@ex***.com joined Oct 2, 2026"]);
  await expect(card).toContainText("2 of 3 verified signups waiting would be invited, oldest first. 98 invite emails are left today.");
  expect(state.invited).toEqual([]);

  // Changing the number drops the stale preview; the confirm button names exactly who is invited.
  await card.getByLabel("How many").fill("1");
  await expect(card.getByRole("listitem")).toHaveCount(0);
  await card.getByRole("button", { name: "Preview" }).click();
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("listitem")).toHaveCount(0);

  await card.getByLabel("How many").fill("2");
  await card.getByRole("button", { name: "Preview" }).click();
  await card.getByRole("button", { name: "Invite 2 people" }).click();
  await expect(main(page).locator(".waitlist-done")).toHaveText("Invited 2 people.");
  expect(state.invited).toEqual([["w4", "w5"]]);
  // The list and the totals are read again: both now show their approval.
  await expect(rows(page).filter({ hasText: "fi***@ex***.com" })).toContainText("Approved Nov 27, 2026");
  await expect(card.getByRole("listitem")).toHaveCount(0);
});

test("a batch says what was skipped, capped or not mailed, and asks for a fresh sign-in when needed", async ({ page }) => {
  const state = await brain(page);
  state.signups.push(signup("w4", "first@example.com", "2026-10-01T10:00:00Z", "2026-10-01T12:00:00Z"));
  await page.goto("/admin/waitlist");
  const card = main(page).getByRole("region", { name: "Invite from the waitlist" });
  state.inviteAnswer = { sent: 1, failed: 2, capped: 3, skipped: 4, unsure: 5 };
  await card.getByRole("button", { name: "Preview" }).click();
  await card.getByRole("button", { name: "Invite 1 person" }).click();
  await expect(main(page).locator(".waitlist-done")).toHaveText(
    "Invited 1 person. 4 had been invited already, so no second email went out. 3 must wait: the daily limit of invite emails was reached. Invite them tomorrow. 5 invite emails may have been sent (the mail service did not answer in time). Those people are approved. Check their inbox or the mail provider's log before you choose Resend invite, so nobody gets two. 2 could not be emailed. Check that email is set up, then choose Resend invite on their row.",
  );

  await page.unroute(/\/v1\/admin\/waitlist-invites(\?.*)?$/);
  await page.route(/\/v1\/admin\/waitlist-invites(\?.*)?$/, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 403, json: { error: "reauth_required" } })
      : route.fulfill({ json: { eligible: 1, left_today: 100, selected: [signup("w4", "first@example.com", "2026-10-01T10:00:00Z", "2026-10-01T12:00:00Z")] } }),
  );
  await card.getByRole("button", { name: "Preview" }).click();
  await card.getByRole("button", { name: "Invite 1 person" }).click();
  // brain wants a fresh sign-in: the Confirm it's you dialog asks, and closing it changes nothing.
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Use passkey" })).toBeVisible();
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmYou).toHaveCount(0);
  await expect(main(page).getByRole("alert")).toContainText("You did not confirm it is you");
});

test("a batch names whose invite email did not go out, keeps their approval and resends each one from the panel", async ({ page }) => {
  const state = await brain(page);
  state.signups.push(signup("w4", "first@example.com", "2026-10-01T10:00:00Z", "2026-10-01T12:00:00Z"), signup("w5", "second@example.com", "2026-10-02T10:00:00Z", "2026-10-03T08:00:00Z"));
  await page.goto("/admin/waitlist");
  const batch = main(page).getByRole("region", { name: "Invite from the waitlist" });
  const panel = main(page).getByRole("region", { name: "Invite emails that did not go out" });
  await expect(panel).toHaveCount(0);
  const [w4, w5] = [state.signups[3], state.signups[4]];
  state.inviteAnswer = {
    sent: 0,
    failed: 1,
    capped: 0,
    skipped: 0,
    unsure: 1,
    failed_signups: [{ ...w4, approved_at: "2026-11-27T09:00:00Z", invite_sent_at: null, invite_unsure_at: null }],
    unsure_signups: [{ ...w5, approved_at: "2026-11-27T09:00:00Z", invite_sent_at: null, invite_unsure_at: "2026-11-27T09:05:00Z" }],
  };
  await batch.getByLabel("How many").fill("2");
  await batch.getByRole("button", { name: "Preview" }).click();
  await batch.getByRole("button", { name: "Invite 2 people" }).click();
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: "Email settings" })).toHaveAttribute("href", "/admin/settings/email");
  await expect(panel).toContainText("fi***@ex***.com");
  await expect(panel).toContainText("se***@ex***.com");
  await expect(panel).not.toContainText("first@example.com");
  // Both are approved; no button invites them again, and their rows say what a single approve says.
  await expect(panel).toContainText("They are approved and can sign up");
  await expect(panel.getByRole("button", { name: /again/ })).toHaveCount(0);
  await expect(rows(page).filter({ hasText: "fi***@ex***.com" })).toContainText("Approved Nov 27, 2026");
  await expect(rows(page).filter({ hasText: "fi***@ex***.com" })).toContainText("Invite email not sent");
  // The unsure one says it may have been sent and what to check first.
  await expect(panel).toContainText("may have been sent");
  await expect(panel).toContainText("Check their inbox or the mail provider's log");
  await expect(rows(page).filter({ hasText: "se***@ex***.com" })).toContainText("Invite email unconfirmed");

  // Each is resent from here, by its own id, and leaves the panel once its mail went out.
  state.resend = "sent";
  await panel.getByRole("button", { name: "Resend invite to se***@ex***.com" }).click();
  await expect(main(page).locator(".waitlist-done")).toHaveText("Sent the invite email to se***@ex***.com.");
  await expect(panel).not.toContainText("se***@ex***.com");
  expect(state.writes).toContain("POST w5/resend-invite");
  await panel.getByRole("button", { name: "Resend invite to fi***@ex***.com" }).click();
  await expect(main(page).locator(".waitlist-done")).toHaveText("Sent the invite email to fi***@ex***.com.");
  expect(state.writes).toContain("POST w4/resend-invite");
  await expect(panel).toHaveCount(0);
  expect(state.invited).toEqual([["w4", "w5"]]);
});

test("an approval or a resend the mail service did not answer says the invite may have been sent, and asks before another", async ({ page }) => {
  const state = await brain(page);
  state.mail = "unsure";
  await page.goto("/admin/waitlist");
  const status = main(page).locator(".waitlist-done");
  await act(page, masked.w3, "Approve and send invite (not verified)");
  await expect(status).toHaveText(
    "Approved ne***@ex***.com, so they can sign up. The invite email may already have been sent: the mail service did not answer in time. Check their inbox or the mail provider's log before you choose Resend invite, so they do not get it twice. This email was not verified.",
  );
  await expect(rows(page).nth(0)).toContainText("Invite email unconfirmed");
  await expect(rows(page).nth(0)).not.toContainText("Invite email not sent");

  // Reloading still says so: brain kept the unsure time on the signup.
  await page.reload();
  await expect(rows(page).nth(0)).toContainText("Invite email unconfirmed");
  await expect(rows(page).nth(0)).not.toContainText("Invite email not sent");

  // A resend asks first, because the mail may be out already.
  await act(page, masked.w3, "Resend invite");
  await expect(rows(page).nth(0)).toContainText("The invite email to ne***@ex***.com may already have been sent.");
  expect(state.writes).toEqual(["POST w3/approve"]);
  await page.getByRole("button", { name: "Cancel" }).click();

  state.resend = "unsure";
  await act(page, masked.w3, "Resend invite");
  await page.getByRole("button", { name: "Yes, resend" }).click();
  await expect(status).toHaveText(
    "The invite email to ne***@ex***.com may already have been sent: the mail service did not answer in time. Check their inbox or the mail provider's log before you choose Resend invite again, so they do not get it twice.",
  );
  await expect(rows(page).nth(0)).toContainText("Invite email unconfirmed");

  state.resend = "sent";
  await act(page, masked.w3, "Resend invite");
  await page.getByRole("button", { name: "Yes, resend" }).click();
  await expect(status).toHaveText("Sent the invite email to ne***@ex***.com.");
  await expect(rows(page).nth(0)).toContainText("Invite sent Nov 20, 2026");
  await expect(rows(page).nth(0)).not.toContainText("Invite email unconfirmed");
  expect(state.writes).toEqual(["POST w3/approve", "POST w3/resend-invite", "POST w3/resend-invite"]);
});

test("an unconfirmed invite stays unconfirmed after a reload, and clears once a resend goes out", async ({ page }) => {
  const state = await brain(page);
  // w1 was approved and its invite mail may have gone out, with no earlier sent time on record.
  state.signups[2].invite_sent_at = null;
  state.signups[2].invite_unsure_at = "2026-10-22T09:05:00Z";
  await page.goto("/admin/waitlist");
  const row = rows(page).nth(2);
  await expect(row).toContainText("Invite email unconfirmed");
  await expect(row).not.toContainText("Invite email not sent");
  await expect(row).toContainText("may have been sent");
  await expect(row).toContainText("Check their inbox or the mail provider's log before you choose Resend invite");
  await expect(row.getByText("Email may not be set up")).toHaveCount(0);

  // Reloading reads the same unsure time from brain, so it still says so and asks first.
  await page.reload();
  const reloaded = rows(page).nth(2);
  await expect(reloaded).toContainText("Invite email unconfirmed");
  await expect(reloaded).not.toContainText("Invite email not sent");
  await act(page, masked.w1, "Resend invite");
  await expect(reloaded).toContainText("The invite email to o***@ex***.com may already have been sent. Check their inbox or the mail provider's log first. Send it again?");
  expect(state.writes).toEqual([]);

  state.resend = "sent";
  await page.getByRole("button", { name: "Yes, resend" }).click();
  await expect(main(page).locator(".waitlist-done")).toHaveText("Sent the invite email to o***@ex***.com.");
  await expect(rows(page).nth(2)).toContainText("Invite sent Nov 20, 2026");
  await expect(rows(page).nth(2)).not.toContainText("Invite email unconfirmed");
  expect(state.writes).toEqual(["POST w1/resend-invite"]);

  // Reloading again shows the cleared warning too.
  await page.reload();
  await expect(rows(page).nth(2)).toContainText("Invite sent Nov 20, 2026");
  await expect(rows(page).nth(2)).not.toContainText("Invite email unconfirmed");
});

const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test("social apps: Google Drive for media sits under the Google card, with its steps and a status", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/settings/apps");
  const drive = card(page, "Google Drive for media");
  await expect(drive.getByTestId("group-status")).toHaveText("Not set up");
  await expect(drive).toContainText("Picker API key");
  await expect(drive).toContainText("Project number");
  await expect(main(page)).toContainText("https://www.googleapis.com/auth/drive.file");
  await expect(main(page)).toContainText("Google Picker API");
});

test("social apps: a banner, then a card for each network with its steps, redirect URL and status", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await brain(page);
  await page.goto("/admin/settings/apps");
  await expect(page.getByRole("heading", { name: "Social apps", level: 1 })).toBeVisible();
  await expect(main(page)).toContainText(
    "Without an app for a network, nobody can connect an account on it. Create an app on that network and paste its credentials here. Each network needs its own app.",
  );
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText(["Facebook and Instagram", "X", "Google (YouTube and sign-in)", "Google Drive for media"]);

  const meta = card(page, "Facebook and Instagram");
  await expect(meta).toContainText("Not set up");
  await expect(meta.getByRole("listitem")).toContainText([/^Create an app at the Facebook and Instagram developer site\.$/, /^When it asks for a redirect URL, paste this one:/, /^Copy the App ID and the App secret/, /^Press Save\./]);
  await expect(meta.getByRole("link", { name: "Facebook and Instagram developer site" })).toHaveAttribute("href", "https://developers.example.com/meta");
  await expect(meta.getByText("https://api.example.com/connect/meta/callback")).toBeVisible();
  await expect(meta.getByLabel("App ID", { exact: true })).toHaveValue("");
  await expect(meta.getByLabel("App secret", { exact: true })).toHaveAttribute("type", "password");
  await expect(meta.getByLabel("App secret", { exact: true })).toHaveAttribute("required", "");
  await expect(meta.getByLabel("Webhook verify token (optional)", { exact: true })).toBeVisible();
  await expect(meta.getByRole("button", { name: "Remove" })).toHaveCount(0);

  // The server's own settings: the id shows, the secret never, and there is nothing saved here to remove.
  const x = card(page, "X");
  await expect(x).toContainText("Set up from the server's settings");
  await expect(x.getByLabel("Client ID", { exact: true })).toHaveValue("env-x-id");
  await expect(x.getByLabel("Client secret", { exact: true })).toHaveValue("");
  await expect(x.getByLabel("Client secret", { exact: true })).toHaveAttribute("required", "");
  await expect(x.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await expect(x.getByLabel("Webhook verify token (optional)", { exact: true })).toHaveCount(0);
  // It is in use, and only the end of it shows.
  await expect(x).toContainText("(••••••••6789)");

  // Saved here: the secret shows as its mask in a read-only box, and Replace opens an empty one. Google's one app takes two redirect URLs.
  const google = card(page, "Google (YouTube and sign-in)");
  await expect(google).toContainText("Set up from the admin panel");
  await expect(google.getByLabel("Client secret", { exact: true })).toHaveValue("••••••••abcd");
  await expect(google.getByLabel("Client secret", { exact: true })).toHaveAttribute("readonly", "");
  await expect(google.getByLabel("Client secret", { exact: true })).not.toHaveAttribute("required");
  await expect(google.getByRole("button", { name: "Replace Client secret" })).toBeVisible();
  await expect(google).toContainText("paste both of these");
  await expect(google.getByText("https://api.example.com/auth/google/callback")).toBeVisible();
  await expect(google.getByRole("button", { name: "Remove" })).toBeVisible();

  const copy = meta.getByRole("button", { name: "Copy the redirect URL https://api.example.com/connect/meta/callback" });
  await copy.click();
  await expect(copy).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://api.example.com/connect/meta/callback");
});

test("social apps: saving sends the id and secret, and a blank secret keeps the saved one", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/apps");
  const x = card(page, "X");
  await x.getByLabel("Client ID", { exact: true }).fill("  new-x-id ");
  await x.getByRole("button", { name: "Save" }).click();
  // brain would answer client_secret_required, so the box asks for it before any call.
  expect(state.appWrites).toEqual([]);
  await x.getByLabel("Client secret", { exact: true }).fill("s3cr3t");
  await x.getByRole("button", { name: "Save" }).click();
  await expect(x.getByRole("status")).toHaveText("Saved. X can be connected now.");
  expect(state.appWrites).toEqual(['PUT x {"client_id":"new-x-id","client_secret":"s3cr3t"}']);
  await expect(x).toContainText("Set up from the admin panel");
  // A short secret shows only dots; the box is shut, read-only, and holds nothing of what was typed.
  await expect(x.getByLabel("Client secret", { exact: true })).toHaveValue("••••••••");
  await expect(x.getByLabel("Client secret", { exact: true })).toHaveAttribute("readonly", "");
  await expect(x.getByRole("button", { name: "Remove" })).toBeVisible();

  // Only the id changes: the secret is not sent.
  await x.getByLabel("Client ID", { exact: true }).fill("other-id");
  await x.getByRole("button", { name: "Save" }).click();
  await expect(x.getByRole("status")).toHaveText("Saved. X can be connected now.");
  expect(state.appWrites.at(-1)).toBe('PUT x {"client_id":"other-id"}');

  // Meta's webhook verify token goes along only when typed.
  const meta = card(page, "Facebook and Instagram");
  await meta.getByLabel("App ID", { exact: true }).fill("m-id");
  await meta.getByLabel("App secret", { exact: true }).fill("m-secret");
  await meta.getByLabel("Webhook verify token (optional)", { exact: true }).fill("my-hook-word");
  await meta.getByRole("button", { name: "Save" }).click();
  await expect(meta.getByRole("status")).toHaveText("Saved. Facebook and Instagram can be connected now.");
  expect(state.appWrites.at(-1)).toBe('PUT meta {"client_id":"m-id","client_secret":"m-secret","extra":"my-hook-word"}');
  await expect(meta.getByLabel("Webhook verify token (optional)", { exact: true })).toHaveValue("••••••••word");
  await expect(meta.getByLabel("App secret", { exact: true })).toHaveValue("••••••••");
  await meta.getByRole("button", { name: "Save" }).click();
  await expect(meta.getByRole("status")).toHaveText("Saved. Facebook and Instagram can be connected now.");
  expect(state.appWrites.at(-1)).toBe('PUT meta {"client_id":"m-id"}');
});

test("social apps: Remove asks first, then falls back to what the server has", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/apps");
  const google = card(page, "Google (YouTube and sign-in)");
  await google.getByRole("button", { name: "Remove" }).click();
  const ask = page.getByRole("dialog", { name: "Remove the Google (YouTube and sign-in) app?" });
  await expect(ask).toContainText("The saved credentials are deleted.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toHaveCount(0);
  expect(state.appWrites).toEqual([]);
  await google.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
  await expect(google.getByRole("status")).toHaveText("Removed.");
  expect(state.appWrites).toEqual(["DELETE google"]);
  await expect(google).toContainText("Not set up");
  await expect(google.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await expect(google.getByLabel("Client ID", { exact: true })).toHaveValue("");
});

test("social apps: a stale sign-in and brain's refusals are explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/apps");
  const x = card(page, "X");
  await x.getByLabel("Client secret", { exact: true }).fill("s3cr3t");

  state.appError = { status: 403, error: "reauth_required" };
  await x.getByRole("button", { name: "Save" }).click();
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(x.getByRole("alert")).toContainText("You did not confirm it is you");
  // Nothing typed is lost.
  await expect(x.getByLabel("Client secret", { exact: true })).toHaveValue("s3cr3t");

  state.appError = { status: 422, error: "invalid_client_id" };
  await x.getByRole("button", { name: "Save" }).click();
  await expect(x.getByRole("alert")).toHaveText("Check the Client ID. It is one word with no spaces, at most 200 characters.");
  await expect(x.getByLabel("Client ID", { exact: true })).toHaveAttribute("aria-invalid", "true");

  state.appError = { status: 422, error: "invalid_client_secret" };
  await x.getByRole("button", { name: "Save" }).click();
  await expect(x.getByRole("alert")).toHaveText("Check the Client secret. It is one word with no spaces, at most 500 characters.");
  await expect(x.getByLabel("Client secret", { exact: true })).toHaveAttribute("aria-invalid", "true");

  state.appError = null;
  await x.getByRole("button", { name: "Save" }).click();
  await expect(x.getByRole("status")).toHaveText("Saved. X can be connected now.");
  await expect(x.getByRole("alert")).toHaveCount(0);
});

test("admins: who they are, where each comes from, and only the ones named here can go", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/admins");
  await expect(page.getByRole("heading", { name: "Admins", level: 1 })).toBeVisible();
  const rows = page.getByRole("region", { name: "Admins" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("***@ex***.com");
  await expect(rows.nth(0)).toContainText("Set in the server's settings (ADMIN_EMAILS)");
  await expect(rows.nth(1)).toContainText("The owner set in the server's settings (OWNER_EMAIL)");
  await expect(rows.nth(2)).toContainText("Named here");
  // An admin named in the server's settings has an eye to show the address, and no Remove.
  await expect(rows.nth(0).getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(rows.nth(2).getByRole("button", { name: "Remove a***@ex***.com" })).toBeVisible();
  await expect(page.getByTestId("first-user-notice")).toHaveCount(0);
});

test("admins: the first account is told to name an admin", async ({ page }) => {
  const state = await brain(page);
  state.admins = { admins: [{ email: "me@example.com", source: "first_user", removable: false }], notice: "first_user" };
  await page.goto("/admin/admins");
  await expect(page.getByTestId("first-user-notice")).toContainText("Nobody is named as an admin yet, so the first account on this server is the admin.");
  await expect(page.getByRole("region", { name: "Admins" }).getByRole("listitem")).toContainText("The first account on this server");
  await page.getByLabel("Email address").fill("me@example.com");
  await page.getByRole("button", { name: "Add admin" }).click();
  await expect(page.getByRole("status").filter({ hasText: "is an admin now." })).toHaveText("***@ex***.com is an admin now.");
  await expect(page.getByTestId("first-user-notice")).toHaveCount(0);
  expect(state.adminWrites).toEqual(['POST {"email":"me@example.com"}']);
});

test("admins: add one, then remove it after asking", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/admins");
  const rows = page.getByRole("region", { name: "Admins" }).getByRole("listitem");
  await page.getByLabel("Email address").fill("  Bea@Example.com ");
  await page.getByRole("button", { name: "Add admin" }).click();
  await expect(rows).toHaveCount(4);
  await expect(page.getByLabel("Email address")).toHaveValue("");
  expect(state.adminWrites).toEqual(['POST {"email":"Bea@Example.com"}']);

  await page.getByRole("button", { name: "Remove b***@ex***.com" }).click();
  const ask = page.getByRole("dialog", { name: "Remove b***@ex***.com as an admin?" });
  await expect(ask).toContainText("They can no longer open the admin console.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toHaveCount(0);
  expect(state.adminWrites).toHaveLength(1);
  await page.getByRole("button", { name: "Remove b***@ex***.com" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
  await expect(rows).toHaveCount(3);
  expect(state.adminWrites.at(-1)).toBe("DELETE bea@example.com");
});

test("admins: a stale sign-in and brain's refusals are explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/admins");
  await page.getByLabel("Email address").fill("a@b");
  state.adminError = { status: 403, error: "reauth_required" };
  await page.getByRole("button", { name: "Add admin" }).click();
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(main(page).getByRole("alert")).toContainText("You did not confirm it is you");
  await expect(page.getByLabel("Email address")).toHaveValue("a@b");

  state.adminError = { status: 422, error: "invalid_email" };
  await page.getByRole("button", { name: "Add admin" }).click();
  await expect(main(page).getByRole("alert")).toHaveText("That doesn't look like an email address. Check it and try again.");
  await expect(page.getByLabel("Email address")).toHaveAttribute("aria-invalid", "true");

  state.adminError = { status: 422, error: "last_admin" };
  await page.getByRole("button", { name: "Remove a***@ex***.com" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("That is the only admin you have named. Name someone else first.");
});

test("the admin home lists what a new server still needs, each step with its page", async ({ page }) => {
  const state = await brain(page);
  state.admins = { admins: [{ email: "me@example.com", source: "first_user", removable: false }], notice: "first_user" };
  state.apps = state.apps.map((a) => ({ ...a, configured: false, source: "none" }));
  state.mailSettings = emailGroup("log");
  state.accounts = 0;
  await page.goto("/admin");
  const list = page.getByTestId("setup-checklist");
  await expect(list.getByRole("heading", { name: "Set up your server" })).toBeVisible();
  const steps = list.getByRole("listitem");
  await expect(steps).toHaveCount(11);
  await expect(steps.nth(0)).toContainText("Name who runs this server");
  await expect(steps.nth(0)).toContainText("Needs setup");
  await expect(steps.nth(0).getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/admins");
  await expect(steps.nth(1)).toContainText("Decide who can sign up");
  await expect(steps.nth(1).getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings");
  await expect(steps.nth(2)).toContainText("Set up email");
  await expect(steps.nth(2).getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings/email");
  await expect(steps.nth(3)).toContainText("Set up a social network");
  await expect(steps.nth(3).getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings/apps");
  await expect(steps.nth(4)).toContainText("Choose where media is kept");
  await expect(steps.nth(4).getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings/storage");
  await expect(steps.nth(7)).toContainText("Terms, retention and upload size (optional)");
  await expect(steps.nth(7).getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings/server");
  await expect(steps.nth(8)).toContainText("Back up your server");
  await expect(steps.nth(8)).toContainText("Optional");
  await expect(steps.nth(8).getByRole("link", { name: "Read the guide: Back up your server" })).toHaveAttribute("href", "/docs/self-hosted/operate");
  // Naming an admin ticks the first step, and a network with an app the second.
  await steps.nth(0).getByRole("link", { name: /Set up/ }).click();
  await page.getByLabel("Email address").fill("me@example.com");
  await page.getByRole("button", { name: "Add admin" }).click();
  await expect(page.getByRole("status").filter({ hasText: "is an admin now." })).toBeVisible();
  await page.getByRole("navigation", { name: "App" }).getByRole("link", { name: "Overview" }).click();
  await expect(page.getByTestId("setup-checklist").getByRole("listitem").nth(0)).toContainText("Done");
  await expect(page.getByTestId("setup-checklist").getByRole("listitem").nth(2)).toContainText("Needs setup");
  await expect(page.getByTestId("setup-checklist").getByRole("listitem").nth(3)).toContainText("Needs setup");
});

test("the admin home says so when everything is set up", async ({ page }) => {
  const state = await brain(page);
  state.settings = { mode: "closed", domains: [], source: "saved" };
  await page.goto("/admin");
  const list = page.getByTestId("setup-checklist");
  await expect(list).toContainText("Everything this server needs is set up.");
  await expect(list.getByRole("listitem")).toContainText(["Done", "Done", "Done", "Done", "Needs setup", "Needs setup", "Needs setup", "Optional", "Optional"]);
});

test("a private trial can skip email, the network and sign-up, and the banner and the list stay quiet on every page and after a reload", async ({ page }) => {
  const state = await brain(page);
  state.mailSettings = emailGroup("log");
  state.apps = state.apps.map((a) => ({ ...a, configured: false, source: "none" }));
  state.accounts = 0;
  await page.goto("/admin");
  const list = page.getByTestId("setup-checklist");
  await expect(list).toContainText("A few things to set up");
  await list.getByRole("button", { name: "Skip: Set up email" }).click();
  await list.getByRole("button", { name: "Skip: Set up a social network" }).click();
  await list.getByRole("button", { name: "Skip: Decide who can sign up" }).click();
  await expect(list).toContainText("Everything this server needs is set up.");
  await expect(list.getByRole("listitem").filter({ hasText: "Set up email" })).toContainText("Skipped");
  // The server keeps the list, so another browser sees it too.
  expect(state.skipped.sort()).toEqual(["apps", "email", "signup"]);
  // Skipped means skipped on the next page and on a reload, not only here.
  await page.goto("/admin/users");
  await expect(page.getByTestId("setup-banner")).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByTestId("setup-checklist")).toContainText("Everything this server needs is set up.");
  // A skip taken back counts again.
  await page.getByTestId("setup-checklist").getByRole("button", { name: "Undo skip: Set up email" }).click();
  await expect(page.getByTestId("setup-checklist")).toContainText("A few things to set up");
  await expect(page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Set up email" })).toContainText("Needs setup");
});

test("a skip an older version kept in this browser moves to the server on the first load", async ({ page }) => {
  const state = await brain(page);
  state.mailSettings = emailGroup("log");
  await page.addInitScript(() => localStorage.setItem("sr-setup-skipped", JSON.stringify(["email"])));
  await page.goto("/admin");
  await expect(page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Set up email" })).toContainText("Skipped");
  expect(state.skipped).toEqual(["email"]);
  expect(await page.evaluate(() => localStorage.getItem("sr-setup-skipped"))).toBeNull();
});

test("the admin home warns, in a yellow notice, when brain says its addresses or proxy settings look wrong", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin");
  await expect(page.getByTestId("config-warnings")).toHaveCount(0);
  state.configWarnings = ["TRUST_PROXY is not true behind Railway's proxy: every visitor shares one address"];
  await page.reload();
  const notice = page.getByTestId("config-warnings");
  await expect(notice).toContainText("One setting on this server looks wrong");
  await expect(notice).toContainText("TRUST_PROXY is not true behind Railway's proxy");
  await expect(notice.getByRole("link", { name: "how to put it on a domain" })).toHaveAttribute("href", "/docs/self-hosted#domain");
});

test("a server whose .env sets the sign-up rules shows that step as done and the banner does not count it", async ({ page }) => {
  const state = await brain(page);
  // Production decides sign-up through REGISTRATION_DISABLED or SIGNUP_DOMAINS and has saved nothing here.
  state.settings = { mode: "closed", domains: [], source: "env", env_set: true };
  await page.goto("/admin");
  const step = page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Decide who can sign up" });
  await expect(step).toContainText("Done");
  await expect(step).toContainText("Your server's .env decides this");
  await expect(step.getByRole("button")).toHaveCount(0);
  await expect(step.getByRole("link", { name: "Open: Decide who can sign up" })).toHaveAttribute("href", "/admin/settings");
  // The banner is on the app pages, not in the admin area.
  await page.goto("/connections");
  await expect(page.getByTestId("setup-banner")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();
});

test("a server with nothing set in .env and nothing saved still asks who can sign up", async ({ page }) => {
  const state = await brain(page);
  state.settings = { mode: "open", domains: [], source: "env", env_set: false };
  await page.goto("/admin");
  const step = page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Decide who can sign up" });
  await expect(step).toContainText("Needs setup");
  await page.goto("/connections");
  await expect(page.getByTestId("setup-banner")).toContainText("Your server is not fully set up yet: 1 step left.");
});

const stripeWarning = { id: "stripe_without_billing", text: "STRIPE_SECRET_KEY is set but BILLING_ENABLED is not: every team has every plan feature", hidden: false };
const reviewWarning = { id: "review_login_token", text: "REVIEW_LOGIN_TOKEN is set: a link signs in as the demo team's owner; remove it when the app review ends", hidden: false };

test("an admin hides a warning that is right for this server, finds it under hidden warnings, and brings it back with Undo", async ({ page }) => {
  const state = await brain(page);
  state.settings = { mode: "closed", domains: [], source: "saved" };
  state.warningItems = [{ ...stripeWarning }, { ...reviewWarning }];
  await page.goto("/admin");
  const notice = page.getByTestId("config-warnings");
  await expect(notice).toContainText("2 settings on this server look wrong");
  await notice.getByRole("button", { name: "Got it, hide this" }).first().click();
  await expect(notice).toContainText("One setting on this server looks wrong");
  await expect(notice).not.toContainText("STRIPE_SECRET_KEY");
  expect(state.warningWrites).toEqual(["stripe_without_billing true"]);
  // Collapsed until opened; the hidden text is in it with an Undo.
  const hidden = page.getByTestId("hidden-config-warnings");
  await expect(hidden.locator("summary")).toHaveText("1 hidden warning");
  await expect(hidden.getByRole("button", { name: "Undo" })).toBeHidden();
  await hidden.locator("summary").click();
  await expect(hidden).toContainText("STRIPE_SECRET_KEY is set but BILLING_ENABLED is not");
  // The yellow notice, its buttons and the open list read well enough for a screen reader and for contrast.
  const scan = await new AxeBuilder({ page }).include('[data-testid="config-warnings"]').include('[data-testid="hidden-config-warnings"]').analyze();
  expect(scan.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  // It stays hidden on a reload (brain keeps it), and no warning, shown or hidden, makes the banner on the app pages say a step is left.
  await page.reload();
  await expect(page.getByTestId("config-warnings")).toContainText("One setting on this server looks wrong");
  await page.goto("/connections");
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();
  await expect(page.getByTestId("setup-banner")).toHaveCount(0);
  await page.goto("/admin");
  await page.getByTestId("hidden-config-warnings").locator("summary").click();
  await page.getByTestId("hidden-config-warnings").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("config-warnings")).toContainText("2 settings on this server look wrong");
  await expect(page.getByTestId("hidden-config-warnings")).toHaveCount(0);
  expect(state.warningWrites).toEqual(["stripe_without_billing true", "stripe_without_billing false"]);
});

test("with every warning hidden the yellow notice is gone and only the collapsed list is left", async ({ page }) => {
  const state = await brain(page);
  state.warningItems = [{ ...stripeWarning, hidden: true }, { ...reviewWarning, hidden: true }];
  await page.goto("/admin");
  await expect(page.getByTestId("config-warnings")).toHaveCount(0);
  await expect(page.getByTestId("hidden-config-warnings").locator("summary")).toHaveText("2 hidden warnings");
  await expect(page.getByTestId("setup-banner")).toHaveCount(0);
});

test("a hide brain would not save says so and leaves the warning showing", async ({ page }) => {
  const state = await brain(page);
  state.warningItems = [{ ...stripeWarning }];
  state.warningError = true;
  await page.goto("/admin");
  await page.getByTestId("config-warnings").getByRole("button", { name: "Got it, hide this" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "could not be saved" })).toBeVisible();
  await expect(page.getByTestId("config-warnings")).toContainText("STRIPE_SECRET_KEY");
});

test("an older brain's plain lines show with no hide button", async ({ page }) => {
  const state = await brain(page);
  state.configWarnings = ["TRUST_PROXY is not true behind Railway's proxy: every visitor shares one address"];
  await page.goto("/admin");
  await expect(page.getByTestId("config-warnings")).toContainText("TRUST_PROXY is not true");
  await expect(page.getByRole("button", { name: "Got it, hide this" })).toHaveCount(0);
});

test("the warnings and their hide buttons fit a phone: nothing scrolls sideways", async ({ page }) => {
  const state = await brain(page);
  state.warningItems = [{ ...stripeWarning }, { ...reviewWarning }, { id: "web_url_http", text: "WEB_URL is http://very-long-address-that-does-not-break.example.com/with/a/long/path/and/more/and/more while TRUST_PROXY=true", hidden: false }];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  const notice = page.getByTestId("config-warnings");
  await expect(notice.getByRole("button", { name: "Got it, hide this" })).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // Each button is inside the notice, not pushed out of it.
  const box = await notice.boundingBox();
  for (const button of await notice.getByRole("button", { name: "Got it, hide this" }).all()) {
    const b = (await button.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(box!.x);
    expect(b.x + b.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
  }
  await notice.getByRole("button", { name: "Got it, hide this" }).first().click();
  await page.getByTestId("hidden-config-warnings").locator("summary").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("a connected account counts as the network step, with no app saved", async ({ page }) => {
  const state = await brain(page);
  state.apps = state.apps.map((a) => ({ ...a, configured: false, source: "none" }));
  await page.goto("/admin");
  // The overview these tests share counts 7 connected accounts.
  const step = page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Set up a social network" });
  await expect(step).toContainText("Done");
});

test("email: how mail goes now, the steps, and which values come from the server", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/settings/email");
  await expect(page.getByRole("heading", { name: "Email", level: 1 })).toBeVisible();
  await expect(page.getByTestId("mail-status")).toHaveText("Sending mail through Resend");
  await expect(page.getByRole("link", { name: "resend.com" })).toHaveAttribute("href", "https://resend.com");
  // The key in the server's settings shows only its end, with Replace; there is no way to see it.
  await expect(page.getByLabel("Resend API key", { exact: true })).toHaveValue("••••••••1234");
  await expect(page.getByLabel("Resend API key", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: "Replace Resend API key" })).toBeVisible();
  await expect(page.getByText("set in the server's settings; saving one here replaces it.").first()).toBeVisible();
  await expect(page.getByLabel("Send mail from")).toHaveValue("Env <env@example.com>");
  // Nothing is saved here yet, so there is nothing to remove.
  await expect(page.getByRole("button", { name: /^Remove the saved/ })).toHaveCount(0);
});

test("email: saving a key and an address turns mail on, and the key is never sent back", async ({ page }) => {
  const state = await brain(page);
  state.mailSettings = emailGroup("log");
  await page.goto("/admin/settings/email");
  await expect(page.getByTestId("mail-status")).toContainText("Not set up");
  await expect(page.getByRole("button", { name: "Send test email" })).toBeDisabled();
  await page.getByLabel("Resend API key", { exact: true }).fill(" re_live_123 ");
  await page.getByLabel("Send mail from").fill(" Hi <hi@example.com> ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved. Mail uses these settings now.");
  expect(state.settingWrites).toEqual(['PUT {"mail.from":"Hi <hi@example.com>","mail.resend_api_key":"re_live_123"}']);
  await expect(page.getByTestId("mail-status")).toHaveText("Sending mail through Resend");
  // " re_live_123 " is short: only dots.
  await expect(page.getByLabel("Resend API key", { exact: true })).toHaveValue("••••••••");
  await expect(page.getByLabel("Resend API key", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Send mail from")).toHaveValue("Hi <hi@example.com>");
  // Only the address changes: the key is not sent.
  await page.getByLabel("Send mail from").fill("Other <other@example.com>");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(state.settingWrites.at(-1)).toBe('PUT {"mail.from":"Other <other@example.com>"}');
  await expect(page.getByRole("button", { name: "Send test email" })).toBeEnabled();
});

test("email: a saved key can be removed after asking, which turns mail back to the log", async ({ page }) => {
  const state = await brain(page);
  state.mailSettings = emailGroup("resend", { key: { source: "saved", has_value: true, masked: "••••••••5678" }, from: { source: "saved", has_value: true, value: "hi@example.com" } });
  await page.goto("/admin/settings/email");
  await page.getByRole("button", { name: "Remove the saved Resend key" }).click();
  const ask = page.getByRole("dialog", { name: "Remove the saved Resend key?" });
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(state.settingWrites).toEqual([]);
  await page.getByRole("button", { name: "Remove the saved Resend key" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByTestId("mail-status")).toContainText("Not set up");
  expect(state.settingWrites).toEqual(["DELETE mail.resend_api_key"]);
});

test("email: the test email goes to the admin's own address by default and says how it went", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/email");
  await expect(page.getByLabel("Send it to")).toHaveValue("me@example.com");
  await page.getByRole("button", { name: "Send test email" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Test email sent" })).toContainText("Test email sent to me@example.com. Check that inbox");
  expect(state.settingWrites).toEqual(["TEST me@example.com"]);

  state.settingError = { status: 502, error: "mail_failed" };
  await page.getByLabel("Send it to").fill("you@example.com");
  await page.getByRole("button", { name: "Send test email" }).click();
  await expect(main(page).getByRole("alert")).toContainText("The mail provider did not take the test email.");
});

test("email: a stale sign-in and brain's refusals are explained, and nothing typed is lost", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/email");
  await page.getByRole("button", { name: "Replace Resend API key" }).click();
  await page.getByLabel("Resend API key", { exact: true }).fill("re_live_123");
  state.settingError = { status: 403, error: "reauth_required" };
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("You did not confirm it is you");
  await expect(page.getByLabel("Resend API key", { exact: true })).toHaveValue("re_live_123");

  state.settingError = { status: 422, error: "mail_from_required" };
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toHaveText("Add the address mail comes from. Your mail provider needs it.");
  await expect(page.getByLabel("Send mail from")).toHaveAttribute("aria-invalid", "true");

  state.settingError = { status: 422, error: "invalid_value" };
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("Check what you typed.");
});

test("storage: the disk is in use until a bucket is saved, and the keys are secrets", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/settings/storage");
  await expect(page.getByRole("heading", { name: "Media storage", level: 1 })).toBeVisible();
  await expect(page.getByTestId("group-status")).toHaveText("Using the server's disk");
  await expect(page.getByTestId("restart-pending")).toHaveCount(0);
  await expect(page.getByLabel("Bucket name")).toHaveValue("");
  await expect(page.getByLabel("Secret access key", { exact: true })).toHaveAttribute("type", "password");
  await expect(page.getByLabel("Endpoint", { exact: true })).toHaveAttribute("type", "text");
  await expect(page.getByText("Takes effect after the server restarts.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Remove the saved/ })).toHaveCount(0);
});

test("storage: saving a bucket says a restart is due, sends the keys only once typed, and never shows them", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/storage");
  await page.getByLabel("Bucket name").fill(" media ");
  await page.getByLabel("Endpoint", { exact: true }).fill("https://acct.r2.cloudflarestorage.com");
  await page.getByLabel("Access key ID", { exact: true }).fill("AKIA123");
  await page.getByLabel("Secret access key", { exact: true }).fill("s3-secret");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved. Restart the server for this to take effect.");
  expect(state.settingWrites).toEqual([
    'PUT {"storage.s3_bucket":"media","storage.s3_endpoint":"https://acct.r2.cloudflarestorage.com","storage.s3_access_key_id":"AKIA123","storage.s3_secret_access_key":"s3-secret","storage.s3_region":""}',
  ]);
  await expect(page.getByTestId("restart-pending")).toContainText("take effect when the server restarts");
  // The running server still uses its disk until it restarts.
  await expect(page.getByTestId("group-status")).toHaveText("Using the server's disk");
  await expect(page.getByLabel("Secret access key", { exact: true })).toHaveValue("••••••••");
  await expect(page.getByLabel("Secret access key", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Access key ID", { exact: true })).toHaveValue("••••••••");
  await expect(page.getByLabel("Bucket name")).toHaveValue("media");
  // Only the bucket name changes: the keys are not sent.
  await page.getByLabel("Bucket name").fill("other");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(state.settingWrites.at(-1)).toBe('PUT {"storage.s3_bucket":"other","storage.s3_endpoint":"https://acct.r2.cloudflarestorage.com","storage.s3_region":""}');
});

test("storage: a saved value can be removed after asking", async ({ page }) => {
  const state = await brain(page);
  state.storageSettings = storageGroup("bucket", { bucket: { source: "saved", has_value: true, value: "media" } });
  await page.goto("/admin/settings/storage");
  await expect(page.getByTestId("group-status")).toHaveText("Using a bucket");
  await page.getByRole("button", { name: "Remove the saved bucket name" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByLabel("Bucket name", { exact: true })).toHaveValue("");
  expect(state.settingWrites).toEqual(["DELETE storage.s3_bucket"]);
});

test("storage: the test says how it went, and brain's refusals are explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/storage");
  await page.getByRole("button", { name: "Test storage" }).click();
  await expect(page.getByRole("status").filter({ hasText: "works" })).toHaveText("The server's disk works: a test file was written, read and deleted.");
  state.settingError = { status: 502, error: "storage_failed" };
  await page.getByRole("button", { name: "Test storage" }).click();
  await expect(main(page).getByRole("alert")).toContainText("The storage did not take a test file.");
  state.settingError = { status: 422, error: "storage_incomplete" };
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("A bucket needs all of its address");
});

test("ai: the server's key is a secret, a save sends it only once typed, and it works at once", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/ai");
  await expect(page.getByRole("heading", { name: "AI", level: 1 })).toBeVisible();
  await expect(page.getByTestId("group-status")).toHaveText("No AI key: teams must bring their own");
  await expect(page.getByLabel("Anthropic API key", { exact: true })).toHaveAttribute("type", "password");
  await expect(page.getByTestId("restart-pending")).toHaveCount(0);
  await expect(page.getByText("Takes effect after the server restarts.")).toHaveCount(0);
  await page.getByLabel("Anthropic API key", { exact: true }).fill(" sk-ant-123 ");
  await page.getByLabel("AI calls a team may use each day").fill("50");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved.");
  expect(state.settingWrites).toEqual(['PUT {"ai.anthropic_api_key":"sk-ant-123","ai.daily_cap":"50"}']);
  await expect(page.getByTestId("group-status")).toHaveText("The server has an AI key");
  await expect(page.getByLabel("Anthropic API key", { exact: true })).toHaveValue("••••••••");
  await expect(page.getByLabel("Anthropic API key", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("AI calls a team may use each day")).toHaveValue("50");
  await page.getByLabel("AI calls a team may use each day").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(state.settingWrites.at(-1)).toBe('PUT {"ai.daily_cap":""}');
  await page.getByRole("button", { name: "Remove the saved anthropic api key" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByTestId("group-status")).toHaveText("No AI key: teams must bring their own");
  expect(state.settingWrites.at(-1)).toBe("DELETE ai.anthropic_api_key");
});

test("settings: a saved secret shows only its mask, Replace opens an empty box, and nothing of it is sent unless typed", async ({ page }) => {
  const state = await brain(page);
  state.aiSettings = aiGroup({ key: { source: "saved", has_value: true, masked: "••••••••wxyz" } });
  await page.goto("/admin/settings/ai");
  const key = page.getByLabel("Anthropic API key", { exact: true });
  await expect(key).toHaveValue("••••••••wxyz");
  await expect(key).toHaveAttribute("readonly", "");
  // Nothing on the page can show or copy the secret.
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /show|reveal|copy/i })).toHaveCount(0);
  // A save with the box shut leaves the key out, so brain keeps the stored one.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(state.settingWrites).toEqual(['PUT {"ai.daily_cap":""}']);
  // Replace opens an empty box with the cursor in it; Cancel goes back to the mask.
  await page.getByRole("button", { name: "Replace Anthropic API key" }).click();
  await expect(key).toHaveValue("");
  await expect(key).toHaveAttribute("type", "password");
  await expect(key).toBeFocused();
  await page.getByRole("button", { name: "Keep the saved Anthropic API key" }).click();
  await expect(key).toHaveValue("••••••••wxyz");
  // A new value is sent once typed, and only its end shows afterwards.
  await page.getByRole("button", { name: "Replace Anthropic API key" }).click();
  await key.fill("sk-ant-brand-new-9999");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(key).toHaveValue("••••••••9999");
  expect(state.settingWrites.at(-1)).toBe('PUT {"ai.anthropic_api_key":"sk-ant-brand-new-9999","ai.daily_cap":""}');
  expect(await page.locator("body").innerText()).not.toContain("brand-new");
});

test("settings: a long identifier such as a Sentry DSN is shortened until its eye is pressed", async ({ page }) => {
  const state = await brain(page);
  const dsn = "https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/2";
  state.monitoringSettings = monitoringGroup({ source: "saved", has_value: true, value: dsn });
  await page.goto("/admin/settings/monitoring");
  const box = page.getByLabel("Sentry DSN", { exact: true });
  await expect(box).toHaveValue("https://0123…cdef@o1.ingest.sentry.io/2");
  await expect(box).toHaveAttribute("readonly", "");
  await page.getByRole("button", { name: "Show Sentry DSN" }).click();
  await expect(box).toHaveValue(dsn);
  await page.getByRole("button", { name: "Hide Sentry DSN" }).click();
  await expect(box).toHaveValue("https://0123…cdef@o1.ingest.sentry.io/2");
});

test("ai: brain's refusal of a value is explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/ai");
  state.settingError = { status: 422, error: "invalid_value" };
  await page.getByLabel("AI calls a team may use each day").fill("many");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("the limit is a whole number from 0 to 100000");
});

test("billing: the switch is a checkbox that asks first both ways, the Stripe key stays a secret, and no restart is due", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/billing");
  await expect(page.getByRole("heading", { name: "Billing", level: 1 })).toBeVisible();
  await expect(page.getByTestId("group-status")).toHaveText("Not charging: nothing is limited");
  const charge = page.getByRole("checkbox", { name: "Charge for plans" });
  await expect(charge).not.toBeChecked();
  await expect(page.getByLabel("Stripe secret key", { exact: true })).toHaveAttribute("type", "password");
  await charge.check();
  await page.getByLabel("Stripe secret key", { exact: true }).fill("sk_test_123");
  await page.getByLabel("Scheduler plan, monthly price").fill("price_s1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const ask = page.getByRole("dialog", { name: "Save this change?" });
  await expect(ask).toContainText("A team without one can't publish");
  expect(state.settingWrites).toEqual([]);
  await ask.getByRole("button", { name: "Yes, save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved.");
  expect(state.settingWrites).toEqual(['PUT {"billing.enabled":"true","billing.stripe_secret_key":"sk_test_123","billing.price_scheduler":"price_s1"}']);
  await expect(page.getByTestId("restart-pending")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Charge for plans" })).toBeChecked();
  await expect(page.getByLabel("Stripe secret key", { exact: true })).toHaveValue("••••••••");
  // Unticked, it is saved as false.
  await page.getByRole("checkbox", { name: "Charge for plans" }).uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(ask).toContainText("keep charging in Stripe until you cancel them there");
  await ask.getByRole("button", { name: "Yes, save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(state.settingWrites.at(-1)).toBe('PUT {"billing.enabled":"false","billing.price_scheduler":"price_s1"}');
});

test("billing: brain's refusal of a value is explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/billing");
  state.settingError = { status: 422, error: "invalid_value" };
  await page.getByLabel("Stripe secret key", { exact: true }).fill("pk_nope");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("The key starts with sk_ or rk_");
  state.settingError = { status: 422, error: "billing_incomplete" };
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("Teams couldn't pay yet");
});

test("site: the Turnstile secret stays hidden, the contact address is saved, and a restart is due", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/site");
  await expect(page.getByRole("heading", { name: "Spam protection and contact", level: 1 })).toBeVisible();
  await expect(page.getByTestId("group-status")).toHaveText("Bot check is off");
  await expect(page.getByLabel("Turnstile secret key", { exact: true })).toHaveAttribute("type", "password");
  await page.getByLabel("Turnstile site key", { exact: true }).fill("0x4AAA");
  await page.getByLabel("Turnstile secret key", { exact: true }).fill("0x4BBB");
  await page.getByLabel("Contact address").fill("help@example.com");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved. Restart the server for this to take effect.");
  expect(state.settingWrites).toEqual(['PUT {"site.turnstile_site_key":"0x4AAA","site.turnstile_secret_key":"0x4BBB","site.contact_to":"help@example.com"}']);
  await expect(page.getByTestId("restart-pending")).toBeVisible();
  await expect(page.getByLabel("Turnstile secret key", { exact: true })).toHaveValue("••••••••");
  await expect(page.getByLabel("Contact address")).toHaveValue("help@example.com");
  state.settingError = { status: 422, error: "invalid_value" };
  await page.getByLabel("Contact address").fill("nope");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("the contact address must be an email address");
});

test("error tracking: off by default, says so plainly, and has nothing to test", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/settings/monitoring");
  await expect(page.getByRole("heading", { name: "Error tracking and updates", level: 1 })).toBeVisible();
  await expect(page.getByTestId("group-status")).toHaveText("Error tracking is off. Nothing is sent anywhere.");
  await expect(main(page)).toContainText("off by default");
  await expect(page.getByRole("heading", { name: "What is sent" })).toBeVisible();
  await expect(main(page)).toContainText("Nothing, until you save an address above.");
  await expect(page.getByRole("link", { name: "What is a DSN? (Sentry's guide)" })).toHaveAttribute("href", "https://docs.sentry.io/concepts/key-terms/dsn-explainer/");
  // A DSN is public by design: its box is plain text, not a password box.
  await expect(page.getByLabel("Sentry DSN", { exact: true })).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Send a test error" })).toBeDisabled();
  await expect(main(page)).toContainText("Save a DSN first.");
  await expect(page.getByRole("button", { name: /^Remove the saved/ })).toHaveCount(0);
});

test("error tracking: saving a DSN turns it on, says what is waiting for a restart, and the test says how it went", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/monitoring");
  await page.getByLabel("Sentry DSN", { exact: true }).fill(" https://abc123@o1.ingest.de.sentry.io/2 ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved. The website and browsers use it within a minute. Restart the API server for it to report too.");
  expect(state.settingWrites).toEqual(['PUT {"monitoring.sentry_dsn":"https://abc123@o1.ingest.de.sentry.io/2"}']);
  await expect(page.getByTestId("group-status")).toHaveText("On, reports go to o1.ingest.de.sentry.io");
  await expect(page.getByTestId("restart-pending")).toContainText("The API server uses it after its next restart.");
  // The address is shown back.
  await expect(page.getByLabel("Sentry DSN", { exact: true })).toHaveValue("https://abc123@o1.ingest.de.sentry.io/2");
  await page.getByRole("button", { name: "Send a test error" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The API server's test error was accepted" })).toHaveText(
    "The API server's test error was accepted by o1.ingest.de.sentry.io (id 0123456789abcdef0123456789abcdef). The API server starts reporting its own errors after its next restart.",
  );
  expect(state.settingWrites.at(-1)).toBe("TEST monitoring");
  // The browser's half is tried too. Here the page's security policy was set before the address was saved, so it cannot reach Sentry, and it says what to do.
  await expect(page.getByTestId("browser-test")).toContainText(/could not reach Sentry|accepted by Sentry/);
});

test("error tracking: a value that is not a DSN is explained, and clearing the box turns it off again", async ({ page }) => {
  const state = await brain(page);
  state.monitoringSettings = monitoringGroup({ source: "saved", has_value: true, value: "https://abc123@o1.ingest.de.sentry.io/2" }, true);
  await page.goto("/admin/settings/monitoring");
  await expect(page.getByTestId("group-status")).toHaveText("On, reports go to o1.ingest.de.sentry.io");
  state.settingError = { status: 422, error: "invalid_value" };
  await page.getByLabel("Sentry DSN", { exact: true }).fill("nope");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("That is not a Sentry DSN.");
  state.settingError = null;
  await page.getByLabel("Sentry DSN", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("group-status")).toHaveText("Error tracking is off. Nothing is sent anywhere.");
  expect(state.settingWrites.at(-1)).toBe('PUT {"monitoring.sentry_dsn":""}');
});

test("error tracking: a DSN from the server's own setting is shown as in use, and a failed test says so", async ({ page }) => {
  const state = await brain(page);
  state.monitoringSettings = monitoringGroup({ source: "env", has_value: true, value: "https://abc123@o1.ingest.de.sentry.io/2" });
  await page.goto("/admin/settings/monitoring");
  await expect(page.getByTestId("group-status")).toHaveText("On, reports go to o1.ingest.de.sentry.io");
  await expect(main(page)).toContainText("The server's own setting is in use; saving a value here replaces it.");
  state.settingError = { status: 502, error: "sentry_failed" };
  await page.getByRole("button", { name: "Send a test error" }).click();
  await expect(main(page).getByRole("alert").first()).toContainText("Sentry did not take the test error.");
});

test("the admin home offers error tracking as optional, lets it be skipped, and never counts it", async ({ page }) => {
  const state = await brain(page);
  state.admins = { admins: [{ email: "me@example.com", source: "first_user", removable: false }], notice: "first_user" };
  state.mailSettings = emailGroup("log");
  await page.goto("/admin");
  const list = page.getByTestId("setup-checklist");
  const step = list.getByRole("listitem").filter({ hasText: "Error tracking (optional)" });
  await expect(step).toContainText("Optional");
  await expect(step).toContainText("nothing is sent anywhere unless you set it up");
  await expect(step.getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings/monitoring");
  await step.getByRole("button", { name: "Skip: Error tracking (optional)" }).click();
  await expect(step).toContainText("Skipped");
  await expect(step.getByRole("button", { name: /^Skip/ })).toHaveCount(0);
  await expect(step.getByRole("link", { name: /Open/ })).toHaveAttribute("href", "/admin/settings/monitoring");
  await page.reload();
  await expect(list.getByRole("listitem").filter({ hasText: "Error tracking (optional)" })).toContainText("Skipped");
});

test("the admin home ticks error tracking once an address is saved", async ({ page }) => {
  const state = await brain(page);
  state.monitoringSettings = monitoringGroup({ source: "saved", has_value: true, value: "https://abc123@o1.ingest.de.sentry.io/2" });
  await page.goto("/admin");
  const step = page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Error tracking (optional)" });
  await expect(step).toContainText("Done");
  await expect(step.getByRole("button", { name: /^Skip/ })).toHaveCount(0);
});

test("the search box finds the error tracking page by its name and by Sentry", async ({ page }) => {
  await brain(page);
  await page.goto("/admin");
  const palette = page.getByRole("dialog", { name: "Search" });
  const mac = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform));
  // Pressed again until the box is there: the key does nothing before the top bar has mounted and started to listen.
  await expect(async () => {
    await page.keyboard.press(mac ? "Meta+k" : "Control+k");
    await expect(palette.getByRole("combobox")).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const typed of ["error tracking", "sentry"]) {
    await palette.getByRole("combobox").fill(typed);
    await expect(palette.getByRole("option", { name: "Error tracking" })).toBeVisible();
  }
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/settings\/monitoring$/);
});

test("check my setup: nothing runs until asked, each line says what to do, the test email goes to the admin, and a phone fits it", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/diagnostics");
  await expect(page.getByRole("heading", { name: "Check my setup", level: 1 })).toBeVisible();
  await expect(page.getByTestId("check-database")).toHaveCount(0);
  expect(state.diagnosticsOrigins).toEqual([]);

  await page.getByRole("button", { name: "Run checks" }).click();
  await expect(page.getByTestId("diagnostics-summary")).toHaveText("1 broken, 1 to look at, 3 fine, 1 not checked.");
  // The page says which address it was opened at, so brain can compare it with WEB_URL.
  expect(state.diagnosticsOrigins).toEqual([new URL(page.url()).origin]);
  const storage = page.getByTestId("check-storage");
  await expect(storage).toContainText("Broken");
  await expect(storage).toContainText("Could not write a test file on the bucket.");
  await expect(storage.getByRole("link", { name: "Open the settings" })).toHaveAttribute("href", "/admin/settings/storage");
  await expect(page.getByTestId("check-webhook").getByRole("link", { name: "Read the guide" })).toHaveAttribute("href", "/docs/self-hosted/start");
  await expect(page.getByTestId("check-backup")).toContainText("Not checked");

  // The stopped loop is named inside the background jobs line.
  await page.getByText("Show the 2 loops").click();
  await expect(page.getByTestId("loop-operator digest")).toContainText("has not run yet, stopped");

  // The test email goes to the admin's own address by default.
  const mail = page.getByTestId("check-mail");
  await expect(mail.getByLabel("Send a test email to")).toHaveValue("me@example.com");
  await mail.getByRole("button", { name: "Send test email" }).click();
  await expect(mail.getByRole("status")).toContainText("Test email sent to me@example.com.");
  expect(state.settingWrites.at(-1)).toBe("TEST me@example.com");

  // Run again: the same page, the same list.
  await page.getByRole("button", { name: "Run checks again" }).click();
  await expect(page.getByTestId("diagnostics-summary")).toHaveText("1 broken, 1 to look at, 3 fine, 1 not checked.");
  expect(state.diagnosticsOrigins).toHaveLength(2);

  // On a phone nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("check my setup: it is in the admin menu and the search, and a refusal says so", async ({ page }) => {
  await brain(page);
  await page.goto("/admin");
  await expect(page.getByRole("navigation").getByRole("link", { name: "Check my setup" })).toHaveAttribute("href", "/admin/settings/diagnostics");
  await page.route(/\/v1\/admin\/diagnostics$/, (route) => route.fulfill({ status: 403, json: { error: "forbidden" } }));
  await page.goto("/admin/settings/diagnostics");
  await page.getByRole("button", { name: "Run checks" }).click();
  await expect(page.getByText("You don't have access to the admin panel.")).toBeVisible();
});

test("server: asked to accept the hosted texts by default, the page says so and warns that they are not the operator's", async ({ page }) => {
  await brain(page);
  await page.goto("/admin/settings/server");
  await expect(page.getByRole("heading", { name: "Server", level: 1 })).toBeVisible();
  await expect(page.getByTestId("group-status")).toHaveText("Asked to accept, but showing the hosted SocialReins texts");
  await expect(page.getByRole("checkbox", { name: /Ask people to accept Terms and Privacy Policy/ })).toBeChecked();
  const warning = page.getByTestId("legal-warning");
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("People are shown texts that are not yours");
  await expect(warning).toContainText("do not describe how your server works");
  // What is in force, in the unit people use, and where it comes from.
  await expect(page.getByTestId("in-use-server.inbox_retention_days")).toHaveText("In use now: 365 days (the default).");
  await expect(page.getByTestId("in-use-server.team_storage_bytes")).toHaveText("In use now: 5 GB (the default).");
  await expect(page.getByTestId("in-use-server.media_max_bytes")).toHaveText("In use now: 1024 MB (the default).");
  await expect(page.getByLabel("Largest video a post may carry (MB)")).toHaveValue("");
});

test("server: saving the operator's own addresses ends the warning and saves them as typed", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/server");
  await page.getByLabel("Your Terms of Service address").fill("https://example.com/terms");
  await page.getByLabel("Your Privacy Policy address").fill("https://example.com/privacy");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  const write = JSON.parse(state.settingWrites[0].replace(/^PUT /, ""));
  expect(write).toMatchObject({ "server.terms_required": "true", "server.terms_url": "https://example.com/terms", "server.privacy_url": "https://example.com/privacy" });
  await expect(page.getByTestId("legal-warning")).toHaveCount(0);
  await expect(page.getByTestId("group-status")).toHaveText("Asked to accept your own Terms and Privacy Policy");
  await expect(page.getByLabel("Your Terms of Service address")).toHaveValue("https://example.com/terms");
});

test("server: switching the question off is allowed and needs no addresses", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/server");
  await page.getByRole("checkbox", { name: /Ask people to accept Terms and Privacy Policy/ }).uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("group-status")).toHaveText("Sign-up does not ask for Terms or a Privacy Policy");
  expect(JSON.parse(state.settingWrites[0].replace(/^PUT /, ""))["server.terms_required"]).toBe("false");
  await expect(page.getByTestId("legal-warning")).toHaveCount(0);
});

test("server: retention, storage and video size are typed in days, GB and MB, saved as brain keeps them, and only the video size waits for a restart", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/server");
  await page.getByLabel("Keep inbox items for this many days (days)").fill("30");
  await page.getByLabel("Upload storage each team may use (GB)").fill("2.5");
  await page.getByLabel("Largest video a post may carry (MB)").fill("500");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // A shorter time deletes more, so it is asked about first, and a no changes nothing.
  const sure = page.getByRole("dialog", { name: "Save this change?" });
  await expect(sure).toContainText("inbox items older than 30 days are deleted for good");
  await expect(sure).toContainText("Today the limit is 365 days.");
  await sure.getByRole("button", { name: "Cancel" }).click();
  await expect(sure).toBeHidden();
  expect(state.settingWrites).toHaveLength(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await sure.getByRole("button", { name: "Yes, save" }).click();
  await expect(page.getByTestId("restart-pending")).toContainText("The API server uses it after its next restart. Everything else here already applies.");
  expect(JSON.parse(state.settingWrites[0].replace(/^PUT /, ""))).toMatchObject({
    "server.inbox_retention_days": "30",
    "server.team_storage_bytes": "2684354560",
    "server.media_max_bytes": "524288000",
  });
  // Shown back in the same units, as saved here.
  await expect(page.getByLabel("Largest video a post may carry (MB)")).toHaveValue("500");
  await expect(page.getByLabel("Upload storage each team may use (GB)")).toHaveValue("2.5");
  await expect(page.getByTestId("in-use-server.inbox_retention_days")).toHaveText("In use now: 30 days (saved here).");
  await expect(page.getByTestId("in-use-server.media_max_bytes")).toHaveText("In use now: 500 MB (saved here).");
});

test("server: a value brain refuses is explained", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/admin/settings/server");
  state.settingError = { status: 422, error: "invalid_value" };
  await page.getByLabel("Your Terms of Service address").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(main(page).getByRole("alert").filter({ hasText: "An address starts with https://" })).toBeVisible();
});

test("the admin home offers the Server page as an optional step, and the search box finds it", async ({ page }) => {
  const state = await brain(page);
  state.admins = { admins: [{ email: "me@example.com", source: "first_user", removable: false }], notice: "first_user" };
  state.mailSettings = emailGroup("log");
  await page.goto("/admin");
  const step = page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Terms, retention and upload size (optional)" });
  await expect(step).toContainText("Optional");
  await expect(step.getByRole("link", { name: /Set up/ })).toHaveAttribute("href", "/admin/settings/server");
  const palette = page.getByRole("dialog", { name: "Search" });
  const mac = await page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform));
  await expect(async () => {
    await page.keyboard.press(mac ? "Meta+k" : "Control+k");
    await expect(palette.getByRole("combobox")).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const typed of ["server", "terms", "retention", "video size"]) {
    await palette.getByRole("combobox").fill(typed);
    await expect(palette.getByRole("option", { name: "Server", exact: true })).toBeVisible();
  }
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/settings\/server$/);
});

test("the admin home ticks the Server step once the addresses are saved", async ({ page }) => {
  const state = await brain(page);
  state.serverSettings = serverGroup({ termsUrl: { source: "saved", has_value: true, value: "https://example.com/terms" }, privacyUrl: { source: "saved", has_value: true, value: "https://example.com/privacy" } });
  await page.goto("/admin");
  const step = page.getByTestId("setup-checklist").getByRole("listitem").filter({ hasText: "Terms, retention and upload size (optional)" });
  await expect(step).toContainText("Done");
});
