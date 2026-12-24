import { api, failure, request, type Failure } from "@/lib/auth";
import { refreshAttention } from "@/lib/attention-signal";
import { atHandle, CONNECT_TIMEOUT_MS, type Connection } from "@/lib/connections";
import { mastodonLength, X_LONG_CHARS } from "@/lib/counts";
import { graphemes, threadsLength, utf8Bytes, xWeight } from "@/lib/posts";
import { platformName } from "@/components/platform-icons";
import { defaultShortcuts, shortcutKeyLabel, typing as typingIn, type ShortcutId, type ShortcutKeys } from "@/lib/shortcuts";

export type Kind = "comment" | "mention" | "dm";
export const KINDS: Kind[] = ["comment", "mention", "dm"];
export type ActivityKind = "follow" | "like" | "repost";
export const isActivity = (kind: Item["kind"]): kind is ActivityKind => kind === "follow" || kind === "like" || kind === "repost";
// What the item list can be narrowed to: a kind, or all the quiet activity.
// "comments" is comments and mentions together, what the Comments page lists.
export type ListKind = Kind | "comments" | "activity";
export type ItemState = "open" | "done";

// What narrows an inbox beyond its accounts. Empty lists mean any.
// `follows` also lists new followers (done, no reply) under Done in this inbox, outside Activity.
export type Filters = { kinds: Kind[]; keywords: string[]; unanswered: boolean; follows?: boolean };
// A custom inbox holds the items of its accounts; "All" (`is_all`) holds every item and no `account_ids`.
// `open_count` (open items, follows left out) comes with the list only; a narrowed view asks
// `countItems` for what it shows.
export type Inbox = { id: string; number: number; name: string; is_all: boolean; account_ids: string[]; filters: Filters; open_count?: number; open_dm_count?: number; open_comment_count?: number; created_at: string; updated_at: string };

