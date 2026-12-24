import { api } from "@/lib/auth";

// Every call here is for site admins only: brain answers 403 forbidden to everyone else.

export type Signup = {
  id: string;
  email: string;
  source: string | null;
  // What the person asked to be called, if they said.
  name?: string | null;
  created_at: string;
  verified_at: string | null;
  // Set when an admin approved the email (Approve and send invite): it may sign up whatever the sign-up rules say.
  approved_at: string | null;
  // When the invite email last went out. Empty on an approved signup means it is not known to have gone out (mail not set up, a refusal, or no answer in time, when it may have): Resend invite sends it.
  invite_sent_at: string | null;
  // When the invite email may have gone out although nobody could confirm it (the mail service did not answer in time). Cleared once a later email goes out.
  invite_unsure_at: string | null;
};
// What the invite email of a signup is: null while it is not approved, "sent" once the mail went out, "unsent" when it is approved and no mail is known to have gone out.
export type InviteState = "sent" | "unsent";
export function inviteState(s: Pick<Signup, "approved_at" | "invite_sent_at">): InviteState | null {
  if (!s.approved_at) return null;
  // An answer from before brain had the field (undefined) is taken as sent: nobody can say otherwise.
  return s.invite_sent_at === null ? "unsent" : "sent";
}
export type Waitlist = { total: number; verified: number; matched: number; signups: Signup[] };
// null lists everyone; true or false only confirmed or unconfirmed signups.
export type Verified = boolean | null;

// The `?verified=` value of the admin page, as brain takes it; anything else means all.
export const parseVerified = (v: string | null): Verified => (v === "true" ? true : v === "false" ? false : null);

// The waitlist's own query, for brain and for the page's links alike: `?verified=&hide_stale=&q=&limit=&offset=`, empty parts and
// defaults left out. `hideStale` leaves out unverified signups older than 30 days. `page` is where the table is: the same
// `limit` and `offset` as the Users and Teams tables.
export function waitlistQuery(verified: Verified, q = "", hideStale = false, page?: Pick<Page, "limit" | "offset">) {
  const p = new URLSearchParams();
  if (verified !== null) p.set("verified", String(verified));
  if (hideStale) p.set("hide_stale", "true");
  if (q.trim()) p.set("q", q.trim());
  if (page && page.limit !== DEFAULT_LIMIT) p.set("limit", String(page.limit));
  if (page && page.offset > 0) p.set("offset", String(page.offset));
  return p.size ? `?${p}` : "";
}

// Newest first, one page of what the filters and the search match. `matched` counts all of them, whatever the page, for
// "1 to 50 of N" and the page links; `total` and `verified` stay overall, whatever the filter. brain gives up to 1000 rows
// when it is asked for no `limit`, so the limit is always sent, even the default.
export function listWaitlist(verified: Verified, q = "", hideStale = false, page: Pick<Page, "limit" | "offset"> = { limit: DEFAULT_LIMIT, offset: 0 }) {
  const query = new URLSearchParams(waitlistQuery(verified, q, hideStale, page));
  query.set("limit", String(page.limit));
  return api<Waitlist>(`/v1/admin/waitlist?${query}`);
}

// `mail` says what happened to the "you can sign up now" email; the approval holds either way.
// `mail`: "sent" the invite email went out now; "failed" it did not (the approval stands, Resend invite sends it again); "unsure" the mail service gave no answer in time, so it may have gone out (the approval stands, and the admin checks before Resend invite); "already_approved" (approve only) nothing was sent now.
export type Approval = { signup: Signup; mail: "sent" | "failed" | "unsure" | "already_approved" };
export const approveSignup = (id: string) => api<Approval>(`/v1/admin/waitlist/${encodeURIComponent(id)}/approve`, "POST");
// Sends the invite email to an approved signup again, whether or not one went out before. 404 not_found: the entry is gone; 429: the day's invite emails are used up; 422: not approved.
export const resendInvite = (id: string) => api<Approval>(`/v1/admin/waitlist/${encodeURIComponent(id)}/resend-invite`, "POST");
// Removing an approved entry takes its approval away.
export const removeSignup = (id: string) => api(`/v1/admin/waitlist/${encodeURIComponent(id)}`, "DELETE");

