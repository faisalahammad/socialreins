import { movesAttention, refreshAttention } from "@/lib/attention-signal";
import { apiUrl, captchaError, type Captcha } from "@/lib/waitlist";
import { MY_TEAM, teamPath } from "@/lib/team-path";
import { createCredential, getCredential, type CreationOptionsJSON, type RequestOptionsJSON } from "@/lib/webauthn";

export type LinkResult = "sent" | "invalid" | Captcha | "rate_limited" | "timeout" | "error";
export type Role = "owner" | "admin" | "member";
// `code` is the team's permanent address: /t/<code>/... (lib/team-path.ts). `slug` is the address the team
// picked for itself, shown instead of the code when set; brain takes either in X-Team and ?team=.
// `public_pages`: posts of the team may have a public page (`/p/<code>`); `newsletter`: those pages offer a sign-up;
// `require_approval`: a member's post waits for an owner or admin to approve it; `comment_digest`: how often owners and admins are mailed the waiting comments (weekly unless set); `nav_counts`: the sidebar shows the number of waiting comments (on unless false); `likes_answer`: a
// like by someone else on a reply we sent answers that comment (off by default).
export type Team = { id: string; name: string; code: string; slug?: string | null; role: Role; public_pages?: boolean; newsletter?: boolean; newsletter_sender?: { name: string; address: string; logo?: string | null } | null; require_approval?: boolean; automations_paused?: boolean; likes_answer?: boolean; nav_counts?: boolean; comment_digest?: "off" | "daily" | "weekly"; utm?: { on?: boolean | null; source?: string | null; medium?: string | null; campaign?: string | null } | null ; short_links?: boolean };
// The version of the Terms of Service and Privacy Policy a person agreed to (`version`), and the one
// brain asks for now (`current`). A new `current` asks everyone again; brain's `users.terms_version`
// is the record.
export type Terms = { accepted: boolean; version: string | null; current: string };
export type User = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  current_team: Team;
  // Site admins see the /admin console; optional until every brain sends it.
  is_admin?: boolean;
  // Optional too: a brain from before the terms has no gate, so this web app can deploy first.
  terms?: Terms;
};
// "not_found": the address names a team the user is not in, or no team at all; brain answers both the same.
export type MeResult = { user: User } | "signed_out" | "not_found" | "error";

// The team this tab is on, by code (never the slug, which may change mid-session; only the first call of
// a page carries what the address says). The app shell sets it from the address, and every call to brain
// carries it, so two tabs on two teams each act in their own. null: brain uses the account's current team.
let tabTeam: string | null = null;
export const setTabTeam = (code: string | null) => void (tabTeam = code);
export const getTabTeam = () => tabTeam;

const TIMEOUT_MS = 10_000;
// The session cookie lives on the API host, so every call sends it with credentials.
const opts = (init: RequestInit = {}): RequestInit => ({
  credentials: "include",
  ...init,
  headers: { ...init.headers, ...(tabTeam && { "X-Team": tabTeam }) },
  signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS),
});

// The API answers 202 for any valid email, so the reply never says whether an account exists.
// `token` is the Turnstile token, sent only when brain has Turnstile on. `name` comes from the sign-up form; without one the link only logs in to an existing account.
export async function requestLink(email: string, token: string | null = null, name: string | null = null): Promise<LinkResult> {
  try {
    const res = await fetch(
      `${apiUrl}/auth/link`,
      opts({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, ...(name ? { name } : { login_only: true }), ...(token && { turnstile_token: token }) }) }),
    );
    if (res.ok) return "sent";
    if (res.status === 422 || res.status === 503) {
      const captcha = await captchaError(res);
      if (captcha) return captcha;
    }
    if (res.status === 422) return "invalid";
    if (res.status === 429) return "rate_limited";
    return "error";
  } catch (e) {
    return e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "error";
  }
}

export async function getMe(): Promise<MeResult> {
  try {
    const res = await fetch(`${apiUrl}/auth/me`, opts());
    if (res.status === 401) return "signed_out";
    if (res.status === 404) return "not_found";
    if (!res.ok) return "error";
    return { user: (await res.json()) as User };
  } catch {
    return "error";
  }
}