// Platforms whose accounts have an inbox.
export const INBOX_PLATFORMS = ["bluesky", "facebook", "instagram", "threads", "x", "youtube", "telegram", "mastodon"];
export const inboxCapable = <A extends { provider: string }>(accounts: A[]) => accounts.filter((a) => INBOX_PLATFORMS.includes(a.provider));
export const inboxName = (i: Inbox) => (i.is_all ? "All inboxes" : i.name);
// What an inbox listens to, in one plain line, so a DM inbox and a comments inbox are told apart:
// "Comments and mentions from 2 accounts on Instagram", "DMs from 3 accounts", "DMs, comments and
// mentions from these accounts". No kind ticked means every kind, and so does all three: named in
// full, so a badge beside it that counts comments too is not read as DMs only. The network is named
// only when every account is on one; accounts not in the list (gone or still loading) are left out
// of the network count but still counted.
export type Listening = { kinds: Kind[]; accountIds: string[]; accounts: { id: string; provider: string }[]; all?: boolean; follows?: boolean };
const listeningKinds = (kinds: Kind[]) => {
  const has = (k: Kind) => kinds.includes(k);
  const post = has("comment") && has("mention") ? "Comments and mentions" : has("comment") ? "Comments" : has("mention") ? "Mentions" : "";
  if (has("dm")) {
    if (!post) return "DMs";
    // All three is every kind.
    return has("comment") && has("mention") ? "DMs, comments and mentions" : has("comment") ? "DMs and comments" : "DMs and mentions";
  }
  return post || "DMs, comments and mentions";
};
export function listeningSummary({ kinds, accountIds, accounts, all, follows }: Listening): string {
  // "All inboxes" holds the DMs of every account with an inbox; the number says how many that is.
  if (all) {
    const n = inboxCapable(accounts).length;
    return n === 0 ? "DMs from every account" : n === 1 ? "DMs from your 1 account" : `DMs from all ${n} accounts`;
  }
  if (accountIds.length === 0) return "No accounts picked, so it would hold nothing.";
  const held = accounts.filter((a) => accountIds.includes(a.id));
  const networks = [...new Set(held.map((a) => a.provider))];
  const count = `${accountIds.length} ${accountIds.length === 1 ? "account" : "accounts"}`;
  return `${listeningKinds(kinds)} from ${count}${networks.length === 1 ? ` on ${platformName(networks[0]!)}` : ""}${follows ? ", and new followers" : ""}`;
}
// Inbox-capable accounts no custom inbox holds: their items show only in All inboxes.
export function unboxed<A extends { id: string; provider: string }>(accounts: A[], inboxes: Inbox[]) {
  const held = new Set(inboxes.flatMap((i) => i.account_ids));
  return inboxCapable(accounts).filter((a) => !held.has(a.id));
}
// The inbox before or after `id` in the switcher, wrapping around; null with fewer than two.
export function stepInbox(inboxes: Inbox[], id: string | undefined, by: 1 | -1) {
  if (inboxes.length < 2) return null;
  const at = Math.max(0, inboxes.findIndex((i) => i.id === id));
  return inboxes[(at + by + inboxes.length) % inboxes.length]!;
}
// A steady colour for a person without a picture: a hue from their id (else handle or name), dark enough for white text in both themes.
export function initialColour(author: Pick<Author, "id" | "handle" | "name">) {
  const key = author.id || author.handle || author.name || "?";
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 42% 40%)`;
}
export type Author = { id: string; handle: string | null; name: string | null; avatar_url: string | null };
// A person's reaction to a message on Messenger or Instagram: one each, the latest emoji wins.
// The name comes from their contact or what the network said; `emoji` may be Meta's own name for
// it (`love`) when it sent no character. Missing from an older brain.
export type Reaction = { name: string | null; handle: string | null; emoji: string; reacted_at: string };
export type Reply = {
  id: string;
  kind: "public" | "dm";
  text: string;
  remote_id: string | null;
  remote_url: string | null;
  sent_by: string | null;
  automation_id: string | null;
  created_at: string;
  // Written on the network itself, outside SocialReins; brain found it under the comment. Missing from an older brain.
  elsewhere?: boolean;
  // Reactions people put on it (Messenger, Instagram, Telegram), oldest first. Missing from an older brain.
  reactions?: Reaction[];
};
export type Item = {
  id: string;
  // The number in its address; the UUID `id` still works in brain's API and in old links.
  number: number;
  social_account_id: string;
  platform: string;
  // Activity (a new Bluesky follower, a like or repost of one of our posts) is quiet: stored done, listed only when asked for (`ListKind` "activity"), though an automation run links to a follow.
  kind: Kind | ActivityKind;
  remote_id: string;
  remote_url: string | null;
  convo_id: string | null;
  // The thread's first post, as the network names it; By post groups comments by it when no post of ours is known.
  root_remote_id?: string | null;
  // The post or comment it answers: a reply nests under its comment when grouped by post.
  parent_remote_id?: string | null;
  post_id: string | null;
  author: Author;
  text: string;
  received_at: string;
  state: ItemState;
  replied_at: string | null;
  // A Facebook or Instagram DM: when the person last read the conversation, from Meta's read event. Missing, or null, when Meta never said.
  read_by_them_at?: string | null;
  replies: Reply[];
  // The contact behind the author, its tags and the team member the item is assigned to. Missing from an older brain.
  contact_id?: string | null;
  contact_number?: number | null;
  contact_tags?: string[];
  assigned_to?: { id: string; name: string } | null;
  // A reply an automation's `ai_draft_reply` wrote and held for a person to review; never sent by itself. Missing from an older brain.
  ai_draft?: string | null;
  // The custom inboxes that hold it, for chips in All inboxes. Missing from an older brain.
  inbox_ids?: string[];
  // Photos, stickers, videos, files and links it carries, https only. Meta's links expire after a while. Missing from an older brain.
  attachments?: Attachment[];
  // Reactions people put on a message (Messenger, Instagram), oldest first; none on a comment. Missing from an older brain.
  reactions?: Reaction[];
  // Facebook and Instagram DMs: the emoji this account reacted with, and whether a reaction can be sent. Missing from an older brain.
  my_reaction?: string | null;
  can_react?: boolean;
  // Why a Facebook DM that looks reactable is not: `comment_chat`, the chat Facebook made from the person's comment (its notice
  // and the copy of the comment shown as a message). Meta takes a reaction once they message the Page. Missing otherwise.
  react_blocked?: "comment_chat" | null;
  // On a list row that stands for a whole DM conversation (the row is its latest DM); null or missing otherwise.
  conversation?: Conversation | null;
  // Facebook and Instagram comments: what was done to it from here and what still can be. Missing for anything else or from an older brain.
  moderation?: Moderation | null;
  // Facebook and Instagram DMs: how long Meta takes a reply. Missing for anything else or from an older brain.
  reply_window?: ReplyWindow | null;
  // YouTube comments: the video it is on (as last read). Missing for anything else.
  video?: { id: string; title: string; thumbnail_url: string | null; url: string } | null;
  // On any network, a reply carries the comment of the account it answers, with what was done to that one from here.
  // `id`, `replied_at` and `liked` are missing from an older brain.
  reply_to?: { id?: string; author_name: string | null; text: string; replied_at?: string | null; liked?: boolean } | null;
  // Comments and mentions: the post they sit under (ours when `id` is set, else as the network gave it when first read). Missing when unknown.
  post?: PostSummary | null;
  // A reply to this item queued or sending: after a reload the page shows it as Sending and polls the job. Missing when none or from an older brain.
  pending_reply?: {
    id: string;
    state: "queued" | "sending";
    input: { text: string; images?: { url: string; alt?: string }[]; suggestion?: PickedSuggestion; conversation?: boolean };
  };
};
export type PostSummary = {
  id: string | null;
  number: number | null;
  remote_id: string | null;
  text: string;
  media_url: string | null;
  posted_at: string | null;
  url: string | null;
  // The network's own counts, when brain read them: the post card shows them read only. Missing from an older brain.
  reply_count?: number | null;
  repost_count?: number | null;
  like_count?: number | null;
};
// Facebook and Instagram: hide, unhide, delete, like, unlike. LinkedIn: like, unlike. YouTube: hold (for review), publish again, reject (for good), ban the author too.
export type ModerationAction = "hide" | "unhide" | "delete" | "like" | "unlike" | "hold" | "publish" | "reject" | "ban";
export type Moderation = { hidden: boolean; liked: boolean; deleted: boolean; can: ModerationAction[]; rejected?: boolean };
export type ReplyWindow = { last_message_at: string; closes_at: string; human_agent_until: string | null; open: boolean };
export type Attachment = { kind: "image" | "video" | "sticker" | "gif" | "audio" | "file" | "link"; url: string; preview_url?: string };
export const attachmentName: Record<Attachment["kind"], string> = { image: "Photo", video: "Video", sticker: "Sticker", gif: "GIF", audio: "Audio", file: "File", link: "Link" };
// What a list row says: the text, else what the item carries ("Photo", "Sticker and 1 more"), never "(no text)" when it carries something.
export function itemSummary(i: Pick<Item, "text" | "attachments"> & { kind?: Item["kind"]; platform?: string }): string {
  if (i.text) return i.text;
  if (i.kind === "like") return "Liked your post";
  if (i.kind === "repost") return "Reposted your post";
  if (i.kind === "follow") return "Followed you";
  const [first, ...rest] = i.attachments ?? [];
  if (!first) return i.platform === "linkedin" ? "LinkedIn comment, open it to read" : "(no text)";
  return rest.length ? `${attachmentName[first.kind]} and ${rest.length} more` : attachmentName[first.kind];
}
// A Facebook or Instagram comment that arrives with no text and nothing attached: the network did not pass on what it holds
// (a sticker, an emoji or a picture are the usual), and a LinkedIn one whose text brain blanked after two days, as LinkedIn
// asks. Said so in the reader, with the way to see it; null for anything else.
export function missingContent(i: Pick<Item, "text" | "kind" | "platform" | "attachments">): string | null {
  if (!i.text && i.kind === "comment" && i.platform === "linkedin") return "LinkedIn lets us keep a comment's text for two days. Use View on LinkedIn to read it.";
  if (i.text || i.attachments?.length || i.kind !== "comment" || (i.platform !== "facebook" && i.platform !== "instagram")) return null;
  const name = platformName(i.platform);
  return `${name} did not pass on what this comment holds (a sticker, an emoji or a picture). Use View on ${name} to see it.`;
}
export type Conversation = { count: number; open_count: number; first_at: string; last_at: string };
// What a post holds under the filters sent, counted over the whole post rather than the page.
export type PostCount = { comments: number; unanswered: number };
export type ItemPage = { items: Item[]; next_cursor: string | null; post_counts?: Record<string, PostCount> };

// Bluesky's limits as brain checks them: a public reply is a post, a DM is a chat message.
export const MAX_PUBLIC = 300;
export const MAX_DM = 1000;
// Facebook takes comments of 8000 characters and messages of 2000; Instagram comments of 2200 and messages of 1000 bytes;
// X replies of 280 (25,000 on a paid plan) and messages of 10,000; Threads replies of 500, YouTube of 10,000 and LinkedIn of 1250, and no messages.
// `replyLength` counts as brain does (services/inbox.rs `fits_for`).
const META_MAX: Record<string, { public: number; dm: number }> = {
  facebook: { public: 8000, dm: 2000 },
  instagram: { public: 2200, dm: 1000 },
  threads: { public: 500, dm: 0 },
  x: { public: 280, dm: 10000 },
  youtube: { public: 10000, dm: 0 },
  linkedin: { public: 1250, dm: 0 },
  telegram: { public: 4096, dm: 4096 },
  // Mastodon's own default; the account's server says its own (`mastodon_limits`). brain adds the author's name in front, so brain has the last word.
  mastodon: { public: 500, dm: 500 },
};
// Mastodon shows a private message to everyone it names, so whoever the text names besides the person it answers is
// said before it goes out.
export function alsoReads(i: Pick<Item, "kind" | "platform" | "author">, text: string): string[] {
  if (i.platform !== "mastodon" || i.kind !== "dm") return [];
  const theirs = (i.author.handle ?? "").toLowerCase();
  const named = [...text.matchAll(/(?<![\w/@.])@\w+(?:[.-]\w+)*(?:@\w+(?:[.-]\w+)+)?/g)].map((m) => m[0]);
  return [...new Set(named)].filter((n) => n.slice(1).toLowerCase() !== theirs);
}
// What a reply counts against `maxFor`: Threads counts an emoji as its UTF-8 bytes, Mastodon a link as 23, X weighs a public
// reply as a post, Instagram counts a message's bytes, Bluesky graphemes and every other network code points.
export const replyLength = (provider: string | undefined, text: string, dm = false) => {
  if (provider === "threads") return threadsLength(text);
  if (provider === "mastodon") return mastodonLength(text);
  if (provider === "x" && !dm) return xWeight(text);
  if (provider === "instagram" && dm) return utf8Bytes(text);
  return !provider || provider === "bluesky" ? graphemes(text) : [...text].length;
};
// The account's own limits, where brain names them.
export type ReplyLimits = Pick<Connection, "long_posts" | "mastodon_limits">;
export const maxFor = (kind: Item["kind"], provider?: string, account?: ReplyLimits) => {
  if (provider === "x" && kind !== "dm" && account?.long_posts) return X_LONG_CHARS;
  if (provider === "mastodon" && account?.mastodon_limits) return account.mastodon_limits.max_characters;
  const meta = provider ? META_MAX[provider] : undefined;
  if (meta) return kind === "dm" ? meta.dm : meta.public;
  return kind === "dm" ? MAX_DM : MAX_PUBLIC;
};

// What a network takes of a reply, said when the count is hovered: the limit and what else it holds to.
export function limitNote(provider: string | undefined, dm: boolean, account?: ReplyLimits): string {
  const name = provider ? platformName(provider) : "This network";
  const n = (v: number) => v.toLocaleString("en-US");
  const kind = dm ? "messages" : provider === "facebook" || provider === "instagram" ? "comments" : "replies";
  const max = maxFor(dm ? "dm" : "comment", provider, account);
  const unit = provider === "instagram" && dm ? "bytes" : "characters";
  const extra: Record<string, string> = {
    x: dm ? "" : " A link counts as 23 characters.",
    instagram: dm ? " An accented letter or an emoji counts as 2 or more." : "",
    threads: " An emoji counts as its bytes, usually 4.",
    telegram: " Plain text only.",
    mastodon: " A link counts as 23 characters, and the name of the person you answer counts too.",
    bluesky: dm ? "" : " A reply can carry up to 4 pictures.",
  };
  return `${name} takes ${kind} of up to ${n(max)} ${unit}.${extra[provider ?? ""] ?? ""}`;
}

export const kindName: Record<Item["kind"], string> = { comment: "Comment", mention: "Mention", dm: "DM", follow: "Follow", like: "Like", repost: "Repost" };

const enc = encodeURIComponent;

export const listInboxes = () => api<Inbox[]>("/v1/inboxes");

// Reads the team's Facebook and Instagram accounts now instead of at the next hourly read, so what was done on the
// network itself (a reply sent there) shows up. Brain answers when the read is over, up to 40 seconds.
export type Refreshed = { accounts: number; added: number };
export const refreshInbox = () => api<Refreshed>("/v1/inbox/refresh", "POST", undefined, 50_000);
// What the button says when it is over.
export function refreshedWords(r: Refreshed): string {
  if (r.accounts === 0) return "Already up to date.";
  if (r.added === 0) return "Checked Facebook and Instagram. Nothing new.";
  return `Checked Facebook and Instagram. ${r.added} new ${r.added === 1 ? "item" : "items"}.`;
}
export type InboxInput = { name: string; account_ids: string[]; filters: Filters };
export const createInbox = (input: InboxInput) => api<Inbox>("/v1/inboxes", "POST", input);
export const updateInbox = (id: string, input: InboxInput) => api<Inbox>(`/v1/inboxes/${enc(id)}`, "PUT", input);
export const deleteInbox = (id: string) => api(`/v1/inboxes/${enc(id)}`, "DELETE");

// What narrows a list or a count beyond the kind and the search. `assigned` is "me", "none" or a user
// id; `tag` is a contact tag; `account` one account's id and `network` one platform, both within the
// inbox's own accounts. Comments sends lists: `accountIds` (at most 100) and `networks`, one `post` of
// ours, `from` (at or after) and `to` (before) as ISO times, `hidden` (hidden or held) and
// `unanswered` (true: no reply yet, false: has a reply).
export type Narrowing = {
  assigned?: string;
  tag?: string;
  account?: string;
  network?: string;
  accountIds?: string[];
  networks?: string[];
  post?: string;
  from?: string;
  to?: string;
  hidden?: boolean;
  unanswered?: boolean;
};
// The Inbox page's own filters, as its address holds them; a saved view is the same map of short strings.
// `state` is there only for Done and `kind` only when it is not All, so an empty map is the plain Open list.
export const INBOX_FILTER_KEYS = ["kind", "state", "q", "assigned", "tag", "account", "network"] as const;
export type InboxFilterKey = (typeof INBOX_FILTER_KEYS)[number];
export type InboxFilters = Partial<Record<InboxFilterKey, string>>;

const INBOX_KINDS: string[] = [...KINDS, "activity"];
// One filter as a view stores it, or "" for none: trimmed, the search cut at brain's limit, and the two
// values that are the absence of a filter left out.
function inboxFilter(key: InboxFilterKey, value: string | undefined) {
  const v = (value ?? "").trim();
  if (!v) return "";
  if (key === "q") return v.slice(0, 100);
  if (key === "state") return v === "done" ? "done" : "";
  if (key === "kind") return INBOX_KINDS.includes(v) ? v : "";
  return v;
}

// The filters a view holds or a page shows, without the empty ones. Unknown keys are dropped.
export function inboxFilters(f: Record<string, string | undefined>): InboxFilters {
  const out: InboxFilters = {};
  for (const k of INBOX_FILTER_KEYS) {
    const v = inboxFilter(k, f[k]);
    if (v) out[k] = v;
  }
  return out;
}
export function readInboxFilters(p: URLSearchParams): InboxFilters {
  const out: InboxFilters = {};
  for (const k of INBOX_FILTER_KEYS) {
    const v = inboxFilter(k, p.get(k) ?? undefined);
    if (v) out[k] = v;
  }
  return out;
}
// A view's key order is fixed, so two equal filters compare equal as text.
export const sameInboxFilters = (a: InboxFilters, b: Record<string, string>) => INBOX_FILTER_KEYS.every((k) => (a[k] ?? "") === (b[k] ?? ""));
// The address of a view's filters on an inbox: its own path, then the filters, then `view=none` after a Clear.
export function inboxFiltersHref(base: string, f: InboxFilters, extra: { view?: "none" } = {}) {
  const q = new URLSearchParams();
  for (const k of INBOX_FILTER_KEYS) if (f[k]) q.set(k, f[k]!);
  if (extra.view) q.set("view", extra.view);
  return q.size ? `${base}?${q}` : base;
}

function narrow(q: URLSearchParams, kind: ListKind | null | undefined, search: string | undefined, more: Narrowing) {
  if (kind) q.set("kind", kind);
  if (search) q.set("q", search);
  if (more.assigned) q.set("assigned", more.assigned);
  if (more.tag) q.set("tag", more.tag);
  if (more.account) q.set("account_id", more.account);
  if (more.network) q.set("platform", more.network);
  if (more.accountIds?.length) q.set("account_ids", more.accountIds.join(","));
  if (more.networks?.length) q.set("platforms", more.networks.join(","));
  if (more.post) q.set("post_id", more.post);
  if (more.from) q.set("from", more.from);
  if (more.to) q.set("to", more.to);
  if (more.hidden) q.set("hidden", "true");
  if (more.unanswered !== undefined) q.set("unanswered", String(more.unanswered));
}

// `search` looks in the text and the author's name and handle; brain takes 1 to 100 characters.
// `conversations` asks for DMs as one row per person and account; comments and mentions come as they are.
export function listItems(inboxId: string, state: ItemState, cursor?: string | null, kind?: ListKind | null, search?: string, more: Narrowing & { conversations?: boolean } = {}) {
  // Activity is stored done and never open work: it is listed whatever the Open / Done choice is.
  const q = new URLSearchParams(more.conversations ? { state, group: "conversations" } : { state });
  if (kind === "activity") q.delete("state");
  narrow(q, kind, search, more);
  if (cursor) q.set("cursor", cursor);
  return api<ItemPage>(`/v1/inboxes/${enc(inboxId)}/items?${q}`);
}
export type Page = { items: Item[]; next: string | null; counts?: Record<string, PostCount> };

// The count of what the list would show under the same filters, one number instead of a page:
// the badge of the inbox being viewed. "All" keeps its own `open_count` total, so it never asks.
// `state` "all" leaves it out, so brain counts open and done items alike (Home's reply step).
export function countItems(inboxId: string, state: ItemState | "all", kind?: ListKind | null, search?: string, more: Narrowing = {}) {
  const q = new URLSearchParams();
  // Activity is stored done and never open work: it is counted whatever the Open / Done choice is.
  if (kind !== "activity" && state !== "all") q.set("state", state);
  narrow(q, kind, search, more);
  const query = q.toString();
  return api<{ count: number }>(`/v1/inboxes/${enc(inboxId)}/count${query ? `?${query}` : ""}`);
}

// What the sidebar badge for `i` shows: `own` when `i` is the inbox being viewed and its
// narrowed count has come back (never "All", whose badge stays the team's open total), else the
// inbox's own open count. `word` says what the number is, for the badge's screen-reader text.
export function inboxBadge(i: Pick<Inbox, "id" | "is_all" | "open_count" | "open_dm_count">, currentId: string | undefined, own: { n: number; word: string } | null) {
  // The page passes `own` for "All inboxes" only when the header's set narrows it.
  const narrowed = own !== null && i.id === currentId ? own : null;
  // "All inboxes" lists DMs only, so its badge counts open DMs; a custom inbox holds what it holds.
  const open = i.is_all ? (i.open_dm_count ?? i.open_count ?? 0) : (i.open_count ?? 0);
  return narrowed ? { n: narrowed.n, word: narrowed.word } : { n: open, word: i.is_all && i.open_dm_count !== undefined ? (open === 1 ? "open DM" : "open DMs") : "open" };
}

// What the account menu offers: the inbox's own accounts, grouped by network, a network row above
// its accounts. Networks follow the app's order, and accounts go by their label.
export type FilterAccount = { id: string; provider: string; handle?: string | null; display_name?: string | null; external_id?: string | null };
export type AccountGroup = { network: string; label: string; accounts: { value: string; label: string }[] };
// The value of a network row in the menu; the account rows hold the account's id.
export const NETWORK_PREFIX = "network:";
export const accountLabel = (a: FilterAccount) => {
  const handle = a.handle ? atHandle(a.handle) : "";
  if (a.display_name && handle) return `${a.display_name} (${handle})`;
  return a.display_name || handle || a.external_id || a.id;
};
export function accountGroups(accountIds: string[], accounts: FilterAccount[]): AccountGroup[] {
  const held = new Set(accountIds);
  const groups = new Map<string, AccountGroup["accounts"]>();
  for (const a of accounts) {
    if (!held.has(a.id)) continue;
    groups.set(a.provider, [...(groups.get(a.provider) ?? []), { value: a.id, label: accountLabel(a) }]);
  }
  const rank = (network: string) => {
    const at = INBOX_PLATFORMS.indexOf(network);
    return at < 0 ? INBOX_PLATFORMS.length : at;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([network, list]) => ({
      network,
      label: platformName(network),
      // By name, not by the @ that a handle-only label starts with.
      accounts: list.sort((a, b) => a.label.replace(/^@/, "").localeCompare(b.label.replace(/^@/, ""))),
    }));
}

// The newest page, fetched again, over the loaded pages. A complete fresh page, or one sharing
// nothing with the list, replaces it. Otherwise items newer than the list go on top, known ones
// update, and known ones gone from the fresh page's span drop. Unknown older items are left
// for Load more, so the order and its cursor stay right.
export function mergeFresh(loaded: Page, fresh: ItemPage): Page {
  const known = new Set(loaded.items.map((i) => i.id));
  if (!fresh.next_cursor || !fresh.items.some((i) => known.has(i.id))) {
    return { items: fresh.items, next: fresh.next_cursor, ...(fresh.post_counts ? { counts: fresh.post_counts } : {}) };
  }
  const byId = new Map(fresh.items.map((i) => [i.id, i]));
  const newest = loaded.items[0]!.received_at;
  const oldest = fresh.items.at(-1)!.received_at;
  // A conversation whose latest DM changed has a new row id: its old row goes, wherever it sits.
  const threads = new Set(fresh.items.map(threadKey));
  const kept = loaded.items.flatMap((i) => (byId.has(i.id) ? [byId.get(i.id)!] : i.received_at >= oldest || threads.has(threadKey(i)) ? [] : [i]));
  const counts = fresh.post_counts ? { ...loaded.counts, ...fresh.post_counts } : loaded.counts;
  return {
    items: [...fresh.items.filter((i) => !known.has(i.id) && i.received_at > newest), ...kept],
    next: loaded.next,
    ...(counts ? { counts } : {}),
  };
}

export const getItem = (id: string) => api<Item>(`/v1/inbox-items/${enc(id)}`);
// Whether Meta still has a Facebook or Instagram comment: `exists` is false only when Meta says it does not, null when it cannot be told.
export const checkItem = (id: string) => api<{ exists: boolean | null }>(`/v1/inbox-items/${enc(id)}/check`, "POST");
// A comment Meta no longer has, kept as deleted and done: brain asks Meta again first (409 still_there when it is there after all).
export const settleGone = (id: string) => api<Item>(`/v1/inbox-items/${enc(id)}/gone`, "POST");
// `conversation` applies the change, or the reply's Mark done, to every DM of the item's conversation.
const whole = (conversation: boolean) => (conversation ? { conversation: true } : {});
export const setItemState = (id: string, state: ItemState, conversation = false) =>
  api<Item>(`/v1/inbox-items/${enc(id)}`, "PATCH", { state, ...whole(conversation) });
// A team member's user id, or null for nobody.
export const assignItem = (id: string, userId: string | null, conversation = false) =>
  api<Item>(`/v1/inbox-items/${enc(id)}`, "PATCH", { assigned_to: userId, ...whole(conversation) });

// Drops the AI reply an automation held on the item.
export const discardDraft = (id: string) => api<Item>(`/v1/inbox-items/${enc(id)}`, "PATCH", { discard_draft: true });

// The same change on several items at once. brain takes 200 a call, and in one call either all of them
// change or none does. `conversation` covers every DM of a selected DM's conversation, as one
// item's PATCH does, and changes nothing more for a comment or mention.
export type BulkItemResult = { id: string; changed: boolean; error?: string };
// `left`: a later call of 200 failed, so these ids were not done, and why.
export type BulkLeft = { left?: { ids: string[]; problem: Failure } };
export type BulkChanged = { changed: number; results: BulkItemResult[] } & BulkLeft;
// Brain refused the whole request because some ids are not this team's: nothing changed, and
// `ids` says which, so a page can name them.
export type BulkRefusal = { error: "not_found"; ids: string[] };
export const isBulkRefusal = (r: unknown): r is BulkRefusal =>
  typeof r === "object" && r !== null && Array.isArray((r as BulkRefusal).ids);
const MAX_BULK = 200;
// Sends `ids` 200 at a time and stops at the first call that fails. When none went through, its answer is the answer.
async function inBulk<T extends { results: unknown[] }>(ids: string[], send: (ids: string[]) => Promise<T | BulkRefusal | Failure>): Promise<(T & BulkLeft) | BulkRefusal | Failure> {
  const first = await send(ids.slice(0, MAX_BULK));
  if (typeof first === "string" || isBulkRefusal(first)) return first;
  let all: T & BulkLeft & { changed?: number } = first;
  for (let at = MAX_BULK; at < ids.length; at += MAX_BULK) {
    const r = await send(ids.slice(at, at + MAX_BULK));
    if (typeof r === "string" || isBulkRefusal(r)) return { ...all, left: { ids: ids.slice(at), problem: typeof r === "string" ? r : "not_found" } };
    all = { ...all, results: [...all.results, ...r.results], ...("changed" in r && { changed: (all.changed ?? 0) + Number(r.changed) }) };
  }
  return all;
}
export async function bulkChange(
  ids: string[],
  change: { state?: ItemState; assigned_to?: string | null },
  conversation = true,
): Promise<BulkChanged | BulkRefusal | Failure> {
  return inBulk(ids, (some) => changeSome(some, change, conversation));
}
async function changeSome(ids: string[], change: { state?: ItemState; assigned_to?: string | null }, conversation: boolean): Promise<BulkChanged | BulkRefusal | Failure> {
  const res = await request("/v1/inbox-items/bulk", "PATCH", { ids, ...change, ...whole(conversation) });
  if (typeof res === "string") return res;
  if (res.status === 404) {
    const body = (await res.json().catch(() => null)) as { ids?: unknown } | null;
    const stray = body?.ids;
    if (Array.isArray(stray) && stray.every((id) => typeof id === "string")) return { error: "not_found", ids: stray as string[] };
  }
  if (!res.ok) return await failure(res);
  return (await res.json()) as BulkChanged;
}

// What a bulk change did, in one honest line: what changed, and what was already as asked. A
// retry says everything was already as asked, so the page never claims a second change.
export function bulkWords(kind: "done" | "open" | "assign", body: BulkChanged, who = ""): string {
  const moved = body.results.filter((r) => r.changed).length;
  const same = body.results.length - moved;
  const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;
  const word = kind === "assign" ? "theirs" : kind;
  const rest = `${items(same)} ${same === 1 ? "was" : "were"} already ${word}`;
  if (moved === 0) return same ? `Nothing changed: ${rest}.` : "Nothing changed.";
  const did =
    kind === "done" ? `Marked ${items(moved)} done` : kind === "open" ? `Reopened ${items(moved)}` : `Assigned ${items(moved)}${who ? ` to ${who}` : ""}`;
  return same ? `${did}. ${rest}.` : `${did}.`;
}

// Hiding or showing several comments at once. Each id answers `hid`, `shown`, `unchanged` (it was
// already as asked), `skipped` (a DM, a like, or a network with no comment moderation) or `failed`
// with the network's own code. One Meta call a comment, so a refusal on one leaves the rest done.
export type BulkModerationState = "hid" | "shown" | "deleted" | "held" | "published" | "unchanged" | "skipped" | "failed";
export type BulkModerationRow = { id: string; state: BulkModerationState; error?: string };
// What one request can do: hide, show or delete a Facebook or Instagram comment, or hold or
// publish a YouTube one. Deleting is for owners and admins, as with the single call.
export type BulkModerationAction = "hide" | "unhide" | "delete" | "hold" | "publish";
export type BulkModerated = { action: BulkModerationAction; results: BulkModerationRow[] } & BulkLeft;
export const bulkModerate = (ids: string[], action: BulkModerationAction): Promise<BulkModerated | BulkRefusal | Failure> => inBulk(ids, (some) => moderateSome(some, action));
async function moderateSome(ids: string[], action: BulkModerationAction): Promise<BulkModerated | BulkRefusal | Failure> {
  const res = await request("/v1/inbox-items/bulk-moderate", "POST", { ids, action });
  if (typeof res === "string") return res;
  if (res.status === 404) {
    const body = (await res.json().catch(() => null)) as { ids?: unknown } | null;
    const stray = body?.ids;
    if (Array.isArray(stray) && stray.every((id) => typeof id === "string")) return { error: "not_found", ids: stray as string[] };
  }
  if (!res.ok) return await failure(res);
  return (await res.json()) as BulkModerated;
}

// What a bulk moderation will do, worked out before anything is sent: how many comments the
// network will take, how many already are as asked, and the networks that cannot do this at all.
// Brain's `can` list is the truth for each item: a hidden comment offers unhide, a held YouTube
// comment offers publish, a deleted one offers nothing. Hiding, showing and deleting are Facebook
// and Instagram calls; holding and publishing are YouTube ones.
export type ModerationPlan = { ready: number; already: number; cannot: string[] };
const youtubeAction = (action: BulkModerationAction) => action === "hold" || action === "publish";
export function moderatePlan(
  items: Pick<Item, "platform" | "kind" | "moderation">[],
  action: BulkModerationAction,
): ModerationPlan {
  const supported = (i: Pick<Item, "platform" | "kind" | "moderation">) => {
    const comment = i.kind === "comment" && Boolean(i.moderation);
    if (!comment) return false;
    return youtubeAction(action)
      ? i.platform === "youtube"
      : i.platform === "facebook" || i.platform === "instagram";
  };
  // Gone on the network (deleted on Meta, rejected on YouTube): no action applies.
  const gone = (i: Pick<Item, "platform" | "kind" | "moderation">) =>
    Boolean(i.moderation?.deleted || i.moderation?.rejected);
  const ready = items.filter((i) => supported(i) && !gone(i) && i.moderation!.can.includes(action)).length;
  const already = items.filter((i) => supported(i) && !gone(i) && !i.moderation!.can.includes(action)).length;
  const cannot = [...new Set(items.filter((i) => !supported(i) || gone(i)).map((i) => platformName(i.platform)))];
  return { ready, already, cannot };
}

// What a bulk moderation did, in one line: how many changed, how many were already as asked,
// which networks could not take it, and why anything failed. The networks come from the answer,
// not from what was ticked, so a comment deleted in between is reported as it is.
export function bulkModerationWords(body: BulkModerated, networks: Record<string, string>): string {
  const count = (state: BulkModerationState) => body.results.filter((r) => r.state === state).length;
  const did: Record<BulkModerationAction, [string, BulkModerationState]> = {
    hide: ["Hid", "hid"],
    unhide: ["Showed", "shown"],
    delete: ["Deleted", "deleted"],
    hold: ["Held", "held"],
    publish: ["Published", "published"],
  };
  const [verb, state] = did[body.action];
  const done = count(state);
  const was: Record<BulkModerationAction, string> = { hide: "hidden", unhide: "visible", delete: "deleted", hold: "held", publish: "published" };
  const comments = (n: number) => `${n} ${n === 1 ? "comment" : "comments"}`;
  const parts: string[] = [];
  parts.push(done ? `${verb} ${comments(done)}.` : "Nothing changed.");
  const same = count("unchanged");
  if (same) parts.push(`${comments(same)} ${same === 1 ? "was" : "were"} already ${was[body.action]}.`);
  const skipped = body.results.filter((r) => r.state === "skipped");
  const deleted = skipped.filter((r) => r.error === "already_deleted").length;
  if (deleted) parts.push(`${comments(deleted)} ${deleted === 1 ? "was" : "were"} deleted on the network.`);
  const unsupported = skipped.filter((r) => r.error !== "already_deleted");
  if (unsupported.length) {
    const where = [...new Set(unsupported.map((r) => networks[r.id]).filter(Boolean))].join(", ");
    parts.push(`${comments(unsupported.length)} could not be ${was[body.action]}${where ? ` (${where})` : ""}.`);
  }
  const failed = body.results.filter((r) => r.state === "failed");
  if (failed.length) {
    const why = [...new Set(failed.map((r) => r.error ?? "failed"))].join(", ");
    parts.push(`${comments(failed.length)} failed (${why}).`);
  }
  return parts.join(" ");
}

// A page of a DM conversation, oldest first; `before` is the id of the oldest item on screen.
export type ConversationPage = { items: Item[]; has_more: boolean };
export function getConversation(id: string, before?: string) {
  const q = before ? `?before=${enc(before)}` : "";
  return api<ConversationPage>(`/v1/inbox-items/${enc(id)}/conversation${q}`);
}

// The replies under a comment that are items of their own, at any depth, open or done, oldest first.
export const getReplyItems = (id: string) => api<{ items: Item[] }>(`/v1/inbox-items/${enc(id)}/replies`);

// A comment, not a reply under one: it answers the post itself, or nothing known. Only a comment's Mark done takes its replies along.
export const isTopComment = (i: Pick<Item, "kind" | "platform" | "remote_id" | "parent_remote_id" | "root_remote_id" | "post">) =>
  (i.kind === "comment" || i.kind === "mention") &&
  (i.platform === "youtube"
    ? !i.remote_id.includes(".")
    : !i.parent_remote_id || i.parent_remote_id === i.root_remote_id || i.parent_remote_id === i.post?.remote_id);

// The items in `items` whose chain of parents leads to `top`, at any depth: the open list rows a comment's Mark done takes along.
export function repliesUnder(top: Pick<Item, "id" | "remote_id" | "social_account_id">, items: Item[]): Item[] {
  const out: Item[] = [];
  const parents = new Set([top.remote_id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const i of items) {
      if (i.id === top.id || i.social_account_id !== top.social_account_id || !i.parent_remote_id || !parents.has(i.parent_remote_id) || out.includes(i)) continue;
      out.push(i);
      parents.add(i.remote_id);
      grew = true;
    }
  }
  return out;
}

// The comment first, then each reply under the one it answers, oldest first, with how deep it sits.
// A reply whose parent is not here sits under the comment.
export function replyTree(top: Item, replies: Item[]): { item: Item; depth: number }[] {
  const known = new Set(replies.map((r) => r.remote_id));
  const out: { item: Item; depth: number }[] = [];
  const place = (i: Item, depth: number) => {
    if (out.some((x) => x.item.id === i.id)) return;
    out.push({ item: i, depth });
    const under = replies.filter((r) => r.id !== i.id && (r.parent_remote_id === i.remote_id || (depth === 0 && !known.has(r.parent_remote_id ?? ""))));
    for (const r of under.sort((a, b) => a.received_at.localeCompare(b.received_at))) place(r, depth + 1);
  };
  place(top, 0);
  return out;
}

// Where a reply to `target`, picked in `top`'s thread, really goes, and the line that says so when the network
// puts it elsewhere. LinkedIn takes no reply to a reply, so it answers the comment; YouTube and Instagram put it under the top comment.
export function replyTarget(top: Item, target: Item): { to: Item; note: string | null } {
  if (target.id === top.id) return { to: top, note: null };
  if (top.platform === "linkedin") return { to: top, note: "LinkedIn can't answer a reply, so this goes to the comment." };
  if (top.platform === "youtube") return { to: target, note: "YouTube adds it to the comment's thread." };
  if (top.platform === "instagram") return { to: target, note: "Instagram puts it under the top comment." };
  return { to: target, note: null };
}

// The posts above a comment, mention, like or repost in its Bluesky thread, read live as the account sees them:
// oldest first, a like or repost ending with the post that was liked. `truncated` when the chain ends at a deleted or hidden post.
export type ThreadPost = { uri: string; url: string | null; author: Author; text: string; created_at: string | null; attachments: Attachment[] };
export type ThreadContext = { posts: ThreadPost[]; truncated: boolean };
export const getThread = (id: string) => api<ThreadContext>(`/v1/inbox-items/${enc(id)}/thread`);
// The posts above minus the post the reader already draws as its anchor, matched by the network's id or link,
// never by text, so a real comment worded like the post stays.
export const belowPost = (posts: ThreadPost[], post: Pick<PostSummary, "remote_id" | "url"> | null | undefined) =>
  post ? posts.filter((p) => !((post.remote_id && p.uri === post.remote_id) || (post.url && p.url === post.url))) : posts;
// Whether an item has a thread to read: replies and mentions, and the posts a like or repost points at.
// On Threads and Mastodon, the posts a reply or mention answers.
export const hasThread = (i: Pick<Item, "kind" | "platform">) =>
  (i.platform === "bluesky" && (i.kind === "comment" || i.kind === "mention" || i.kind === "like" || i.kind === "repost")) ||
  ((i.platform === "threads" || i.platform === "mastodon") && (i.kind === "comment" || i.kind === "mention"));

// What a person does from a Bluesky item beyond replying. Brain asks for `confirm`, logs every attempt, and
// leaves block, hide, delete and report to owners and admins.
export type ActionName =
  | "like" | "unlike" | "repost" | "unrepost" | "follow" | "unfollow" | "mute_author" | "unmute_author" | "mute_thread" | "unmute_thread"
  | "block_author" | "unblock_author" | "hide_reply" | "unhide_reply" | "delete_reply" | "report"
  | "accept_convo" | "leave_convo" | "mute_convo" | "unmute_convo" | "mark_read" | "delete_message" | "react" | "unreact";
export type Viewer = { liked: boolean; reposted: boolean; following: boolean; blocking: boolean; muted: boolean; thread_muted: boolean };
export type ActionLog = { id: string; action: ActionName; status: "done" | "failed"; target: string; error: string | null; reply_id: string | null; done_by: string | null; created_at: string };
// `viewer` is null when Bluesky could not be read (`viewer_error` says why); `hidden` is the state the last hide or unhide here left.
// A DM's conversation as Bluesky has it now: `request` until the account accepts it, `group` when a reply reaches everyone in it.
export type Convo = { status: "accepted" | "request"; muted: boolean; group: boolean; members: number; unread: number };
export type ItemActions = { viewer: Viewer | null; viewer_error: string | null; convo: Convo | null; hidden: boolean; log: ActionLog[] };
export const getActions = (id: string) => api<ItemActions>(`/v1/inbox-items/${enc(id)}/actions`);
export const REPORT_REASONS: [string, string][] = [
  ["spam", "Spam"],
  ["violation", "Breaks the rules"],
  ["misleading", "Misleading"],
  ["sexual", "Sexual content"],
  ["rude", "Rude or harassing"],
  ["other", "Something else"],
];
export type ActionInput = { action: ActionName; reply_id?: string; reason_type?: string; reason?: string; account?: boolean; emoji?: string };
// The reactions offered on a message: Bluesky takes one emoji.
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢"];
// Telegram lets a bot react with its own fixed list only, and 😂 and 😮 are not on it.
export const TELEGRAM_REACTIONS = ["👍", "❤", "🔥", "🤣", "😢"];
export const reactionsFor = (platform: string) => (platform === "telegram" ? TELEGRAM_REACTIONS : REACTIONS);
// The short reason a DM has no reaction bar, or null when it has one or is not a message at all.
export const reactNote = (item: Pick<Item, "can_react" | "react_blocked">): string | null =>
  !item.can_react && item.react_blocked === "comment_chat" ? "You can react once they message you." : null;
// Facebook and Instagram DMs: react to a person's message with an emoji (a new one replaces the old), or null to take it back.
// The item as it now stands, or what went wrong; a 422 with a code and words from brain is a SendError.
export async function reactToItem(id: string, emoji: string | null): Promise<Item | Failure | SendError> {
  const res = await request(`/v1/inbox-items/${enc(id)}/reaction`, "POST", { emoji }, CONNECT_TIMEOUT_MS);
  if (typeof res === "string") return res;
  if (res.ok) return (await res.json().catch(() => null)) ?? "error";
  const body = await res.clone().json().catch(() => null);
  if (res.status === 422 && typeof body?.message === "string") return { code: String(body.error), message: body.message };
  return failure(res);
}
export type ActionResult = { remote_id: string | null } | Failure | SendError;
// Sends one action, confirmed. A 4xx with a code and message from brain is a SendError saying what to do.
export async function runAction(id: string, input: ActionInput): Promise<ActionResult> {
  const res = await request(`/v1/inbox-items/${enc(id)}/actions`, "POST", { ...input, confirm: true }, CONNECT_TIMEOUT_MS);
  if (typeof res === "string") return res === "timeout" ? "timeout" : "error";
  if (res.ok) return ((await res.json().catch(() => null)) as { remote_id: string | null } | null) ?? { remote_id: null };
  const body = await res.clone().json().catch(() => null);
  if (res.status === 422 && typeof body?.message === "string") return { code: String(body.error), message: body.message };
  if (res.status === 409 && body?.error === "already_reported") return { code: "already_reported", message: "This was already reported from here." };
  return failure(res);
}

export type ActionButton = { action: ActionName; label: string; confirm: string; danger?: boolean };
// The actions an item offers, worded by the account's live state. Like, repost and thread mute need a post of ours to answer (a comment or
// mention); hiding needs one too; the rest act on its author. Block, hide and report are for owners and admins.
export function actionButtons(item: Pick<Item, "kind" | "platform" | "author">, v: Viewer | null, canManage: boolean): ActionButton[] {
  if (item.platform !== "bluesky") return [];
  const who = item.author.handle ? `@${item.author.handle}` : (item.author.name ?? "this person");
  const post = item.kind === "comment" || item.kind === "mention";
  const out: ActionButton[] = [];
  if (post) {
    out.push(v?.liked ? { action: "unlike", label: "Unlike", confirm: "Remove your like from this post?" } : { action: "like", label: "Like", confirm: `Like ${who}'s post as this account?` });
    out.push(v?.reposted ? { action: "unrepost", label: "Undo repost", confirm: "Remove your repost of this post?" } : { action: "repost", label: "Repost", confirm: `Repost ${who}'s post to this account's followers?` });
    out.push(v?.thread_muted ? { action: "unmute_thread", label: "Unmute thread", confirm: "Get notifications from this thread again?" } : { action: "mute_thread", label: "Mute thread", confirm: "Stop notifications from this thread on Bluesky?" });
  }
  out.push(v?.following ? { action: "unfollow", label: "Unfollow", confirm: `Unfollow ${who}?` } : { action: "follow", label: "Follow back", confirm: `Follow ${who} from this account?` });
  out.push(v?.muted ? { action: "unmute_author", label: "Unmute person", confirm: `Unmute ${who}?` } : { action: "mute_author", label: "Mute person", confirm: `Mute ${who} on this account? They are not told.` });
  if (canManage) {
    out.push(v?.blocking ? { action: "unblock_author", label: "Unblock", confirm: `Unblock ${who}?` } : { action: "block_author", label: "Block", confirm: `Block ${who}? They can no longer see this account's posts or reply to them.`, danger: true });
    if (post) out.push({ action: "hide_reply", label: "Hide reply", confirm: "Hide this reply from the thread? It stays on Bluesky, but is folded away for others.", danger: true });
  }
  return out;
}