// Up to 50 mails are sent while the page waits, so this call may take far longer than the usual 10 seconds.
const INVITE_TIMEOUT_MS = 120_000;
// The most one batch invites; brain refuses more.
export const MAX_INVITES = 50;
// Who a batch of `count` would reach: the oldest verified signups not yet invited, oldest first.
export type InvitePreview = { eligible: number; left_today: number; selected: Signup[] };
export const previewInvites = (count: number) => api<InvitePreview>(`/v1/admin/waitlist-invites?count=${count}`);
// Why a preview names nobody to invite, in words; null when it does. Without it the Preview button
// looks dead when the list has nobody waiting or the day's mail is used up.
export function previewNote({ eligible, left_today }: InvitePreview): string | null {
  if (eligible === 0) return "No verified signups are waiting to be invited. An invite needs a confirmed email.";
  if (left_today === 0) return "No invite emails are left today. Try again tomorrow.";
  return null;
}
// Needs a sign-in from the last 10 minutes. Nobody is mailed twice: `skipped` were invited already (or not verified), `capped` waited for the daily cap (not approved either), `failed` had no mail sent. `unsure`: the mail provider timed out, so the mail may have gone out; they stay approved and are not mailed again.
// `failed_signups` and `unsure_signups` name them, as a single approve would leave them: approved, with no invite email on record. Resend invite sends the mail of the first at once; the second may have it already, so the admin checks first.
export type Invited = { sent: number; failed: number; capped: number; skipped: number; unsure: number; failed_signups: Signup[]; unsure_signups: Signup[] };
export async function inviteSignups(ids: string[]) {
  const r = await api<Invited>("/v1/admin/waitlist-invites", "POST", { ids }, INVITE_TIMEOUT_MS);
  // A brain from before the two lists answers without them.
  return typeof r === "string" ? r : { ...r, failed_signups: r.failed_signups ?? [], unsure_signups: r.unsure_signups ?? [] };
}

// What an admin does before sending an invite again when the mail may be out already, so nobody gets two.
const CHECK_FIRST = "Check their inbox or the mail provider's log before you choose Resend invite";

export function invitedText({ sent, failed, capped, skipped, unsure }: Omit<Invited, "failed_signups" | "unsure_signups">) {
  const parts = [`Invited ${sent} ${sent === 1 ? "person" : "people"}.`];
  if (skipped) parts.push(`${skipped} had been invited already, so no second email went out.`);
  if (capped) parts.push(`${capped} must wait: the daily limit of invite emails was reached. Invite them tomorrow.`);
  if (unsure) parts.push(`${unsure} invite ${unsure === 1 ? "email" : "emails"} may have been sent (the mail service did not answer in time). Those people are approved. ${CHECK_FIRST}, so nobody gets two.`);
  if (failed) parts.push(`${failed} could not be emailed. Check that email is set up, then choose Resend invite on their row.`);
  return parts.join(" ");
}

// `who` is how the person is named in the words: the address by default, or the masked one while it is hidden on screen.
export function approvalText({ signup, mail }: Approval, who = signup.email) {
  const unverified = signup.verified_at ? "" : " This email was not verified.";
  if (mail === "sent") return `Approved ${who} and sent the invite email.${unverified}`;
  if (mail === "already_approved") return `${who} was already approved. No new invite email was sent.${unverified}`;
  if (mail === "unsure") return `Approved ${who}, so they can sign up. The invite email may already have been sent: the mail service did not answer in time. ${CHECK_FIRST}, so they do not get it twice.${unverified}`;
  return `Approved ${who}, so they can sign up, but the invite email could not be sent. Check that email is set up, then choose Resend invite.${unverified}`;
}

export function resendText({ signup, mail }: Approval, who = signup.email) {
  if (mail === "sent") return `Sent the invite email to ${who}.`;
  if (mail === "unsure") return `The invite email to ${who} may already have been sent: the mail service did not answer in time. ${CHECK_FIRST} again, so they do not get it twice.`;
  return `The invite email to ${who} could not be sent. Check that email is set up, then choose Resend invite again.`;
}

export type PageReport = {
  id: string;
  // "page" for a public post page, "wall" for a team's public wall, "bio" for a link in bio page.
  kind: "page" | "wall" | "bio";
  // The page's code (/p/<code>), the team's address now (/wall/<target>) or the page's handle now (/l/<target>).
  target: string;
  team_id: string;
  team: string;
  reason: string;
  message: string;
  contact: string | null;
  created_at: string;
  // Reports about this target in all.
  reports: number;
  taken_down: boolean;
};
// Newest first, at most 200.
export const listPageReports = () => api<{ reports: PageReport[] }>("/v1/admin/page-reports");
// A taken-down page is a 404 for everyone and its team cannot switch it back on.
export const takeDownPage = (code: string, takenDown: boolean) =>
  api(`/v1/admin/pages/${encodeURIComponent(code)}/takedown`, "PUT", { taken_down: takenDown });
