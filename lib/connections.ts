import { api, getTabTeam, type Failure } from "@/lib/auth";
import { isSelfHostedPage } from "@/lib/edition-client";
import { apiUrl } from "@/lib/waitlist";

export type XPlan = "free" | "paid";
export type ConnectionStatus = "ok" | "expiring" | "reconnect";

export type Connection = {
  id: string;
  provider: string;
  external_id: string;
  handle: string | null;
  display_name: string | null;
  avatar_url: string | null;
  token_expires_at: string | null;
  set_ids: string[];
  // The composer ticks the account for a new post. Absent from an older brain, which means on.
  post_by_default?: boolean;
  // Bluesky: the app password may read and send DMs. brain re-checks it on every poll.
  dm_access: boolean;
  // The platform refused the account's token (a publish, a renewal or the inbox found out), so it must be connected again. Absent otherwise.
  reconnect?: boolean;
  // Threads: Threads refused reading replies because the account was connected before that permission was asked for, so no replies
  // reach the inbox until it is connected again. Absent otherwise.
  replies_denied?: boolean;
  // ok; expiring: the token ends within 7 days (token_expires_at) and nothing renews it; reconnect: it expired or was refused.
  status?: ConnectionStatus;
  created_at: string;
  // X: the account may post 25,000 characters instead of 280. The user's `plan` when set, else what X reported. Absent when false.
  long_posts?: boolean;
  // X: whether X itself reported a paid plan (true or false). Absent when X said nothing.
  detected_long_posts?: boolean;
  // X: the user's setting, which beats what X reported. Absent when unset.
  plan?: XPlan;
  // Pinterest: the board a pin goes to when its post names none, and that board's name. Absent when unset.
  default_board_id?: string;
  default_board_name?: string;
  // Mastodon: the account's server (`mastodon.social`) and what that server allows a status, read at connect and daily. Absent elsewhere.
  // Telegram: whether the chat's inbox is on (`setTelegramInbox`). Absent for other networks and from a brain without the Telegram inbox.
  telegram_inbox?: boolean;
  mastodon_limits?: { max_characters: number; max_media_attachments: number; image_size_limit: number; video_size_limit: number };
};
export type Provider = { provider: string; configured: boolean };

export const listConnections = () => api<Connection[]>("/v1/connections");
export const listProviders = () => api<Provider[]>("/v1/connections/providers");
// 201 for a new account, 200 when the team already had it and the app password was replaced.
// brain chains several outbound calls to Bluesky (up to 10s each), so this waits longer.
export const CONNECT_TIMEOUT_MS = 30_000;
export const connectBluesky = (handle: string, appPassword: string) =>
  api<Connection>("/v1/connections/bluesky", "POST", { handle, app_password: appPassword }, CONNECT_TIMEOUT_MS);
// Telegram has no sign-in: the team's own bot posts to a channel or group. `chat` is the chat's @username, a t.me link or
// its numeric id (a private chat has only that). 201 for a new chat, 200 when the team already had it and the bot token
// was replaced. brain asks Telegram three things in a row, so this waits like the Bluesky connect.
export const connectTelegram = (botToken: string, chat: string) =>
  api<Connection>("/v1/connections/telegram", "POST", { bot_token: botToken, chat }, CONNECT_TIMEOUT_MS);
// Switches a Telegram chat's inbox on or off: brain points Telegram's webhook at itself (or removes it). 422 inbox_needs_public_address
// when brain is not reachable from the internet. brain asks Telegram twice, so this waits like the connect.
export const setTelegramInbox = (id: string, enabled: boolean) =>
  api<{ enabled: boolean }>(`/v1/connections/${encodeURIComponent(id)}/telegram-inbox`, "PUT", { enabled }, CONNECT_TIMEOUT_MS);