export async function signOut(): Promise<boolean> {
  try {
    const ok = (await fetch(`${apiUrl}/auth/logout`, opts({ method: "POST" }))).ok;
    // The next person to sign in on this tab starts in their own current team.
    if (ok) tabTeam = null;
    return ok;
  } catch {
    return false;
  }
}

// Records that the signed-in person agreed to the current Terms of Service and Privacy Policy.
// `stale_terms` means the text changed after the page was opened: read it again and ask once more.
export async function acceptTerms(version: string): Promise<"ok" | Failure> {
  try {
    const res = await fetch(`${apiUrl}/auth/terms`, send("POST", { version }));
    return res.ok ? "ok" : await failure(res);
  } catch (e) {
    return caught(e);
  }
}

// Where a signed-in person has to go before using the app, or null when nothing stands in the way:
// /welcome/terms, carrying `here` (the page they asked for) to come back to. The app shell checks
// this on every app page, so no route is reachable around it; public pages are outside the shell.
export function termsGate(user: Pick<User, "terms">, here: string): string | null {
  if (!user.terms || user.terms.accepted) return null;
  return `/welcome/terms?next=${encodeURIComponent(here)}`;
}

// Error codes brain sends for the auth endpoints.
export const codes = [
  "invalid_credentials",
  "reauth_required",
  // POST /auth/terms with a version that is no longer current: the text changed, so read it again.
  "stale_terms",
  "invalid_name",
  "invalid_challenge",
  "invalid_passkey",
  "passkey_exists",
  "not_found",
  "forbidden",
  "last_team",
  "last_owner",
  "invalid_role",
  "invalid_email",
  "already_member",
  "already_invited",
  "mail_failed",
  "email_mismatch",
  "invalid_handle",
  "unsupported_pds",
  "bluesky_unreachable",
  "invalid_token",
  "invalid_chat",
  "chat_not_found",
  "chat_not_supported",
  "bot_cannot_post",
  "telegram_unreachable",
  "telegram_failed",
  // PUT /connections/{id}/telegram-inbox on a brain that is not reachable at a public https address.
  "inbox_needs_public_address",
  "invalid_query",
  "invalid_mode",
  "invalid_domains",
  // /v1/admin/settings/apps/{provider}: the credentials of the app made at a network.
  "invalid_client_id",
  "invalid_client_secret",
  "invalid_extra",
  "set_by_server",
  "invalid_value",
  "mail_from_required",
  "mail_not_configured",
  "storage_incomplete",
  "billing_incomplete",
  "storage_failed",
  "error_tracking_off",
  "sentry_failed",
  "mail_failed",
  "last_admin",
  "client_secret_required",
  "invalid_storage_budget",
  "too_many_sets",
  "name_taken",
  "invalid_view",
  "too_many_views",
  "default_set",
  "invalid_sets",
  "default_set_required",
  "too_long",
  "too_many_images",
  "too_many_parts",
  "invalid_media",
  "empty_post",
  "invalid_set",
  "invalid_with_post",
  "platform_in_group",
  "unsupported_platform",
  "too_many_posts",
  "not_editable",
  "not_retryable",
  "paused",
  "daily_cap",
  "details_too_long",
  "public_pages_off",
  "not_deletable",
  "publish_quota",
  "refreshed_recently",
  "publish_in_progress",
  "nothing_to_retry",
  "outcome_unknown",
  "invalid_range",
  "media_required",
  "thread_not_supported",
  "first_comment_not_supported",
  "first_comment_too_long",
  "cover_not_supported",
  "invalid_cover",
  "cover_needs_one_video",
  "trial_reel_needs_one_video",
  "trial_reel_unavailable",
  "media_type_not_supported",
  "mixed_media",
  "media_too_large",
  "invalid_cover_type",
  "cover_too_large",
  "alt_text_too_long",
  "invalid_alt_text",
  "tiktok_privacy_not_offered",
  "invalid_override",
  "no_accounts",
  "invalid_filters",
  "too_many_inboxes",
  "invalid_accounts",
  "invalid_upload",
  "too_many_uploads",
  "upload_interrupted",
  "uploads_in_progress",
  "storage_limit",
  "all_inbox",
  "invalid_state",
  "invalid_ids",
  "invalid_text",
  "reply_in_progress",
  "invalid_trigger",
  "invalid_conditions",
  "invalid_actions",
  "invalid_fallback",
  "invalid_steps",
  "actions_and_steps",
  "too_many_automations",
  "invalid_expiry",
  "too_many_tokens",
  "invalid_post",
  "invalid_order",
  "invalid_position",
  "invalid_description",
  "invalid_privacy",
  "invalid_url",
  // Slack and Discord alert channels: an unknown kind, a URL the platform refused the test message for, five channels already.
  "invalid_kind",
  "channel_unreachable",
  "limit",
  "invalid_pick",
  "nothing_picked",
  "tiktok_not_supported",
  "tiktok_privacy_required",
  "invalid_tiktok_privacy",
  "invalid_tiktok_disclosure",
  "tiktok_disclosure_incomplete",
  "tiktok_branded_content_private",
  "reconnect_required",
  "tiktok_failed",
  "pinterest_failed",
  "pinterest_not_supported",
  "invalid_pinterest_board",
  "pinterest_title_too_long",
  "invalid_pinterest_link",
  "pinterest_board_required",
  "invalid_board",
  "invalid_time_zone",
  "invalid_slot",
  "duplicate_slot",
  "too_many_slots",
  "queue_with_scheduled_at",
  "queue_empty",
  "queue_not_supported",
  "already_in_library",
  "library_full",
  "snippet_name_taken",
  "too_many_snippets",
  "invalid_snippet",
  // Post labels: a name the team has, a name or colour that cannot be kept, 100 labels, and a label on a post that is not the team's.
  "label_name_taken",
  "invalid_label",
  "too_many_labels",
  // Client review links (lib/review.ts).
  "invalid_link",
  "too_many_links",
  "too_many_messages",
  "closed",
  "invalid_labels",
  "invalid_testimonial",
  "invalid_bio",
  "handle_taken",
  "taken_down",
  "not_a_comment",
  // A DM that cannot take a reply or a generated suggestion, worded in the reader.
  "no_dm_access",
  "outside_window",
  "x_reconnect_required",
  "already_testimonial",
  "linkedin_no_testimonial",
  "not_granted",
  "approval_required",
  "not_awaiting_approval",
  "not_scheduled",
  "repeat_not_supported",
  "invalid_repeat",
  "too_many_repeats",
  "invalid_feed",
  "platform_not_supported",
  "feed_unreadable",
  "too_many_feeds",
  "checked_recently",
  "invalid_slug",
  "slug_taken",
  "slug_changed_too_often",
  "invalid_contact",
  "invalid_assignee",
  "invalid_task",
  "invalid_broadcast",
  "already_started",
  "still_sending",
  "audience_changed",
  "another_sending",
  "no_recipients",
  "too_many_recipients",
  "too_many_broadcasts",
  "not_sending",
  "not_paused",
  "invalid_sender",
  "invalid_utm",
  "invalid_newsletter",
  "sender_required",
  "test_required",
  "too_many_newsletters",
  "invalid_key",
  "plan_limit",
  "plan_limit_accounts",
  "plan_limit_members",
  "plan_limit_automation",
  "plan_limit_plan",
  "plan_limit_inboxes",
  "plan_limit_contacts",
  "already_subscribed",
  "no_customer",
  "billing_unavailable",
  "stripe_failed",
  "invalid_plan",
  "unsupported_account",
  "x_unsupported_trigger",
  "bluesky_unsupported_trigger",
  "youtube_unsupported_trigger",
  "youtube_no_dm",
  "linkedin_unsupported_trigger",
  "linkedin_no_dm",
  "linkedin_no_hide",
  "linkedin_needs_approval",
  "linkedin_personal_profile",
  "linkedin_needs_scope",
  "linkedin_no_automations",
  "linkedin_no_ai",
  "mastodon_unsupported_trigger",
  "mastodon_no_dm",
  "mastodon_replies_only",
  "threads_unsupported_trigger",
  "threads_no_dm",
  "threads_no_like",
  "bluesky_only_trigger",
  "bluesky_only_action",
  "meta_one_private_reply",
  "images_not_supported",
  "meta_image_needs_reply",
  "image_gone",
  "image_not_supported",
  "image_too_large",
  "image_unreadable",
  "meta_reply_window",
  "has_paid_plan",
  "invalid_pack",
  "invalid_sample",
  "invalid_cooldown",
  "invalid_daily_cap",
  "captcha_failed",
  "captcha_unavailable",
  "review_account",
  "email_mismatch",
  "owns_shared_team",
  "stripe_failed",
  // POST /v1/ai/compose (the composer's writing help).
  "no_ai_key",
  "no_ai_credits",
  "ai_daily_cap",
  "ai_failed",
  "invalid_platforms",
  // /v1/team/ai, /v1/team/ai-key and reply suggestions.
  "invalid_base_url",
  "invalid_model",
  "invalid_source",
  "invalid_tone",
  // /oauth/clients and /oauth/authorize (MCP sign-in).
  "invalid_redirect_uri",
  "invalid_code_challenge",
  "invalid_resource",
  "invalid_voice",
  "invalid_feedback",
  "no_examples",
  "ours_unavailable",
  "ai_off",
  "feature_off",
  "managed",
  // PUT /v1/team/ai/reply-setup and /v1/social-sets/{id}/reply-setup.
  "invalid_instructions",
  "too_many_rules",
  "invalid_rule",
  "invalid_check",
  "confirm_none",
  "invalid_rules_off",
  "invalid_language",
  "too_many_languages",
  // /v1/team/ai/learning (the learning run and learned lines).
  "learn_off",
  "setup_needed",
  "running",
  "nothing_to_change",
  "invalid_line",
  "invalid_verdict",
  "invalid_schedule",
  "plan_limit_learn_schedule",
  // /v1/team/media-drive (Google Drive for media).
  "google_drive_incomplete",
  "drive_not_offered",
  "drive_unavailable",
  "drive_unreachable",
  "invalid_file",
  "media_source_unreadable",
] as const;
export type Failure = (typeof codes)[number] | "rate_limited" | "signed_out" | "timeout" | "error";
export type Passkey = { id: string; name: string; created_at: string; last_used_at: string | null };
export type AddResult = Passkey | Failure | "cancelled" | "unsupported";