// The same for a link in bio page: its buttons stop too, and its team cannot delete it to start over.
export const takeDownBio = (handle: string, takenDown: boolean) =>
  api(`/v1/admin/bio/${encodeURIComponent(handle)}/takedown`, "PUT", { taken_down: takenDown });
// A hidden wall is a 404 for everyone and its team cannot bring it back.
export const hideWall = (team: string, hidden: boolean) =>
  api(`/v1/admin/walls/${encodeURIComponent(team)}/takedown`, "PUT", { hidden });

export type AdminShortLink = {
  code: string;
  // Where the link goes.
  url: string;
  // Switched off by itself.
  disabled: boolean;
  team: string;
  team_id: string;
  // All of the team's short links are switched off, this one with them.
  team_disabled: boolean;
  platform: string;
  clicks: number;
};
// The code in what an admin pastes: a whole short link, one without its scheme, or the code. Null for anything else.
export const shortCodeIn = (typed: string) => /^(?:\S*\/l\/)?([2-9A-Za-z]{7})(?:[?#]\S*)?$/.exec(typed.trim())?.[1] ?? null;
const shortLinkPath = (code: string) => `/v1/admin/short-links/${encodeURIComponent(code)}`;
export const findShortLink = (code: string) => api<AdminShortLink>(shortLinkPath(code));
// A link that is off answers "switched off" to everyone and its team cannot undo it.
export const switchShortLink = (code: string, disabled: boolean) => api<AdminShortLink>(shortLinkPath(code), "PUT", { disabled });
// All of a team's, the ones it makes later too.
export const switchTeamShortLinks = (teamId: string, disabled: boolean) =>
  api(`/v1/admin/teams/${encodeURIComponent(teamId)}/short-links`, "PUT", { disabled });

export type Overview = {
  users: number;
  new_users_7d: number;
  teams: number;
  // A provider with no accounts is absent from `by_provider`.
  accounts: { total: number; by_provider: Record<string, number> };
  // scheduled, published and failed are always there; other statuses only when a post has them.
  posts: Record<string, number>;
  // approved: invited by an admin; signed_up: invited emails that have an account.
  waitlist: { total: number; verified: number; approved: number; signed_up: number };
  // What the server runs and what the update check found. An older brain sends none.
  running?: Running;
  // What brain found wrong in its settings and started with, one plain line each, without the ones an admin hid. Left out by an older brain.
  config_warnings?: string[];
  // The same warnings, hidden ones too, each with a stable id and whether an admin hid it. Left out by a brain from before warnings could be hidden.
  config_warning_items?: ConfigWarningItem[];
};
export type ConfigWarningItem = { id: string; text: string; hidden: boolean };
// What brain answers to a hide or an undo: the lists as the overview has them now.
export type ConfigWarningList = { config_warnings: string[]; config_warning_items: ConfigWarningItem[] };
// Hides a warning as it reads now, for every admin, or shows it again. It comes back by itself when its text changes. 404 when no warning has that id any more.
export const hideConfigWarning = (id: string, hidden: boolean) => api<ConfigWarningList>(`/v1/admin/config-warnings/${encodeURIComponent(id)}`, "PUT", { hidden });
// `release` is the tag baked into the image (v0.4.1) or "dev"; `latest` is set only while the admin's update check is on and has read once.
export type Running = {
  release: string;
  commit: string;
  update_check: boolean;
  latest: string | null;
  latest_checked_at: string | null;
  update_available: boolean;
};
export function runningLine(r: Running): string {
  if (r.release !== "dev") return `Running ${r.release}`;
  return r.commit && r.commit !== "dev" ? `Running a development build (${r.commit.slice(0, 7)})` : "Running a development build";
}
export function updateLine(r: Running): string {
  if (!r.update_check) return "The check for new releases is off.";
  if (!r.latest) return "The check for new releases is on and has not looked yet.";
  return r.update_available ? `Latest release ${r.latest}.` : `You are on the newest release (${r.latest}).`;
}
export const getOverview = () => api<Overview>("/v1/admin/overview");

// The setup checklist's skipped steps, kept on the server so every admin and every browser sees the same list.
export type SetupState = { skipped: string[] };
export const getSetupState = () => api<SetupState>("/v1/admin/setup");
// Replaces the whole list; brain answers 422 invalid_skipped for an id it does not accept.
export const saveSetupState = (skipped: string[]) => api<SetupState>("/v1/admin/setup", "PUT", { skipped });

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  is_admin: boolean;
  created_at: string;
  // null: never signed in, or signed out since.
  last_sign_in_at: string | null;
  teams: { id: string; name: string; role: string }[];
};
export type AdminUsers = { total: number; users: AdminUser[] };
export type AdminTeam = {
  id: string;
  name: string;
  created_at: string;
  members: number;
  accounts: number;
  posts: number;
  owner_email: string | null;
  // The team's plan row; null when it never had one. provider is "stripe" or "comp" (free, given here).
  plan?: string | null;
  plan_status?: string | null;
  plan_provider?: string | null;
  // Bytes of uploads the team keeps now, and the budget it has: its own, else brain's
  // TEAM_STORAGE_BYTES. 0 is unlimited.
  storage_used: number;
  storage_budget: number;
  // The budget an admin set for this team alone; null while it uses brain's default.
  storage_budget_override: number | null;
};
export type AdminTeams = { total: number; teams: AdminTeam[] };

// One page of an admin list: the search text and where the page starts.
export type Page = { q: string; limit: number; offset: number };
export const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

// A whole number JavaScript holds exactly, which also fits brain's integers; anything else is null.
const whole = (v: string | null) => (v !== null && /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : null);

// `?q=&limit=&offset=` of a list page, kept within what brain accepts so a hand-edited URL never gets a 422:
// a `limit` or `offset` that is not a safe whole number, or a `limit` outside 1 to 200, falls back to its default.
export function parsePage(params: { get(name: string): string | null }): Page {
  const limit = whole(params.get("limit"));
  return {
    q: (params.get("q") ?? "").trim().slice(0, 200),
    limit: limit !== null && limit >= 1 && limit <= MAX_LIMIT ? limit : DEFAULT_LIMIT,
    offset: whole(params.get("offset")) ?? 0,
  };
}

// The same page as a query string, for brain and for the page's own links; defaults are left out.
export function pageQuery({ q, limit, offset }: Page) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (limit !== DEFAULT_LIMIT) p.set("limit", String(limit));
  if (offset > 0) p.set("offset", String(offset));
  return p.size ? `?${p}` : "";
}