// What brain answers a Telegram connect with, in words. The two lists say which field a code is about, so only that one is marked.
export const telegramTokenCodes: Failure[] = ["invalid_token"];
export const telegramChatCodes: Failure[] = ["invalid_chat", "chat_not_found", "chat_not_supported", "bot_cannot_post"];
export const telegramMessages: Partial<Record<Failure, string>> = {
  invalid_token: "Telegram didn't accept that bot token. Copy it again from @BotFather: it looks like 123456:ABC-DEF.",
  invalid_chat: "That isn't a chat SocialReins can read. Use the channel's @username, its t.me link or its numeric id, for example -1001234567890.",
  chat_not_found: "The bot can't see that chat. Add the bot to the channel or group first, then check the @username or numeric id.",
  chat_not_supported: "That is a private chat with a person. Connect a channel or a group.",
  bot_cannot_post:
    "The bot can't post there yet. In a channel, make it an administrator that can post messages. In a group, make it an administrator, or let members send messages, photos and videos.",
  inbox_needs_public_address:
    "Needs a public address: this install is not reachable from the internet, so Telegram cannot send messages in. Publishing still works.",
  telegram_unreachable: "Telegram couldn't be reached. Try again in a moment.",
  telegram_failed: "Telegram didn't let SocialReins connect the chat. Try again in a moment.",
  timeout: "Telegram is taking a long time to answer. The chat may still connect, so close this and check your accounts before trying again.",
  rate_limited: "Too many connection attempts. Wait a while, then try again.",
  forbidden: "Only team owners and admins can connect or disconnect accounts.",
};
// What goes in the Chat box to connect an account again: its @username, else its numeric id.
export const telegramChat = (c: Pick<Connection, "handle" | "external_id">) => c.handle || c.external_id;
// A handle with one @ in front: brain keeps a Telegram chat's as "@name" and every other network's bare.
export const atHandle = (handle: string) => (handle.startsWith("@") ? handle : `@${handle}`);
// What the account needs from the user now. An older brain sends only the `reconnect` flag.
export const attention = (c: Connection): "expiring" | "reconnect" | null =>
  c.status === "reconnect" || c.reconnect ? "reconnect" : c.status === "expiring" ? "expiring" : null;
export const needingReconnect = (list: Connection[]) => list.filter((c) => attention(c) !== null);
export const endDate = (c: Connection) => (c.token_expires_at ? new Date(c.token_expires_at).toLocaleDateString(undefined, { dateStyle: "medium" }) : "");
export const disconnect = (id: string) => api(`/v1/connections/${encodeURIComponent(id)}`, "DELETE");

// brain names Facebook and Instagram together as "meta".
export const providerKey = (platform: string) => (platform === "facebook" || platform === "instagram" ? "meta" : platform);
export const metaName = "Facebook and Instagram";

// Platforms that connect by OAuth: a full-page navigation to brain, which sends the browser to the
// platform and back to /connections.
// "linkedin-pages" is LinkedIn's second app, for Company Pages: it connects `linkedin` accounts, so only a connect says it.
export const LINKEDIN_PAGES = "linkedin-pages";
export const oauthProviders = new Set(["threads", "linkedin", LINKEDIN_PAGES, "x", "tiktok", "youtube", "pinterest", "facebook", "instagram"]);
// The connect that renews an account: a LinkedIn Page signs in through the Pages app, not the one for profiles.
export const connectOf = (c: Pick<Connection, "provider" | "external_id">) =>
  c.provider === "linkedin" && c.external_id.startsWith("urn:li:organization:") ? LINKEDIN_PAGES : c.provider;
// Platforms that connect through a form in this web app: Bluesky's app password, Telegram's bot token and chat. Mastodon's form asks
// only for the server, then sends the browser through brain to that server's own sign-in (`mastodonConnectUrl`).
export const formProviders = new Set(["bluesky", "telegram", "mastodon"]);
// Platforms with a connect flow in this web app. The rest wait for theirs.
export const connectable = new Set([...formProviders, ...oauthProviders]);
// Whether Add account lists the platform at all. A brain from before Telegram does not name it among its providers, and
// there is nothing an owner could set up to change that, so it is not offered, not shown as "Not set up".
export const offered = (platform: string, providers: Provider[]) =>
  (platform !== "telegram" && platform !== "mastodon") || providers.some((p) => p.provider === platform);
// The provider names brain's callback puts in the URL.
const callbackProviders = new Set([...oauthProviders, "mastodon"].map(providerKey));

// One Meta login connects Pages and their Instagram accounts; brain keeps the granted ones (tokens
// included) for 15 minutes and lands on ?pick=meta so the user picks which to connect.
export type MetaChoice = { id: string; name: string; picture_url: string | null };
export type MetaChoices = { facebook: MetaChoice[]; instagram: MetaChoice[] };
export const metaPickPending = (search: string) => new URLSearchParams(search).get("pick") === "meta";
export const getMetaPick = () => api<MetaChoices>("/v1/connections/meta/pick");
export const pickMeta = (facebook: string[], instagram: string[]) =>
  api<Connection[]>("/v1/connections/meta/pick", "POST", { facebook, instagram });
export const cancelMetaPick = () => api("/v1/connections/meta/pick", "DELETE");