// What each action says once it went through.
export const actionDone: Record<ActionName, string> = {
  like: "Liked.", unlike: "Like removed.", repost: "Reposted.", unrepost: "Repost removed.", follow: "Followed.", unfollow: "Unfollowed.",
  mute_author: "Muted.", unmute_author: "Unmuted.", mute_thread: "Thread muted.", unmute_thread: "Thread unmuted.", block_author: "Blocked.", unblock_author: "Unblocked.",
  hide_reply: "Reply hidden.", unhide_reply: "Reply shown again.", delete_reply: "Reply deleted from Bluesky.", report: "Reported to Bluesky.",
  accept_convo: "Request accepted.", leave_convo: "Request declined.", mute_convo: "Conversation muted.", unmute_convo: "Conversation unmuted.", mark_read: "Marked read.",
  delete_message: "Message deleted for this account.", react: "Reaction sent.", unreact: "Reaction removed.",
};

// What a list row or an open item belongs to: a DM to its person and account, anything else to itself.
export const threadKey = (i: Item) => (i.kind === "dm" ? `dm:${i.social_account_id}:${i.author.id}` : i.id);

export const messageCount = (n: number) => `${n} ${n === 1 ? "message" : "messages"}`;

const dayOf = (iso: string) => new Date(iso).toDateString();
// "Today", "Yesterday", else the date, in the reader's own time zone.
export function dayLabel(iso: string, now = Date.now()) {
  const day = dayOf(iso);
  if (day === new Date(now).toDateString()) return "Today";
  if (day === new Date(now - 86_400_000).toDateString()) return "Yesterday";
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export type ChatRow =
  | { type: "day"; key: string; label: string }
  | { type: "them"; key: string; at: string; text: string; item: Item }
  | { type: "us"; key: string; at: string; text: string; reply: Reply };
// A conversation as chat rows: their messages and our replies in time order, a day row before each new day.
export function chatRows(items: Item[], now = Date.now()): ChatRow[] {
  const seen = new Set<string>();
  const rows = items.flatMap((item): Exclude<ChatRow, { type: "day" }>[] => [
    { type: "them", key: item.id, at: item.received_at, text: item.text, item },
    ...item.replies.filter((r) => !seen.has(r.id) && seen.add(r.id)).map((reply) => ({ type: "us" as const, key: `r-${reply.id}`, at: reply.created_at, text: reply.text, reply })),
  ]);
  rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return rows.flatMap((row, n) => (n > 0 && dayOf(rows[n - 1]!.at) === dayOf(row.at) ? [row] : [{ type: "day" as const, key: `day-${row.key}`, label: dayLabel(row.at, now) }, row]));
}

// When the person last read our last DM reply, if they have: `read_by_them_at` only says we were seen when it is at or after that reply.
// Null when Meta never said, when we have not replied, or when our last reply came after their read. Comments never have one.
export function readByThem(rows: ChatRow[], readByThemAt: string | null | undefined): string | null {
  const read = readByThemAt ? Date.parse(readByThemAt) : NaN;
  const last = rows.filter((r) => r.type === "us").at(-1);
  if (Number.isNaN(read) || !last) return null;
  const sent = Date.parse(last.at);
  return !Number.isNaN(sent) && sent <= read ? readByThemAt! : null;
}

// The inbox's one-key shortcuts. Never while typing, with a modifier key, or inside a dialog.
// Undo is the one key that also answers to Cmd+Z (Mac) or Ctrl+Z (anywhere): either modifier counts, so it never depends on
// the platform. Shift+Cmd+Z is redo elsewhere and Alt+Z is another key, so neither undoes; typing keeps its own undo.
// 1 to 9 apply the saved view of that place, and Escape always clears every filter: those stay fixed.
const VIEWS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type Shortcut = "next" | "previous" | "done" | "undo" | "reply" | "assign" | "search" | "help" | "previousInbox" | "nextInbox" | "clear" | `view${(typeof VIEWS)[number]}`;
type KeyLike = { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey?: boolean; target: EventTarget | null };
const KEY_ACTIONS: [ShortcutId, Shortcut][] = [
  ["next", "next"],
  ["previous", "previous"],
  ["inbox-done", "done"],
  ["inbox-undo", "undo"],
  ["inbox-reply", "reply"],
  ["inbox-assign", "assign"],
  ["inbox-search", "search"],
  ["help", "help"],
  ["inbox-previous-inbox", "previousInbox"],
  ["inbox-next-inbox", "nextInbox"],
  ["inbox-clear", "clear"],
];
export function shortcutFor(e: KeyLike, keys: ShortcutKeys = defaultShortcuts): Shortcut | null {
  if (e.altKey) return null;
  if (typingIn(e.target)) return null;
  const command = e.metaKey || e.ctrlKey;
  const key = e.key.toLowerCase();
  if (command) return key === "z" && !e.shiftKey ? "undo" : null;
  if (e.key === "Escape") return "clear";
  for (const [id, action] of KEY_ACTIONS) {
    const bound = keys[id];
    if (bound !== null && bound.toLowerCase() === key) return action;
  }
  if (/^[1-9]$/.test(e.key)) return `view${e.key}` as Shortcut;
  return null;
}

// The help the ? key opens, grouped by what the keys do. It lists every Shortcut the handlers above act on
// for that page; the Comments page has no inboxes to step through, so its help leaves those two out.
// Ctrl or Cmd + Enter is the reply box's own key, so it is shown but is not one of the handlers' Shortcuts.
// A key turned off in Profile > Keyboard shortcuts is left out, except Undo and Clear, whose modifier and Escape work.
export type ShortcutRow = { keys: string; what: string; acts: Shortcut[] };
export type ShortcutGroup = { title: string; rows: ShortcutRow[] };
const SAVED_VIEWS: Shortcut[] = ["view1", "view2", "view3", "view4", "view5", "view6", "view7", "view8", "view9"];
export function shortcutGroups(comments: boolean, keys: ShortcutKeys = defaultShortcuts): ShortcutGroup[] {
  const moving: ShortcutRow[] = [];
  if (keys.next !== null) moving.push({ keys: shortcutKeyLabel(keys.next), what: "Next item", acts: ["next"] });
  if (keys.previous !== null) moving.push({ keys: shortcutKeyLabel(keys.previous), what: "Previous item", acts: ["previous"] });
  if (!comments) {
    if (keys["inbox-previous-inbox"] !== null) moving.push({ keys: shortcutKeyLabel(keys["inbox-previous-inbox"]), what: "Previous inbox", acts: ["previousInbox"] });
    if (keys["inbox-next-inbox"] !== null) moving.push({ keys: shortcutKeyLabel(keys["inbox-next-inbox"]), what: "Next inbox", acts: ["nextInbox"] });
  }
  const acting: ShortcutRow[] = [];
  if (keys["inbox-done"] !== null) acting.push({ keys: shortcutKeyLabel(keys["inbox-done"]), what: "Mark done and open the next one", acts: ["done"] });
  acting.push({
    keys: keys["inbox-undo"] === null ? "Ctrl or Cmd + Z" : `${shortcutKeyLabel(keys["inbox-undo"])} or Ctrl or Cmd + Z`,
    what: "Undo the last Mark done",
    acts: ["undo"],
  });
  if (keys["inbox-reply"] !== null) acting.push({ keys: shortcutKeyLabel(keys["inbox-reply"]), what: "Write a reply", acts: ["reply"] });
  if (keys["inbox-assign"] !== null) acting.push({ keys: shortcutKeyLabel(keys["inbox-assign"]), what: "Assign to me", acts: ["assign"] });
  acting.push(
    { keys: "Space", what: "Tick the row in focus for a bulk change", acts: [] },
    { keys: "Ctrl or Cmd + Enter", what: "Send the reply", acts: [] },
    { keys: "Esc in the reply box", what: "Leave the box, draft kept, so E and A work", acts: [] },
  );
  const filters: ShortcutRow[] = [];
  if (keys["inbox-search"] !== null) filters.push({ keys: shortcutKeyLabel(keys["inbox-search"]), what: comments ? "Search the comments" : "Search this inbox", acts: ["search"] });
  if (keys.help !== null) filters.push({ keys: shortcutKeyLabel(keys.help), what: "Show these shortcuts", acts: ["help"] });
  filters.push(
    { keys: "1 to 9", what: "Apply the saved view with that number", acts: SAVED_VIEWS },
    {
      keys: keys["inbox-clear"] === null ? "Esc" : `${shortcutKeyLabel(keys["inbox-clear"])} or Esc`,
      what: "Clear every filter",
      acts: ["clear"],
    },
  );
  return [
    { title: "Moving", rows: moving },
    { title: "Acting", rows: acting },
    { title: "Filters", rows: filters },
  ];
}

// A send that did not happen: brain's code and its message saying what to do.
export type SendError = { code: string; message: string };
// No clear answer. brain sends first and answers after, so a timeout, a lost connection or a 5xx
// may follow a reply that went out: never offer a plain retry for one.
export type Unsure = { unsure: true };
export type ReplyResult = Item | Failure | SendError | Unsure;

// A reply is queued and sent in the background: brain answers 202 with a job at once, and this waits for the job's
// end by asking after it. A slow network (a Threads reply waits about 30 seconds) is then just a longer wait, never a
// timeout that leaves the person unsure. Only a 4xx with a code brain names is a refusal; anything else is Unsure.
// `images` are uploaded pictures (`replyImages`) for a public Bluesky reply, a Facebook or Instagram DM or a Facebook comment reply; a refused picture sends nothing.
// `suggestion` is the AI suggestion the text started from, when the person picked one (edited or not): its place in
// the set and the set brain named. A hint only: brain decides where the reply came from.
export type PickedSuggestion = { index: number; set_id?: string };
// `item` comes with a `sent` job: the item as it stands with the reply on it.
export type ReplyJob = { id: string; inbox_item_id: string; state: "queued" | "sending" | "sent" | "failed" | "unsure"; status?: number; error?: string; message?: string; item?: Item };
// How long the answer is waited for, and how often it is asked after: quickly at first, since most replies go out in a second.
export const REPLY_WAIT_MS = 4 * 60_000;
export const replyPolls = (n: number) => [300, 500, 800, 1200][n] ?? 2000;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

// `onQueued` hears the job id as soon as it is saved, so the caller can carry it on the pending row.
export async function replyToItem(id: string, text: string, conversation = false, images: { url: string; alt: string }[] = [], suggestion?: PickedSuggestion, onQueued?: (job: ReplyJob) => void): Promise<ReplyResult> {
  const unsure: Unsure = { unsure: true };
  const sent = { text, ...whole(conversation), ...(images.length ? { images } : {}), ...(suggestion ? { suggestion } : {}) };
  const res = await request(`/v1/inbox-items/${enc(id)}/reply-jobs`, "POST", sent, CONNECT_TIMEOUT_MS);
  if (typeof res === "string" || res.status >= 500) return unsure;
  if (!res.ok) {
    const refused = await failure(res);
    return refused === "error" ? unsure : refused;
  }
  const queued = (await res.json().catch(() => null)) as ReplyJob | null;
  if (!queued?.id) return unsure;
  onQueued?.(queued);
  return waitForReply(queued.id, id);
}

// The job's end as the result a reply used to give: the item once it went out, a refusal with brain's words, else Unsure.
export async function waitForReply(job: string, item: string, now = Date.now): Promise<ReplyResult> {
  const unsure: Unsure = { unsure: true };
  const until = now() + REPLY_WAIT_MS;
  for (let n = 0; now() < until; n++) {
    await pause(replyPolls(n));
    const res = await request(`/v1/reply-jobs/${enc(job)}`);
    // A lost answer is not an end: ask again until the time is up.
    if (typeof res === "string" || !res.ok) continue;
    const got = (await res.json().catch(() => null)) as ReplyJob | null;
    if (!got) continue;
    if (got.state === "sent") {
      // The comment is answered now: what the header says is waiting moved.
      refreshAttention();
      if (got.item) return got.item;
      const there = await getItem(item);
      return isFailureResult(there) ? unsure : there;
    }
    if (got.state === "unsure") return unsure;
    if (got.state === "failed") {
      if (got.status === 422 && got.message) return { code: String(got.error), message: got.message };
      // A refusal with no words of its own (a rate limit, a text too long): the code names it, as a refused call would.
      const refused = await failure(Response.json({ error: got.error }, { status: got.status ?? 400 }));
      return refused === "error" ? unsure : refused;
    }
  }
  return unsure;
}
const isFailureResult = (r: Item | Failure): r is Failure => typeof r === "string";

// A moderation that Meta did not take, or took: the item brain now holds. Delete and the rest are one call each.
// On YouTube `delete_reply` with a reply id takes back one of the channel's own replies.
export async function moderateItem(id: string, action: ModerationAction | "delete_reply", replyId?: string): Promise<Item | Failure | SendError> {
  const res = await request(`/v1/inbox-items/${enc(id)}/moderate`, "POST", replyId ? { action, reply_id: replyId } : { action }, CONNECT_TIMEOUT_MS);
  if (typeof res === "string") return res;
  if (res.ok) return (await res.json().catch(() => null)) ?? "error";
  const body = await res.clone().json().catch(() => null);
  if (res.status === 422 && typeof body?.message === "string") return { code: String(body.error), message: body.message };
  return failure(res);
}

const hoursLeft = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  if (minutes < 2880) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h} ${h === 1 ? "hour" : "hours"}${m ? ` ${m} min` : ""}`;
  }
  return `${Math.floor(minutes / 1440)} days`;
};
// What a Meta DM's window says to the person replying: how long Meta still takes a message, or why none goes out.
// `blocked` is true when a send would be refused (the 24 hours are over and no Human Agent tag applies).
export function windowNote(w: ReplyWindow, now = Date.now()): { text: string; blocked: boolean } {
  const closes = Date.parse(w.closes_at);
  if (closes > now) return { text: `Meta takes a reply for ${hoursLeft(closes - now)} more, 24 hours after their last message.`, blocked: false };
  const agent = w.human_agent_until ? Date.parse(w.human_agent_until) : 0;
  if (agent > now) return { text: `The 24 hours are over. A reply still goes out as a person's reply for ${hoursLeft(agent - now)} more.`, blocked: false };
  return {
    text: w.human_agent_until
      ? "Meta takes no reply now: it is more than 7 days since their last message."
      : "Meta takes no message more than 24 hours after the person's last one. Answering later, up to 7 days, needs Meta's Human Agent permission, which SocialReins has not been granted yet.",
    blocked: true,
  };
}