// The pages before and after; null when there is none. Given the total, a page past the end steps back to the last page with rows.
export const previousPage = (p: Page, total = Infinity): Page | null =>
  p.offset > 0 ? { ...p, offset: Math.max(0, Math.min(p.offset - p.limit, Math.floor((total - 1) / p.limit) * p.limit)) } : null;
export const nextPage = (p: Page, total: number): Page | null => (p.offset + p.limit < total ? { ...p, offset: p.offset + p.limit } : null);

// "Showing 51 to 100 of 240", from the rows that came back.
export function showing(offset: number, rows: number, total: number) {
  if (rows === 0) return total === 0 ? "Showing 0 of 0" : `Showing 0 of ${total.toLocaleString()}`;
  return `Showing ${(offset + 1).toLocaleString()} to ${(offset + rows).toLocaleString()} of ${total.toLocaleString()}`;
}

// Newest first; `total` counts every match, not only this page.
export const listUsers = (p: Page) => api<AdminUsers>(`/v1/admin/users${pageQuery(p)}`);
export const listTeams = (p: Page) => api<AdminTeams>(`/v1/admin/teams${pageQuery(p)}`);

// A failed post of any team: the account lines are the targets that failed (an account since disconnected has no provider or handle).
// `error` is the reason the team sees on the post; each account's own is a fallback. Brain never sends the post's text or any token.
export type FailedAccount = {
  social_account_id: string | null;
  provider: string | null;
  handle: string | null;
  display_name: string | null;
  error: string | null;
};
export type FailedPost = {
  id: string;
  team: { id: string; name: string };
  // The network, e.g. "bluesky".
  platform: string;
  scheduled_at: string | null;
  // When the post last changed, which is when it failed.
  failed_at: string;
  error: string | null;
  accounts: FailedAccount[];
};
export type FailedPosts = { total: number; posts: FailedPost[] };
// The two filters; an empty one means all.
export type FailedFilter = { team: string; network: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NETWORK = /^[a-z]{1,30}$/;

// `?team_id=&platform=` of the page, as brain takes them; a value brain would answer 422 to is dropped, so a hand-edited address still loads.
export function parseFailedFilter(params: { get(name: string): string | null }): FailedFilter {
  const team = params.get("team_id") ?? "";
  const network = params.get("platform") ?? "";
  return { team: UUID.test(team) ? team : "", network: NETWORK.test(network) ? network : "" };
}

function failedParams({ team, network }: FailedFilter, { limit, offset }: Pick<Page, "limit" | "offset">, withLimit: boolean) {
  const p = new URLSearchParams();
  if (team) p.set("team_id", team);
  if (network) p.set("platform", network);
  if (withLimit || limit !== DEFAULT_LIMIT) p.set("limit", String(limit));
  if (offset > 0) p.set("offset", String(offset));
  return p;
}

// The filters and the page as a query string, for the page's own links; defaults and empty parts are left out.
export function failedQuery(filter: FailedFilter, page: Pick<Page, "limit" | "offset">) {
  const p = failedParams(filter, page, false);
  return p.size ? `?${p}` : "";
}

// Posts whose publishing failed, newest first; `total` counts every match, not only this page. The limit is always sent.
export const listFailedPosts = (filter: FailedFilter, page: Pick<Page, "limit" | "offset">) =>
  api<FailedPosts>(`/v1/admin/failed-posts?${failedParams(filter, page, true)}`);

// A comped plan is free, with no Stripe and no end. Both need a sign-in from the last 10 minutes (reauth_required);
// comping answers has_paid_plan over a live paid plan, ending answers not_found when there is no live comp.
export const compPlan = (team: string, plan: "scheduler" | "automation" | "agency") => api<"ok">(`/v1/admin/teams/${team}/plan`, "PUT", { plan });
export const endCompPlan = (team: string) => api<"ok">(`/v1/admin/teams/${team}/plan`, "DELETE");

// The most an admin may give one team: 1 TiB, brain's own limit.
export const MAX_STORAGE_BYTES = 1024 ** 4;

// What `setStorageBudget` answers: the team's storage after the change.
export type TeamStorage = { used: number; budget: number };
// A team's own upload budget in bytes, or null back to brain's default. 0 is unlimited for it.
export const setStorageBudget = (team: string, bytes: number | null) =>
  api<TeamStorage>(`/v1/admin/teams/${team}/storage-budget`, "PUT", { bytes });

// The budget box: blank means no override (brain's default), digits are bytes. Anything else is
// refused before the call, as is a value brain would answer 422 to. `null` clears the override.
export function parseStorageBytes(text: string): number | null | "invalid" {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t) || !Number.isSafeInteger(Number(t)) || Number(t) > MAX_STORAGE_BYTES) return "invalid";
  return Number(t);
}