// Sign-in failures are 401 with a code; any other 401 means the session is gone.
// A known code wins (a 429 can be publish_quota); any other 429 is a rate limit.
export async function failure(res: Response): Promise<Failure> {
  const body = await res.json().catch(() => null);
  const code: unknown = body?.error;
  // A plan limit answers 402 {error: "plan_limit", limit}: one code per limit, so the message can name it.
  const known = codes.find((c) => c === (code === "plan_limit" ? `plan_limit_${body.limit}` : code));
  if (known) return known;
  if (code === "plan_limit") return "plan_limit";
  if (res.status === 429) return "rate_limited";
  return res.status === 401 ? "signed_out" : "error";
}

const caught = (e: unknown): Failure =>
  e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "error";

const send = (method: string, body: unknown, ms = TIMEOUT_MS) =>
  opts({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });

export async function listPasskeys(): Promise<Passkey[] | Failure> {
  try {
    const res = await fetch(`${apiUrl}/auth/passkeys`, opts());
    return res.ok ? ((await res.json()) as Passkey[]) : await failure(res);
  } catch (e) {
    return caught(e);
  }
}

export const removePasskey = (id: string): Promise<"ok" | Failure> => fresh("DELETE /auth/passkeys", () => removePasskeyOnce(id));

async function removePasskeyOnce(id: string): Promise<"ok" | Failure> {
  try {
    const res = await fetch(`${apiUrl}/auth/passkeys/${encodeURIComponent(id)}`, opts({ method: "DELETE" }));
    return res.ok ? "ok" : await failure(res);
  } catch (e) {
    return caught(e);
  }
}