// brain checks the session and the role, and connects to the team this tab is on (a page
// navigation cannot send the X-Team header, so the code rides in the query). `inbox` asks X for
// the inbox scopes too: used on reconnect, so a reply error never replaces the account's DMs,
// likes and hiding with a publishing-only grant.
export const connectUrl = (platform: string, inbox = false) => {
  const team = getTabTeam();
  const q = new URLSearchParams();
  if (team) q.set("team", team);
  if (inbox && providerKey(platform) === "x") q.set("inbox", "1");
  const query = q.toString();
  return `${apiUrl}/connections/${encodeURIComponent(providerKey(platform))}/redirect${query ? `?${query}` : ""}`;
};

// Mastodon's connect starts with the server the person types (`mastodon.social`, a profile link or `@name@mastodon.social`); brain
// normalises it and says `invalid_host` when it is not one. The server is the only thing in the address besides the team.
export const mastodonConnectUrl = (host: string) => {
  const team = getTabTeam();
  return `${apiUrl}/connections/mastodon/redirect?host=${encodeURIComponent(host.trim())}${team ? `&team=${encodeURIComponent(team)}` : ""}`;
};
// What a Mastodon account's server is, for the account's row: `@user@server` names it already, so this is only for a bare handle.
export const mastodonServer = (c: Pick<Connection, "handle" | "external_id">) => c.external_id.split("@")[1] ?? c.handle?.split("@")[2] ?? "";

// An OAuth connect leaves the page, and brain's callback doesn't say which account it made. So the
// picked set and the accounts already here wait in sessionStorage, to find the new one on the way back.
const STARTED = "connect-started";
// Longer than brain keeps an OAuth state (10 minutes); an older note is from a connect that was given up.
const STARTED_MS = 15 * 60_000;
export function rememberConnect(set: string, ids: string[]) {
  try {
    sessionStorage.setItem(STARTED, JSON.stringify({ set, ids, at: Date.now(), team: getTabTeam() }));
  } catch {
    // Storage refused (private window): the account still connects, into Default only.
  }
}
export function takeConnect(): { set: string; ids: string[] } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(STARTED) ?? "null");
    sessionStorage.removeItem(STARTED);
    // The note is about one team's set and accounts: on another team's page (the return can land on the team opened last) it means nothing.
    return v && typeof v.set === "string" && Array.isArray(v.ids) && Date.now() - v.at < STARTED_MS && v.team === getTabTeam() ? v : null;
  } catch {
    return null;
  }
}

export type ConnectResult = { provider: string; error: string | null };
// What brain's callback put in the URL: ?connected=<provider>, or ?connect_error=<code>&provider=<provider>.
export function connectResult(search: string): ConnectResult | null {
  const q = new URLSearchParams(search);
  const connected = q.get("connected");
  const error = q.get("connect_error");
  const provider = connected ?? q.get("provider") ?? "";
  // Only our own providers, so a crafted link can't put arbitrary text on the page.
  if (!callbackProviders.has(provider)) return null;
  if (connected) return { provider, error: null };
  return error ? { provider, error } : null;
}

export function connectResultText({ provider, error }: ConnectResult, name: string, admin = false): string {
  const platform = name || "the platform";
  switch (error) {
    case null:
      // brain only says connected=meta when every granted account was already here.
      return provider === "meta"
        ? `Your ${platform} accounts were already connected. Their sign-ins are renewed.`
        : provider === LINKEDIN_PAGES
          ? "Connected your LinkedIn Pages."
          : `Connected your ${platform} account.`;
    case "no_pages":
      return "Facebook didn't share any Pages. Connect again and pick at least one Page when Facebook asks.";
    case "linkedin_no_pages":
      return "That LinkedIn account isn't a super admin of any Page. Sign in as someone who is, then connect again.";
    case "no_channel":
      return "That Google account has no YouTube channel. Create one on YouTube, then connect again.";
    case "missing_scopes":
      return provider === "x"
        ? "Tick every permission when X asks, they are all needed to post, upload media and delete posts."
        : provider === "tiktok"
          ? "Tick every permission when TikTok asks, they are all needed to post videos and photos."
          : provider === "pinterest"
            ? "Allow everything when Pinterest asks, it is all needed to see your boards and create pins."
          : "Tick every permission when YouTube asks, they are all needed to upload and delete videos.";
    case "not_configured":
      return notSetUpText(platform, admin);
    case "unauthorized":
      return `Your session ended. Sign in again, then connect ${platform}.`;
    case "forbidden":
      return "Only team owners and admins can connect or disconnect accounts.";
    case "rate_limited":
      return "Too many connection attempts. Wait a while, then try again.";
    case "invalid_host":
      return "That doesn't look like a Mastodon server. Type its name, like mastodon.social.";
    case "not_mastodon":
      return "That server doesn't answer as Mastodon does, so SocialReins can't connect to it. Check the name, or try another server.";
    case "mastodon_unreachable":
      return "That Mastodon server couldn't be reached. Check the name and try again in a moment.";
    case "expired":
      return `That ${platform} sign-in expired or didn't start in this browser. Try again.`;
    case "cancelled":
      return `${platform} connection was cancelled.`;
    case "threads_not_eligible":
      return "Threads only lets public profiles of people 18 or older use apps like SocialReins. Make the profile public in Threads, then connect again.";
    case "linkedin_failed":
    case `${provider}_failed`:
      return `${platform} didn't let SocialReins connect the account. Try again in a moment.`;
    default:
      return `Something went wrong connecting ${platform}. Try again.`;
  }
}