export type SignupMode = "open" | "closed" | "domains";
// `source`: "env" while the rules still come from the server's environment, "saved" once saved here.
// `env_set`: the server's .env sets REGISTRATION_DISABLED or SIGNUP_DOMAINS (even to the default), so whoever runs it has decided. Left out by an older brain.
export type SignupSettings = { mode: SignupMode; domains: string[]; source: "env" | "saved"; env_set?: boolean };
export const SIGNUP_PATH = "/admin/settings";
export const getSignupSettings = () => api<SignupSettings>("/v1/admin/settings/signup");
// Needs a sign-in from the last 10 minutes, else brain answers reauth_required.
export const saveSignupSettings = (mode: SignupMode, domains: string[]) =>
  api<SignupSettings>("/v1/admin/settings/signup", "PUT", { mode, domains });

// The domains box as a list: one entry per line or comma, trimmed, lowercased, without repeats. brain checks each entry.
export const parseDomains = (text: string) => [...new Set(text.split(/[\s,]+/).map((d) => d.toLowerCase()).filter(Boolean))];

// The social apps (brain's `/v1/admin/settings/apps`). Connecting an account at Meta, X, LinkedIn, TikTok, Pinterest, Threads or
// Google needs the credentials of an app made at that network, and every install makes its own. They come from the server's
// settings or, replacing those, from here; a save works at once, with no restart.
// `source`: "saved" once set here, "env" while they come from the server's own settings, "none" before either.
// `has_secret`: a secret is in use, whichever the source. brain never returns it, only `secret_masked` (the last four characters). `redirect_uris`: every address the app must allow
// (the first is `redirect_uri`); Google's app also serves sign-in, so it lists two. `extra`: an optional value kept beside the
// secret, Meta's and Threads' webhook verify token (`set` once saved here; the value is never shown).
export type SocialApp = {
  provider: string;
  name: string;
  configured: boolean;
  source: "saved" | "env" | "none";
  client_id: string | null;
  has_secret: boolean;
  id_label: string;
  secret_label: string;
  redirect_uri: string;
  redirect_uris: string[];
  docs_url: string;
  // The verify token. `required`: comments and messages arrive only through its webhook (Meta). `in_use`: one is in force, saved here
  // or from the server's settings. `help` says what it is for. An older brain sends none of the three.
  extra: { name: string; label: string; set: boolean; masked?: string | null; required?: boolean; in_use?: boolean; help?: string }[];
  // What the secret in use shows of itself (`••••••••ab12`); null when none. An older brain sends none.
  secret_masked?: string | null;
  // Where the network sends events, the permissions to ask for and what review means, from brain. An older brain sends none of them.
  webhook_uris?: string[];
  scopes?: string[];
  notes?: string[];
  // The approval tick (Meta Human Agent, LinkedIn Community Management API), saved at once; `source` is saved, env or none.
  flag?: { label: string; help: string; on: boolean; source: "saved" | "env" | "none" } | null;
};
export type SocialAppBody = { client_id: string; client_secret?: string; extra?: string };
export const listSocialApps = () => api<SocialApp[]>("/v1/admin/settings/apps");
// Needs a sign-in from the last 10 minutes, else brain answers reauth_required (`api` asks the person to confirm and sends it again).
export const saveSocialApp = (provider: string, body: SocialAppBody) =>
  api<SocialApp>(`/v1/admin/settings/apps/${encodeURIComponent(provider)}`, "PUT", body);