// Start, the device ceremony, then finish. A blank name becomes "Passkey" on the server.
// Needs a sign-in from the last 10 minutes, else brain answers reauth_required.
export const addPasskey = (name: string): Promise<AddResult> => fresh("POST /auth/passkeys", () => addPasskeyOnce(name));

async function addPasskeyOnce(name: string): Promise<AddResult> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) return "unsupported";
  try {
    const start = await fetch(`${apiUrl}/auth/passkeys/register/start`, send("POST", {}));
    if (!start.ok) return await failure(start);
    const { challenge_id, options } = (await start.json()) as { challenge_id: string; options: CreationOptionsJSON };
    let credential;
    try {
      credential = await createCredential(options);
    } catch (e) {
      // NotAllowedError: cancelled or timed out. InvalidStateError: this device already holds one.
      if (e instanceof DOMException && e.name === "NotAllowedError") return "cancelled";
      if (e instanceof DOMException && e.name === "InvalidStateError") return "passkey_exists";
      return "error";
    }
    const finish = await fetch(`${apiUrl}/auth/passkeys/register/finish`, send("POST", { challenge_id, credential, name }));
    return finish.ok ? ((await finish.json()) as Passkey) : await failure(finish);
  } catch (e) {
    return caught(e);
  }
}

// Discoverable credential: the device picks the account, so no email is asked for.
export async function signInWithPasskey(): Promise<"ok" | Failure | "cancelled"> {
  try {
    const start = await fetch(`${apiUrl}/auth/passkeys/login/start`, opts({ method: "POST" }));
    if (!start.ok) return await failure(start);
    const { challenge_id, options } = (await start.json()) as { challenge_id: string; options: RequestOptionsJSON };
    let credential;
    try {
      credential = await getCredential(options);
    } catch (e) {
      // NotAllowedError: cancelled, timed out or no passkey on this device.
      return e instanceof DOMException && e.name === "NotAllowedError" ? "cancelled" : "error";
    }
    const finish = await fetch(`${apiUrl}/auth/passkeys/login/finish`, send("POST", { challenge_id, credential }));
    return finish.ok ? "ok" : await failure(finish);
  } catch (e) {
    return caught(e);
  }
}