// What to say about a network this server has no app for: connecting needs an app made at that network, with its credentials
// pasted in the admin console (Social apps). A site admin can do it; anyone else is told whom to ask. On Cloud there is nobody to ask:
// the network is simply not open yet.
export function notSetUpText(platform: string, admin: boolean, selfHosted: boolean = isSelfHostedPage()): string {
  if (!admin && !selfHosted) return `${platform} isn't available on SocialReins Cloud yet.`;
  return admin
    ? `${platform} isn't set up on this server yet. Create an app on ${platform} and paste its credentials under Social apps.`
    : `${platform} isn't set up on this server yet. Ask the administrator of this server to set up ${platform} (Admin console, Social apps).`;
}

export type ProviderState = "available" | "coming_soon" | "not_configured";
export function providerState(platform: string, providers: Provider[]): ProviderState {
  const configured = providers.find((p) => p.provider === providerKey(platform))?.configured ?? false;
  if (!configured) return "not_configured";
  return connectable.has(platform) ? "available" : "coming_soon";
}

// Only Bluesky's image CDN path, Meta's image CDNs, YouTube's channel pictures and video thumbnails, X's and Pinterest's profile pictures and TikTok's avatars are allowed by the
// CSP's img-src (proxy.ts), so anything else falls back to an initial.
const metaImageHosts = [".fbcdn.net", ".cdninstagram.com", ".tiktokcdn.com", ".tiktokcdn-us.com"];
const exactImageHosts = ["yt3.ggpht.com", "yt3.googleusercontent.com", "i.ytimg.com", "pbs.twimg.com", "i.pinimg.com"];
export function safeAvatar(url: string | null) {
  if (!url) return null;
  if (url.startsWith("https://cdn.bsky.app/img/")) return url;
  // brain's own kept copy of a picture a network only lends out (a Facebook commenter's photo): its origin is in img-src.
  if (url.startsWith(`${apiUrl}/pictures/`)) return url;
  try {
    const u = new URL(url);
    const allowed = metaImageHosts.some((h) => u.hostname.endsWith(h)) || exactImageHosts.includes(u.hostname);
    return u.protocol === "https:" && allowed ? url : null;
  } catch {
    return null;
  }
}

// X: who decided the account's post length. `unknown`: the user set nothing and X did not report a paid plan, so 280 applies.
export const xPlanSource = (c: Connection): "you" | "x" | "unknown" => (c.plan ? "you" : c.detected_long_posts !== undefined ? "x" : "unknown");
// After connecting X, an account not on a paid plan is asked which plan it is on, in case X's answer was missing or wrong.
export const xPlanAsk = (c: Connection) => c.provider === "x" && !c.long_posts;
// `null` goes back to what X reported.
export const setPostDefault = (id: string, on: boolean) => api<Connection>(`/v1/connections/${encodeURIComponent(id)}/default`, "PUT", { post_by_default: on });
export const setXPlan = (id: string, plan: XPlan | null) => api<Connection>(`/v1/connections/${encodeURIComponent(id)}/plan`, "PUT", { plan });
// Whether a post for `setId` may take X's long limit: the set has X accounts and every one of them takes long posts.
export const xLongPosts = (accounts: Connection[], setId: string) => {
  const xs = accounts.filter((a) => a.provider === "x" && a.set_ids.includes(setId));
  return xs.length > 0 && xs.every((a) => a.long_posts === true);
};