// The saved app goes; the server's own settings apply again, or the network is off. The answer is the app as it now stands.
export const removeSocialApp = (provider: string) => api<SocialApp>(`/v1/admin/settings/apps/${encodeURIComponent(provider)}`, "DELETE");

// Ticks or unticks the approval of a network. Needs a sign-in from the last 10 minutes, like a save.
export const saveSocialAppFlag = (provider: string, enabled: boolean) =>
  api<SocialApp>(`/v1/admin/settings/apps/${encodeURIComponent(provider)}/flag`, "PUT", { enabled });

// A fresh verify token for a webhook: 32 random bytes as URL-safe base64 (43 characters), made here and sent only when the app is saved.
export function newVerifyToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// The part of /docs/self-hosted/apps that covers a network (the ids are set in components/docs.tsx).
const docsAnchor: Record<string, string> = {
  meta: "facebook-and-instagram",
  threads: "threads",
  linkedin: "linkedin",
  "linkedin-pages": "linkedin-pages",
  x: "x",
  tiktok: "tiktok",
  pinterest: "pinterest",
  google: "youtube",
};
export const appDocsHref = (provider: string) => `/docs/self-hosted/apps${docsAnchor[provider] ? `#${docsAnchor[provider]}` : ""}`;

export const appStatusText: Record<SocialApp["source"], string> = {
  none: "Not set up",
  saved: "Set up from the admin panel",
  env: "Set up from the server's settings",
};

// What a Save sends. The id is trimmed. A secret left blank is left out, and brain keeps the saved one. The extra value is sent only
// once it was typed in, so a save that does not touch it keeps what is saved.
export function appBody(id: string, secret: string, extra: string | null): SocialAppBody {
  const body: SocialAppBody = { client_id: id.trim() };
  if (secret.trim()) body.client_secret = secret.trim();
  if (extra !== null && extra.trim()) body.extra = extra.trim();
  return body;
}

// Where to open the page that sets the apps up, from a message about a network that is not set up.
export const SOCIAL_APPS_PATH = "/admin/settings/apps";

// The site admins (brain's `/v1/admin/admins`): `ADMIN_EMAILS`, `OWNER_EMAIL`, the people named here and, while nobody is named, the
// oldest account. `source`: "env" and "owner" come from the server's settings and cannot be removed here; "saved" were named
// here; "first_user" is the stand-in while nobody is named (`notice` is then "first_user" and the page asks for a name).
export type AdminSource = "env" | "owner" | "saved" | "first_user";
export type SiteAdmin = { email: string; source: AdminSource; removable: boolean };
export type AdminList = { admins: SiteAdmin[]; notice: "first_user" | null };
export const listAdmins = () => api<AdminList>("/v1/admin/admins");
// Both need a sign-in from the last 10 minutes (`api` asks the person to confirm and sends it again).
export const addAdmin = (email: string) => api<AdminList>("/v1/admin/admins", "POST", { email: email.trim() });
export const removeAdmin = (email: string) => api<AdminList>(`/v1/admin/admins/${encodeURIComponent(email)}`, "DELETE");

export const adminSourceText: Record<AdminSource, string> = {
  env: "Set in the server's settings (ADMIN_EMAILS)",
  owner: "The owner set in the server's settings (OWNER_EMAIL)",
  saved: "Named here",
  first_user: "The first account on this server",
};

export const ADMINS_PATH = "/admin/admins";