// One call to brain, for callers that read the raw response (e.g. an error body with extra fields).
export async function request(path: string, method = "GET", body?: unknown, ms = TIMEOUT_MS): Promise<Response | Failure> {
  try {
    const init = body === undefined ? opts({ method, signal: AbortSignal.timeout(ms) }) : send(method, body, ms);
    const res = await fetch(`${apiUrl}${path}`, init);
    // What the header says is waiting may just have changed: it asks again now, not at its next minute.
    if (res.ok && movesAttention(path, method)) refreshAttention();
    return res;
  } catch (e) {
    return caught(e);
  }
}

// Set by components/reauth.tsx once the app has loaded it: when brain refuses a call until the sign-in is fresh
// (403 reauth_required), it asks the person to confirm it is them and sends the same call again. `call` is "METHOD /path".
// Not set (unit tests, a page without it): the caller gets reauth_required as before.
type Reauth = <R>(call: string, retry: () => Promise<R>) => Promise<R>;
let reauth: Reauth | undefined;
export const setReauth = (fn?: Reauth) => void (reauth = fn);
export async function fresh<R>(call: string, again: () => Promise<R>): Promise<R> {
  // The team the call was made for. Every call reads the tab's team as it is sent, and the tab may be on another team by
  // the time the person has confirmed (Back, a switch): then nothing is sent again, so a delete or an address change
  // can never land on the team they moved to.
  const team = tabTeam;
  const r = await again();
  if (r !== "reauth_required" || !reauth) return r;
  return reauth(call, () => (tabTeam === team ? again() : Promise.resolve("reauth_required" as R)));
}

// A sign-in link to the signed-in person's own email: opening it starts a new session, which is what reauth_required asks for.
export const sendMeLink = async (): Promise<"ok" | Failure> => {
  const r = await api<{ status: string }>("/auth/link/me", "POST");
  return typeof r === "string" ? r : "ok";
};

// One JSON call to brain: the parsed body on success ("ok" for 204), else the mapped failure.
// `ms` raises the timeout for calls brain answers only after its own outbound requests.
export const api = <T = "ok">(path: string, method = "GET", body?: unknown, ms = TIMEOUT_MS): Promise<T | Failure> =>
  fresh(`${method} ${path}`, () => once<T>(path, method, body, ms));

async function once<T>(path: string, method: string, body: unknown, ms: number): Promise<T | Failure> {
  try {
    const init = body === undefined ? opts({ method, signal: AbortSignal.timeout(ms) }) : send(method, body, ms);
    const res = await fetch(`${apiUrl}${path}`, init);
    if (!res.ok) return await failure(res);
    return (res.status === 204 ? "ok" : await res.json()) as T;
  } catch (e) {
    return caught(e);
  }
}