// The item that already carries our reply with this text, sent in the last two minutes: an unsure send that did go out.
export const SENT_WINDOW_MS = 120_000;
export const sentAlready = (items: Item[], text: string, now = Date.now()) =>
  items.find((i) => i.replies.some((r) => r.text.trim() === text.trim() && Math.abs(now - Date.parse(r.created_at)) <= SENT_WINDOW_MS));

// A fresh newest page laid over the loaded conversation. Earlier pages already loaded stay, with their own
// `has_more`; when the fresh page reaches past everything loaded, or shares nothing with it, the fresh page says.
export function mergeConversation(loaded: ConversationPage | null, fresh: ConversationPage): ConversationPage {
  const ids = new Set(fresh.items.map((i) => i.id));
  if (!loaded?.items[0] || ids.has(loaded.items[0].id) || !loaded.items.some((i) => ids.has(i.id))) return fresh;
  return { items: [...loaded.items.filter((i) => !ids.has(i.id)), ...fresh.items], has_more: loaded.has_more };
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];
// "5 minutes ago", "yesterday"; under a minute is "now".
export function relativeTime(iso: string, now = Date.now()) {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  return "now";
}

// A network that hides who wrote (a Facebook or Instagram id with no profile) gives only a long number: it says nothing.
const bareId = (v: string | null | undefined) => !v || /^\d{6,}$/.test(v);
export const authorName = (a: Author) => (!bareId(a.name) ? a.name! : a.handle && !bareId(a.handle) ? `@${a.handle}` : "Unnamed account");