// The server settings an admin can save here instead of environment variables (brain's `/v1/admin/server-settings`), by group.
// `source`: "saved" once set here, "env" while the value comes from the server's own settings, "none" before either. A secret is
// never returned: `value` is null and `has_value` says one is in use. `restart`: only takes effect after the server restarts.
export type ServerSetting = {
  key: string;
  label: string;
  help: string;
  secret: boolean;
  env: string;
  restart: boolean;
  source: "saved" | "env" | "none";
  has_value: boolean;
  value: string | null;
  // What applies while nothing is saved and the server's own setting names nothing (a number in its own unit: days, bytes). An older brain sends none.
  default?: string | null;
  // What applies once nothing is saved here: the server's own setting, else the default. null for a secret. An older brain sends none.
  fallback?: string | null;
  // What a secret in use shows of itself (`••••••••ab12`, only dots when it is short; the SMTP address with its password hidden:
  // `smtps://user:••••@host:465`). null for a setting that is not a secret or has no value. An older brain sends none.
  masked?: string | null;
};
// The email group also says whether a mail provider is set up (`provider`: "resend", "smtp" or "log", where mail only goes to the log).
// The storage group says what the running server uses (`provider`: "bucket" or "disk") and whether a restart is due (`restart_pending`).
export type MailProvider = "resend" | "smtp" | "log";
export type ServerSettingGroup = {
  group: string;
  label: string;
  help: string;
  configured?: boolean;
  provider?: string;
  restart_pending?: boolean;
  settings: ServerSetting[];
};
export type ServerSettings = { groups: ServerSettingGroup[] };
export const getServerSettings = () => api<ServerSettings>("/v1/admin/server-settings");
// Saves several together, all or none, and applies them at once. A blank value clears a setting that is not a secret and keeps a secret.
// Needs a sign-in from the last 10 minutes (`api` asks the person to confirm and sends it again).
export const saveServerSettings = (values: Record<string, string>) => api<ServerSettings>("/v1/admin/server-settings", "PUT", { values });
// The saved value goes; the server's own setting applies again.
export const removeServerSetting = (key: string) => api<ServerSettings>(`/v1/admin/server-settings/${encodeURIComponent(key)}`, "DELETE");
export const sendTestMail = (to: string) => api<{ ok: boolean }>("/v1/admin/server-settings/email/test", "POST", { to: to.trim() });

// What a setting is worth with nothing saved for it: after a removal, or a save of an empty box.
export const withoutSaved = (s: ServerSetting) => s.fallback ?? s.default ?? "";

// Keys that only work together, so removing one removes the other too.
export const PAIRED_KEYS = ["site.turnstile_site_key", "site.turnstile_secret_key", "google_drive.picker_api_key", "google_drive.app_id"];

export const groupOf = (s: ServerSettings, group: string) => s.groups.find((g) => g.group === group) ?? null;
export const EMAIL_PATH = "/admin/settings/email";

export const mailProviderText: Record<MailProvider, string> = {
  resend: "Sending mail through Resend",
  smtp: "Sending mail through your own mail server",
  log: "Not set up: sign-in links are only written to the server's log",
};

// What a Save sends: the address always (a blank one clears it); a secret only once something was typed, so a save that does not
// touch it keeps what is saved.
export function emailBody(from: string, resendKey: string, smtpUrl: string): Record<string, string> {
  const values: Record<string, string> = { "mail.from": from.trim() };
  if (resendKey.trim()) values["mail.resend_api_key"] = resendKey.trim();
  if (smtpUrl.trim()) values["mail.smtp_url"] = smtpUrl.trim();
  return values;
}

export const STORAGE_PATH = "/admin/settings/storage";
export const AI_PATH = "/admin/settings/ai";
export const BILLING_PATH = "/admin/settings/billing";
export const SITE_PATH = "/admin/settings/site";
export const MONITORING_PATH = "/admin/settings/monitoring";
export const SERVER_PATH = "/admin/settings/server";
export const TERMS_REQUIRED_KEY = "server.terms_required";
export const TERMS_URL_KEY = "server.terms_url";
export const PRIVACY_URL_KEY = "server.privacy_url";
export const RETENTION_KEY = "server.inbox_retention_days";
export const TEAM_STORAGE_KEY = "server.team_storage_bytes";
export const MEDIA_MAX_KEY = "server.media_max_bytes";

// A number the page shows in a unit people think in (days, GB, MB) while brain keeps it as the number its environment variable takes.
export type Unit = { factor: number; unit: string };
export const SERVER_UNITS: Record<string, Unit> = {
  [RETENTION_KEY]: { factor: 1, unit: "days" },
  [TEAM_STORAGE_KEY]: { factor: 1024 ** 3, unit: "GB" },
  [MEDIA_MAX_KEY]: { factor: 1024 ** 2, unit: "MB" },
};

// What brain keeps, as it is shown: "1073741824" in MB is "1024". Anything that is not a whole count of bytes comes back as it is.
export function toUnit(stored: string, { factor }: Unit): string {
  const n = Number(stored);
  if (!stored.trim() || !Number.isFinite(n) || n < 0) return stored;
  return String(Number((n / factor).toFixed(3)));
}