// `api` for a call whose refusal says why in a plain sentence (`detail`) that is shown as it is. A refusal comes back as `{ failure, detail }`.
export type Refused = { failure: Failure; detail: string | null };
export async function apiDetail<T>(path: string, method = "GET", body?: unknown, ms = TIMEOUT_MS): Promise<T | Refused> {
  try {
    const init = body === undefined ? opts({ method, signal: AbortSignal.timeout(ms) }) : send(method, body, ms);
    const res = await fetch(`${apiUrl}${path}`, init);
    if (res.ok) return (await res.json()) as T;
    const said = await res
      .clone()
      .json()
      .then((b: { detail?: unknown }) => (typeof b?.detail === "string" ? b.detail : null))
      .catch(() => null);
    return { failure: await failure(res), detail: said };
  } catch (e) {
    return { failure: caught(e), detail: null };
  }
}
export const isRefused = (r: unknown): r is Refused => typeof r === "object" && r !== null && "failure" in r;

export type SignupMode = "open" | "closed" | "domains";
export type Providers = {
  google: boolean;
  turnstileSiteKey: string | null;
  signup: SignupMode | null;
  mail: boolean | null;
  // The addresses of the server operator's own Terms of Service and Privacy Policy (admin, Settings, Server), null while none is set or
  // when brain is older: the sign-up page, the accept screen and the footer then link to this site's own /terms and /privacy.
  termsUrl: string | null;
  privacyUrl: string | null;
};

// Sign-in methods this brain offers besides email links and passkeys; self-hosters may skip Google.
// turnstileSiteKey is null when brain has Turnstile off, so forms submit without a token.
// signup is the admin's sign-up setting, null when brain is older or can't say (the page then says nothing about it).
// mail is false when sign-in links are only written to the server's log (no mail provider yet), null when brain is older or can't say.
// A network failure is retried once after `retryMs`; any answer from brain, even an error, is final.
export async function getProviders(retryMs = 2000): Promise<Providers> {
  let res = await request("/auth/providers");
  if (typeof res === "string") {
    await new Promise((done) => setTimeout(done, retryMs));
    res = await request("/auth/providers");
  }
  if (typeof res === "string" || !res.ok) return { google: false, turnstileSiteKey: null, signup: null, mail: null, termsUrl: null, privacyUrl: null };
  const body = await res.json().catch(() => null);
  const key: unknown = body?.turnstile_site_key;
  const signup: unknown = body?.signup;
  return {
    google: body?.google === true,
    turnstileSiteKey: typeof key === "string" && key ? key : null,
    signup: signup === "open" || signup === "closed" || signup === "domains" ? signup : null,
    mail: typeof body?.mail === "boolean" ? body.mail : null,
    termsUrl: legalUrl(body?.terms_url),
    privacyUrl: legalUrl(body?.privacy_url),
  };
}

// An operator's legal address as brain sends it: only an http or https address is ever linked to, whatever else arrives.
export function legalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? raw : null;
  } catch {
    return null;
  }
}

// A path on this site to return to after sign-in, else the current team's home. Mirrors brain's oauth::safe_next, and
// also refuses "//" anywhere, so "/a//evil.com" can't turn into another host.
export function safeNext(raw: string | null | undefined): string {
  const ok =
    !!raw &&
    raw.startsWith("/") &&
    !raw.includes("//") &&
    !raw.includes("\\") &&
    raw.length <= 512 &&
    !/[\s\p{Cc}]/u.test(raw);
  return ok ? raw : teamPath(MY_TEAM, "/home");
}

// A full-page navigation, not a fetch: brain sends the browser to Google and back to `next`.
// `loginOnly` never creates an account: brain sends a new Google account to /signup instead.
export const googleStartUrl = (next?: string | null, loginOnly = false) =>
  `${apiUrl}/auth/google/start?next=${encodeURIComponent(safeNext(next))}${loginOnly ? "&mode=login" : ""}`;

// brain trims the name and takes 1 to 80 characters (code points), no control characters, else 422 invalid_name.
export const MAX_NAME = 80;
export const cleanName = (name: string) => {
  const n = name.trim();
  return n && [...n].length <= MAX_NAME && !/\p{Cc}/u.test(n) ? n : null;
};
export const updateName = (name: string) => api<User>("/auth/me", "PATCH", { name });