// What was typed, as brain keeps it: "0.5" GB is "536870912". A box left empty stays empty (the default applies); something that is not a plain
// number goes on as typed, so brain refuses it and the page says so.
export function fromUnit(typed: string, { factor }: Unit): string {
  const text = typed.trim();
  if (!text) return "";
  const n = Number(text);
  if (!/^\d+(\.\d+)?$/.test(text) || !Number.isFinite(n)) return text;
  return String(Math.round(n * factor));
}

// A setting's value in force: what is saved or set by the server, else its default.
export const inUse = (s: ServerSetting): string | null => s.value ?? s.default ?? null;

// The words for where a value in force comes from.
export const sourceText = (s: ServerSetting) => (s.source === "saved" ? "saved here" : s.source === "env" ? "set by the server's own settings" : "the default");
export const SENTRY_DSN_KEY = "monitoring.sentry_dsn";
// Posts one marked test error from brain to the Sentry address in force and says whether Sentry took it (`event_id` is what to look for in
// Sentry; `running` is false while the API server still waits for a restart to use the address).
export type ErrorTrackingChecked = { ok: boolean; host: string; event_id: string; running: boolean };
export const testErrorTracking = () => api<ErrorTrackingChecked>("/v1/admin/server-settings/monitoring/test", "POST");
// Writes, reads and deletes one small file in the saved bucket (or the disk when none is saved), so the keys are proven.
export const testStorage = () => api<{ ok: boolean; provider: "bucket" | "disk" }>("/v1/admin/server-settings/storage/test", "POST");

// What a Save sends for any group: a plain setting always (a blank one clears it), a secret only once something was typed, so a
// save that does not touch it keeps what is saved. `typed` is keyed by setting key.
export function settingsBody(group: ServerSettingGroup, typed: Record<string, string>): Record<string, string> {
  const values: Record<string, string> = {};
  for (const s of group.settings) {
    const v = (typed[s.key] ?? "").trim();
    if (!s.secret || v) values[s.key] = v;
  }
  return values;
}

// "Check my setup": brain runs its checks on demand and answers one line each. A line never carries a secret
// or an environment value; `fix_link` is a path of this app (an admin settings page or a docs page).
export const DIAGNOSTICS_PATH = "/admin/settings/diagnostics";
export type CheckStatus = "ok" | "warn" | "fail" | "skipped";
export type Check = { id: string; label: string; status: CheckStatus; detail: string; fix: string | null; fix_link: string | null };
// One loop of brain's scheduler and when it last finished a round (`null` before the first); `stale` after three silent periods.
export type LoopTick = { name: string; period_seconds: number; last_tick_at: string | null; stale: boolean };
export type Diagnostics = { checked_at: string; checks: Check[]; loops: LoopTick[] };
// The checks wait on slow things (a bucket, the server's own public address), so this call is given longer than most.
export const runDiagnostics = (origin: string | null) => api<Diagnostics>("/v1/admin/diagnostics", "POST", { origin }, 30_000);

// Words, not only colours: a row says its state in text too.
export const checkStatusText: Record<CheckStatus, string> = { ok: "OK", warn: "Look at this", fail: "Broken", skipped: "Not checked" };

// One line over the list: "1 broken, 2 to look at, 7 fine, 1 not checked."
export function checksSummary(checks: Check[]): string {
  if (checks.length === 0) return "";
  const n = (s: CheckStatus) => checks.filter((c) => c.status === s).length;
  const parts = [
    [n("fail"), "broken"],
    [n("warn"), "to look at"],
    [n("ok"), "fine"],
    [n("skipped"), "not checked"],
  ] as const;
  return `${parts.filter(([count]) => count > 0).map(([count, what]) => `${count} ${what}`).join(", ")}.`;
}

// The page for a fix, only when brain names one of our own: an admin page or a docs page, never another site.
export function fixHref(link: string | null | undefined): string | null {
  return link && /^\/(admin|docs)\/[A-Za-z0-9/_-]*(#[A-Za-z0-9_-]+)?$/.test(link) ? link : null;
}
export const fixLinkText = (href: string) => (href.startsWith("/docs/") ? "Read the guide" : "Open the settings");

// "every minute", "every 10 minutes", "every day": how often a loop runs.
export function periodText(seconds: number): string {
  if (seconds % 86_400 === 0) return seconds === 86_400 ? "every day" : `every ${seconds / 86_400} days`;
  if (seconds % 3600 === 0) return seconds === 3600 ? "every hour" : `every ${seconds / 3600} hours`;
  if (seconds % 60 === 0) return seconds === 60 ? "every minute" : `every ${seconds / 60} minutes`;
  return `every ${seconds} seconds`;
}
