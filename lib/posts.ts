import type { Metadata } from "next";
import { api, failure, request, type Failure } from "@/lib/auth";
import { CONNECT_TIMEOUT_MS } from "@/lib/connections";
import { BLUESKY_MAX_BYTES, limits, overLimit, utf8Bytes, withinLimit, youtubeText, type Platform } from "@/lib/counts";
import type { Label } from "@/lib/labels";
import type { ClientReview } from "@/lib/review";
import type { UtmTemplate } from "@/lib/utm";
import { apiUrl } from "@/lib/waitlist";

// The counting rules (limits, graphemes, xWeight, charCount and the rest) live in lib/counts.ts, which the public
// tools read too. They are re-exported here so every existing caller of lib/posts keeps working unchanged.
export {
  graphemes,
  limits,
  overLimit,
  threadsLength,
  utf8Bytes,
  xWeight,
  X_LONG_CHARS,
  charCount,
  charLimit,
  youtubeText,
  withinLimit,
  BLUESKY_MAX_BYTES,
  YOUTUBE_DESCRIPTION_BYTES,
  TELEGRAM_CAPTION_CHARS,
  telegramTextApart,
} from "@/lib/counts";
export type { Platform } from "@/lib/counts";

export type PostStatus = "draft" | "scheduled" | "queued" | "published" | "failed" | "deleted";
// What a network reports for a published post, as brain last read it. A null number is one that network does not give.
export type Metrics = { likes: number | null; comments: number | null; shares: number | null; views: number | null; fetched_at: string };
export type Target = {
  id: string;
  // null until brain has read the numbers, and on a network it has no stats for.
  metrics?: Metrics | null;
  // The network refused the last read: connected without the permission, or its access ended.
  stats_error?: "denied" | "reconnect" | null;
  social_account_id: string | null;
  status: "pending" | "publishing" | "published" | "failed" | "deleted";
  remote_id: string | null;
  remote_url: string | null;
  error: string | null;
  published_at: string | null;
  // The thread posts published so far, in order.
  parts: { remote_id: string; remote_url: string | null; published_at: string | null }[];
  // The first comment: null before it is tried, then posting, posted or failed (with comment_error).
  comment_status?: "posting" | "posted" | "failed" | null;
  comment_id?: string | null;
  comment_error?: string | null;
  // Why the cover image could not be set on the published video; the post is up (a warning).
  cover_error?: string | null;
  // Why a network did not get the images' alt text; the post went out without it.
  alt_error?: string | null;
  // When the network kept the published post more private than the post asked (YouTube private, TikTok only me).
  visibility_note?: string | null;
  // Sent again once by brain, about 5 minutes after an error that posted nothing.
  retried?: boolean;
  // When that retry runs; set only while the target waits for it, null once it has run.
  retry_at?: string | null;
};
// A follow-up post of a thread: a reply to the one before.
// `media_alt` is the alt text of each image, in the order of `media` (an empty string for an image without).
export type ThreadPart = { body: string; media: string[]; media_alt?: string[] };
// The platforms brain publishes to.
// What the user chooses for a TikTok post, as brain's POST /v1/posts takes it (TikTok's Content Sharing
// Guidelines): who can see it (no default), the interactions (all off), the commercial content disclosure
// and the AI-generated flag. privacy_level is one of the account's privacy_level_options.
export type TikTokSettings = {
  privacy_level: string | null;
  allow_comment: boolean;
  allow_duet: boolean;
  allow_stitch: boolean;
  commercial_content: boolean;
  your_brand: boolean;
  branded_content: boolean;
  ai_generated: boolean;
};
export const noTikTok: TikTokSettings = {
  privacy_level: null,
  allow_comment: false,
  allow_duet: false,
  allow_stitch: false,
  commercial_content: false,
  your_brand: false,
  branded_content: false,
  ai_generated: false,
};
// What GET /v1/connections/{id}/tiktok says an account may post now.
export type TikTokCreator = {
  nickname: string;
  username: string | null;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number | null;
  can_post: boolean;
  reason: string | null;
};
export const getTikTokCreator = (accountId: string) => api<TikTokCreator>(`/v1/connections/${encodeURIComponent(accountId)}/tiktok`);
export const privacyName: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};
// Several accounts of one set get the same settings, so the editor offers what every one of them does:
// the levels all are offered, an interaction off if any creator turned it off, the shortest video limit.
export function mergeCreators(list: TikTokCreator[]): TikTokCreator {
  const [first, ...rest] = list;
  if (!first) return { nickname: "", username: null, privacy_level_options: [], comment_disabled: false, duet_disabled: false, stitch_disabled: false, max_video_post_duration_sec: null, can_post: false, reason: null };
  return rest.reduce<TikTokCreator>(
    (a, c) => ({
      nickname: `${a.nickname}, ${c.nickname}`,
      username: null,
      privacy_level_options: a.privacy_level_options.filter((o) => c.privacy_level_options.includes(o)),
      comment_disabled: a.comment_disabled || c.comment_disabled,
      duet_disabled: a.duet_disabled || c.duet_disabled,
      stitch_disabled: a.stitch_disabled || c.stitch_disabled,
      max_video_post_duration_sec: [a.max_video_post_duration_sec, c.max_video_post_duration_sec].filter((n): n is number => n !== null).sort((x, y) => x - y)[0] ?? null,
      can_post: a.can_post && c.can_post,
      reason: a.reason ?? c.reason,
    }),
    first,
  );
}

// A YouTube video's visibility (brain's `youtube.privacy`); brain uploads as private without one.
export type YouTubePrivacy = "private" | "unlisted" | "public";
export const youtubePrivacyName: Record<YouTubePrivacy, string> = { private: "Private", unlisted: "Unlisted", public: "Public" };
// An Instagram trial reel's way to followers (brain's `instagram.trial_reel`, Meta's graduation_strategy).
export type TrialReel = "SS_PERFORMANCE" | "MANUAL";
export const trialReelName: Record<TrialReel, string> = {
  SS_PERFORMANCE: "Share to followers automatically if it performs well",
  MANUAL: "Keep as a trial, share it to followers myself",
};
// Whether a post or any version of it is an Instagram trial reel.
export const isTrialReel = (posts: Post[]) => posts.some((p) => p.platform === "instagram" && !!p.instagram?.trial_reel);
// What the user chooses for a Pinterest pin, as brain's POST /v1/posts takes it: the board (else the account's
// default board), a title of at most 100 characters and the link the pin leads to. The text is the description.
export type PinterestSettings = { board_id?: string | null; title?: string | null; link?: string | null };
// One board of a Pinterest account, from GET /v1/connections/{id}/pinterest/boards.
export type PinterestBoard = { id: string; name: string; privacy: string | null };
export const getPinterestBoards = (accountId: string) =>
  api<{ boards: PinterestBoard[]; default_board_id?: string }>(`/v1/connections/${encodeURIComponent(accountId)}/pinterest/boards`);
// Sets (or, with null, removes) the board a pin goes to when its post names none.
export const setDefaultBoard = (accountId: string, boardId: string | null) =>
  api<{ default_board_id: string | null; default_board_name: string | null }>(`/v1/connections/${encodeURIComponent(accountId)}/pinterest`, "PUT", {
    default_board_id: boardId,
  });
export const PIN_TITLE_MAX = 100;
export const PIN_LINK_MAX = 2048;
// What a post's address holds: its number. A brain from before numbers sends none, so the id stands in (it works in brain's API too).
export const postRef = (p: Pick<Post, "id"> & Partial<Pick<Post, "number">>) => String(p.number ?? p.id);
export type Post = {
  id: string;
  // The number in the post's address (/posts/48213); the UUID `id` still works in brain's API and in old links.
  number: number;
  social_set_id: string;
  platform: Platform;
  // The accounts picked for it; null or absent: every account of its platform in its set.
  account_ids?: string[] | null;
  body: string;
  media: string[];
  // The alt text of each image, in the order of `media`: empty when none has one, else as long as `media`.
  media_alt?: string[];
  thread: ThreadPart[];
  // Text the account comments on the post right after it is published; null for none.
  first_comment?: string | null;
  // Cover image link for the post's one video; null for none.
  cover?: string | null;
  // A TikTok post's settings; null for none (a post made through the API).
  tiktok?: TikTokSettings | null;
  // A YouTube post's settings; null or no privacy means private.
  youtube?: { privacy?: YouTubePrivacy | null } | null;
  // A Pinterest pin's settings; null for none (the account's default board, no title or link).
  pinterest?: PinterestSettings | null;
  // An Instagram post's settings; null or no trial_reel is a normal post.
  instagram?: { trial_reel?: TrialReel | null } | null;
  // The post's own UTM template over the team's (see lib/utm.ts); null for none.
  utm?: UtmTemplate | null;
  // Whether the post's links go out as short links (lib/short-links.ts), settled when the post was made.
  short_links?: boolean;
  // The clicks on the post's short links, all days together; null for a post with no short link.
  clicks?: number | null;
  status: PostStatus;
  scheduled_at: string | null;
  published_at: string | null;
  error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  targets: Target[];
  // The lists the post is in, with its 1-based position ("Part N") in each.
  // `playlists`: where the post stands in the list's playlist on each account it is published on.
  lists: {
    id: string;
    number: number;
    name: string;
    position: number;
    part?: number;
    playlists?: { social_account_id: string; platform: string; status: "added" | "pending" | "failed"; url: string | null; error: string | null }[];
  }[];
  // Ties the posts of one POST /v1/post-groups call; null for a single post.
  group_id: string | null;
  // Set when the team requires approval and a member scheduled the post: it goes out only once approved.
  approval?: Approval | null;
  // What the owner or admin wrote when approving or asking for changes.
  approval_note?: string | null;
  approval_by?: string | null;
  approval_at?: string | null;
  // A scheduled post that goes out again and again; null for one that goes out once.
  repeat?: Repeat | null;
  // The team's labels on the post (lib/labels.ts), by name; absent from a brain before labels.
  labels?: Label[];
  // What a client said on a review link (lib/review.ts), while it still matches the post; null once the post was edited. Advice only.
  client_review?: ClientReview | null;
  // Why a draft, scheduled or queued post would not send its video from Google Drive, said before its time: `source_disconnected` (the team's
  // connection was removed or is another account's) or `source_broken` (Google refused it). Absent from a brain before Google Drive.
  media_warnings?: { code: "source_disconnected" | "source_broken"; provider: string; detail: string }[];
};
// brain's repeat rule: every `interval` (1 to 12) days, weeks or months, until a date (YYYY-MM-DD), for
// `remaining` (1 to 100) more posts, or for good when both are null. When the post goes out brain schedules
// the next copy and moves the rule to it.
// brain reads `until` as a date in the set's queue time zone (UTC without one), and the Repeat control's date
// box is that same date, so the picked day goes to brain as it is. Converting through the browser's zone used
// to move it a day later for anyone west of UTC, so their series ran one copy too long.
// The two names stay, since a caller and old saved data speak of one end date.
export const untilUtc = (local: string) => local;
export const untilLocal = (utc: string) => utc;

export type Repeat = { every: "day" | "week" | "month"; interval: number; until: string | null; remaining: number | null };
// The Repeat control as the form holds it: number boxes keep their text.
export type RepeatForm = { every: "none" | Repeat["every"] | "custom"; unit: Repeat["every"]; interval: string; ends: "never" | "count" | "date"; count: string; until: string };
export const noRepeat: RepeatForm = { every: "none", unit: "week", interval: "2", ends: "never", count: "5", until: "" };
const within = (text: string, max: number) => Math.min(max, Math.max(1, Math.round(Number(text)) || 1));
// The rule the form stands for; null for "Does not repeat". "On a date" with no date picked yet never ends.
export function repeatRule(f: RepeatForm): Repeat | null {
  if (f.every === "none") return null;
  return {
    every: f.every === "custom" ? f.unit : f.every,
    interval: f.every === "custom" ? within(f.interval, 12) : 1,
    until: f.ends === "date" && f.until ? untilUtc(f.until) : null,
    remaining: f.ends === "count" ? within(f.count, 100) : null,
  };
}
// Why an end date cannot be saved as it stands, in words; null when it can. `today` is today in the set's
// queue zone, the zone the picked date means. A series that ends before its next copy never repeats, so an
// end date already gone would save a rule that quietly does nothing.
export function repeatProblem(f: RepeatForm, today: string): string | null {
  if (f.every === "none" || f.ends !== "date" || !f.until) return null;
  return f.until < today ? "Pick an end date of today or later, or choose Does not repeat." : null;
}
export function repeatForm(r: Repeat | null | undefined): RepeatForm {
  if (!r) return noRepeat;
  return {
    every: r.interval === 1 ? r.every : "custom",
    unit: r.every,
    interval: String(r.interval === 1 ? 2 : r.interval),
    ends: r.until ? "date" : r.remaining ? "count" : "never",
    count: String(r.remaining ?? 5),
    until: r.until ? untilLocal(r.until) : "",
  };
}
// "Repeats every 2 weeks, 5 more times", "Repeats every month until Dec 31, 2026".
export function repeatSummary(r: Repeat): string {
  const [y, m, d] = (r.until ? untilLocal(r.until) : "").split("-").map(Number);
  return (
    `Repeats every ${r.interval === 1 ? r.every : `${r.interval} ${r.every}s`}` +
    (r.remaining ? `, ${r.remaining} more ${r.remaining === 1 ? "time" : "times"}` : "") +
    (r.until ? ` until ${new Date(y!, m! - 1, d!).toLocaleDateString("en-US", { dateStyle: "medium" })}` : "")
  );
}
export type Approval = "pending" | "approved" | "rejected";
export const NOTE_MAX = 500;
// What a post's row and page say about approval: waiting (a scheduled post), or changes requested
// (until the post goes out or is edited back to pending). Null for everything else.
export function approvalState(p: Post): "pending" | "rejected" | null {
  if (p.approval === "pending" && p.status === "scheduled") return "pending";
  if (p.approval === "rejected" && (p.status === "scheduled" || p.status === "draft")) return "rejected";
  return null;
}
export const approvalName = { pending: "Needs approval", rejected: "Changes requested" } as const;
export type PostInput = {
  social_set_id: string;
  platform: Platform;
  // null: every account of the platform in the set. Absent: every one on a create, unchanged on an edit.
  // brain answers invalid_accounts for one outside it.
  account_ids?: string[] | null;
  body: string;
  media: string[];
  // Alt text per image in the order of `media`. Left out on an edit, brain keeps the texts it has for the same links.
  media_alt?: string[];
  thread?: ThreadPart[];
  first_comment?: string;
  // A cover image link for the post's one video (Instagram, Facebook, YouTube); "" or absent for none.
  cover?: string;
  // TikTok settings: only a TikTok post takes them, and a group gives them to its TikTok post.
  tiktok?: TikTokSettings;
  // YouTube settings: only a YouTube post takes them, and a group gives them to its YouTube post.
  youtube?: { privacy: YouTubePrivacy };
  // Pinterest settings: only a Pinterest post takes them, and a group gives them to its Pinterest post.
  pinterest?: PinterestSettings;
  // Instagram settings: only an Instagram post takes them. A trial reel needs the post's one video.
  instagram?: { trial_reel: TrialReel };
  // The post's own UTM template over the team's; absent on an edit clears it, so send it back as it was.
  utm?: UtmTemplate;
  // Whether the post's links go out as short links. Absent, a new post takes the team's and an edit keeps the post's.
  short_links?: boolean;
  // ISO time to publish; null keeps the post a draft. A past time means now. Left out with `queue`.
  scheduled_at?: string | null;
  // New posts only: the draft or scheduled post this one joins as another version, on a platform it does not have.
  with_post?: string;
  // New posts only: brain schedules the post at the set's earliest free queue slot.
  queue?: true;
  // With `queue`: the kind of slot to take (primary or secondary); left out takes the earliest of either.
  queue_slot?: "primary" | "secondary";
  // A list to put the post in; one it is already in would move it to the end.
  list_id?: string;
  // The labels of the post. Absent on an edit keeps them; [] takes them off.
  label_ids?: string[];
};
// One post per platform, each with the shared body, media, thread and first comment unless overridden
// (a first_comment of "" leaves it out on a platform that can't post one).
export type PostGroupInput = Omit<PostInput, "platform" | "with_post"> & {
  platforms: Platform[];
  overrides?: Partial<Record<Platform, { body?: string; media?: string[]; media_alt?: string[]; thread?: ThreadPart[]; first_comment?: string; cover?: string; short_links?: boolean }>>;
};
// `limit` (1 to 2000) and `order` "desc" (newest first) keep a long history to what a screen shows; without them brain answers the oldest 2000.
export type PostFilter = { social_set_id?: string; status?: PostStatus; from?: string; to?: string; group_id?: string; approval?: Approval; label_id?: string; limit?: number; order?: "asc" | "desc" };

// Each platform's limits, as brain's crates/core/src/post.rs checks them. Kept in lib/counts.ts, which the public
// tools read, and re-exported above.
// The image types each cover platform takes: Instagram's cover_url wants a JPEG; Facebook and YouTube take JPEG or PNG.
export const coverTypes: Partial<Record<Platform, string>> = { instagram: "a JPEG, PNG or WebP", facebook: "a JPEG or PNG", youtube: "a JPEG or PNG" };
// The media types each platform's publisher takes (brain's media_types), and how to say them.
const JPEG = "jpeg", PNG = "png", GIF = "gif", WEBP = "webp", MP4 = "mp4", MOV = "mov", PDF = "pdf";
export const mediaTypes: Record<Platform, { types: string[]; text: string }> = {
  bluesky: { types: [JPEG, PNG, WEBP, GIF, MP4, MOV], text: "JPEG, PNG, WebP or GIF images or an MP4 or MOV video" },
  threads: { types: [JPEG, PNG, MP4, MOV], text: "JPEG or PNG images or MP4 or MOV videos" },
  linkedin: { types: [JPEG, PNG, GIF, MP4, PDF], text: "JPEG, PNG or GIF images, an MP4 video or a PDF" },
  facebook: { types: [JPEG, PNG, GIF, MP4, MOV], text: "JPEG, PNG or GIF images or an MP4 or MOV video" },
  // brain turns PNG and WebP images into JPEGs for Instagram, and PNG photos for TikTok, at publish.
  instagram: { types: [JPEG, PNG, WEBP, MP4, MOV], text: "JPEG, PNG or WebP images or MP4 or MOV videos" },
  youtube: { types: [MP4, MOV], text: "an MP4 or MOV video" },
  x: { types: [JPEG, PNG, WEBP, GIF, MP4, MOV], text: "JPEG, PNG, WebP or GIF images or an MP4 or MOV video" },
  tiktok: { types: [JPEG, PNG, WEBP, MP4, MOV], text: "one MP4 or MOV video, or JPEG, PNG or WebP photos" },
  // brain turns WebP images into JPEGs for Pinterest at publish.
  pinterest: { types: [JPEG, PNG, WEBP, MP4, MOV], text: "1 to 5 JPEG, PNG or WebP images or one MP4 or MOV video" },
  // brain turns WebP images into JPEGs for Telegram at publish. A GIF or a MOV is refused; photos and videos mix in one album.
  telegram: { types: [JPEG, PNG, WEBP, MP4], text: "JPEG, PNG or WebP images or MP4 videos" },
  // A GIF goes up as a video, so it goes alone like one; a larger still image is shrunk at publish.
  mastodon: { types: [JPEG, PNG, WEBP, GIF, MP4, MOV], text: "JPEG, PNG, WebP or GIF images or an MP4 or MOV video" },
};
// The file sizes brain refuses on save, for the platforms given (crates/core/src/post.rs: VIDEO_LIMITS, size_limit).
// A still image over a platform's own limit is shrunk at publish, so only brain's 100 MB applies to it.
// Telegram takes no GIF, so it has no GIF limit.
const ownSizes: Partial<Record<Platform, { name: string; video: number; gif?: number }>> = {
  bluesky: { name: "Bluesky", video: 100, gif: 1 },
  x: { name: "X", video: 512, gif: 15 },
  telegram: { name: "Telegram", video: 50 },
  mastodon: { name: "Mastodon", video: 99 },
};
export function sizeHint(platforms: Platform[]): string {
  const own = platforms.flatMap((p) => ownSizes[p] ?? []);
  const each = (key: "video" | "gif") => own.filter((o) => o[key] !== undefined).map((o) => `${o[key]} MB on ${o.name}`).join(", ");
  // Every platform here has its own video limit only when none falls back to the 1 GB one.
  const video = own.length === platforms.length && own.length > 0 ? each("video") : `1 GB${own.length ? ` (${each("video")})` : ""}`;
  return `Size limits: a video up to ${video}; an image or PDF up to 100 MB${own.length ? " (a photo too large for a network is made smaller for you)" : ""}${each("gif") ? `; a GIF up to ${each("gif")}` : ""}. Sizes are checked when you save.`;
}
// Most characters of one image's alt text: brain's limit, the strictest of the networks that take one.
export const ALT_MAX = 1000;
// Networks that take an image's alt text; the others (Facebook, TikTok, YouTube, Telegram) have no place for it.
export const altPlatforms: Platform[] = ["bluesky", "threads", "instagram", "linkedin", "x", "pinterest", "mastodon"];
// The alt texts the posts carry, by image link: the same link is described once wherever it appears.
export function altMap(posts: { media: string[]; media_alt?: string[]; thread?: ThreadPart[] }[]): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (media: string[], alt: string[] | undefined) =>
    media.forEach((m, i) => {
      if (alt?.[i]?.trim() && !(m in out)) out[m] = alt[i]!;
    });
  for (const p of posts) {
    add(p.media, p.media_alt);
    for (const t of p.thread ?? []) add(t.media, t.media_alt);
  }
  return out;
}
// The alt text of each link, in order, for brain's `media_alt` (empty for a link without one).
export const altList = (media: string[], alts: Record<string, string>) => media.map((m) => (alts[m] ?? "").trim());
// Whether the description written for the link `from` may stay with the link `to` it was edited into: only
// while the user is typing the same link (a single character added, removed or changed), never for a pasted
// or dropped link or a big change, which is most likely another image. A description left on the wrong image
// would be posted as that image's.
export function keepsAlt(from: string, to: string, inputType = ""): boolean {
  if (/^insert(FromPaste|FromDrop|FromYank|ReplacementText)/.test(inputType)) return false;
  let start = 0;
  while (start < from.length && start < to.length && from[start] === to[start]) start++;
  let end = 0;
  while (end < from.length - start && end < to.length - start && from[from.length - 1 - end] === to[to.length - 1 - end]) end++;
  return Math.max(from.length, to.length) - start - end <= 1;
}
// `text` cut to `ALT_MAX` characters, counted as brain counts them (code points, not UTF-16 units).
export const capAlt = (text: string) => ([...text].length > ALT_MAX ? [...text].slice(0, ALT_MAX).join("") : text);
// What to send as `media_alt`: nothing for a new post without any alt text (so brain's old behaviour stays),
// and on an edit always the full list, since brain keeps the stored texts of the same links when it is left out.
export const altOut = (media: string[], alts: Record<string, string>, editing: boolean) =>
  media.length > 0 && (editing || media.some((m) => alts[m]?.trim())) ? altList(media, alts) : undefined;
// Whether a link may be an image, as far as its extension tells: alt text is for images only.
export const isImageLink = (url: string) => {
  const t = linkType(url);
  return t === null || [JPEG, PNG, GIF, WEBP].includes(t);
};
// Whether a link's extension says it is a video.
export const isVideoLink = (url: string) => {
  const t = linkType(url);
  return t === MP4 || t === MOV;
};
// What a link's extension says its file is; null when it says nothing (a Drive link, no extension).
export function linkType(url: string): string | null {
  const ext = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(url.split(/[?#]/)[0] ?? "")?.[1]?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return JPEG;
  return ext && [PNG, GIF, WEBP, MP4, MOV, PDF].includes(ext) ? ext : null;
}
// Whether a file of this type must be the post's only media item (a video, a PDF on LinkedIn, a GIF on X).
const alone = (platform: Platform, t: string) =>
  ((t === MP4 || t === MOV) && ["bluesky", "facebook", "linkedin", "x", "tiktok", "pinterest", "mastodon"].includes(platform)) ||
  (t === PDF && platform === "linkedin") ||
  (t === GIF && (platform === "x" || platform === "mastodon"));
// A hint from the links' extensions of what brain's media checks will likely say. Never blocks a save: brain
// reads each file's first bytes when the post is saved (a .mov may hold MP4 bytes, a host may not answer), so
// its answer is the final word, and only it knows sizes (media_too_large).
export function checkMediaTypes(media: string[], platform: Platform): Failure | null {
  const types = media.map(linkType);
  if (types.some((t) => t !== null && !mediaTypes[platform].types.includes(t))) return "media_type_not_supported";
  return media.length > 1 && types.some((t) => t !== null && alone(platform, t)) ? "mixed_media" : null;
}

// A YouTube video's description (the body after its first line) is limited in UTF-8 bytes: see lib/counts.ts.
export const publishing = Object.keys(limits) as Platform[];
export const isPlatform = (p: string): p is Platform => p in limits;
// brain's Bluesky byte cap, kept as this name for the callers that read it here.
export const MAX_BYTES = BLUESKY_MAX_BYTES;
export const MAX_PARTS = 25;

const enc = encodeURIComponent;

export function listPosts(filter: PostFilter = {}) {
  const q = new URLSearchParams(Object.entries(filter).filter((e) => Boolean(e[1])).map(([k, v]) => [k, String(v)]));
  return api<Post[]>(`/v1/posts${q.size ? `?${q}` : ""}`);
}
export const getPost = (id: string) => api<Post>(`/v1/posts/${enc(id)}`);
export const createPost = (input: PostInput) => api<Post>("/v1/posts", "POST", input);
export const createPostGroup = (input: PostGroupInput) =>
  api<{ group_id: string; posts: Post[] }>("/v1/post-groups", "POST", input);
export const updatePost = (id: string, input: PostInput) => api<Post>(`/v1/posts/${enc(id)}`, "PUT", input);
// 202 with the post queued; poll getPost until it is published or failed.
export const publishPost = (id: string) => api<Post>(`/v1/posts/${enc(id)}/publish`, "POST");
// Sets the repeat rule on a scheduled post and the other scheduled posts of its group; null clears it.
// brain answers 409 not_scheduled, 422 repeat_not_supported (TikTok), invalid_repeat or too_many_repeats.
export const saveRepeat = (id: string, rule: Repeat | null) =>
  rule ? api<Post>(`/v1/posts/${enc(id)}/repeat`, "PUT", rule) : api<Post | "ok">(`/v1/posts/${enc(id)}/repeat`, "DELETE");
// Approves a waiting post or asks for changes (owners and admins), for every post of its group at once.
// Answers the posts as they are now; 409 not_awaiting_approval when none was waiting.
export async function decidePost(p: Pick<Post, "id" | "group_id">, decision: "approve" | "reject", note = ""): Promise<Post[] | Failure> {
  const body = note.trim() ? { note: note.trim() } : {};
  if (p.group_id) {
    const r = await api<{ posts: Post[] }>(`/v1/post-groups/${enc(p.group_id)}/${decision}`, "POST", body);
    return typeof r === "string" ? r : r.posts;
  }
  const r = await api<Post>(`/v1/posts/${enc(p.id)}/${decision}`, "POST", body);
  return typeof r === "string" ? r : [r];
}

// Sends the failed targets of a post (or of every post of a group) again. brain answers 202 with the post(s) queued;
// 409 publish_in_progress, nothing_to_retry or outcome_unknown (every failure may already have posted).
export async function retryPost(p: Pick<Post, "id" | "group_id">): Promise<Post[] | Failure> {
  if (p.group_id) {
    const r = await api<{ posts: Post[] }>(`/v1/post-groups/${enc(p.group_id)}/retry`, "POST");
    return typeof r === "string" ? r : r.posts;
  }
  const r = await api<Post>(`/v1/posts/${enc(p.id)}/retry`, "POST");
  return typeof r === "string" ? r : [r];
}

// Sets the cover again on a live video that went up without it; the video is never sent again. The post comes back with
// `cover_error` null where it worked, else the new reason. brain waits up to 60 seconds for the network.
export const retryCover = (id: string) => api<Post>(`/v1/posts/${enc(id)}/cover/retry`, "POST", undefined, 70_000);

export type DeleteResult = "ok" | Post | Failure | { takedownFailed: string };

// "ok": a draft or scheduled post is gone. A Post: a published post was taken down. brain answers
// a takedown it could not finish with 422 and a message saying what to do.
export async function deletePost(id: string): Promise<DeleteResult> {
  // A takedown calls Bluesky for every account, so it gets the connect timeout.
  const res = await request(`/v1/posts/${enc(id)}`, "DELETE", undefined, CONNECT_TIMEOUT_MS);
  if (typeof res === "string") return res;
  if (res.status === 204) return "ok";
  if (res.ok) return ((await res.json().catch(() => null)) as Post | null) ?? "error";
  const body = await res.clone().json().catch(() => null);
  if (body?.error === "takedown_failed") return { takedownFailed: String(body.message ?? "") };
  return failure(res);
}

// What brain's group take down did to one post. `not_published`: a draft, scheduled, queued or failed post has nothing to take down.
export type TakedownResult = {
  post_id: string;
  platform: Platform;
  state: "taken_down" | "already_gone" | "failed" | "not_published";
  message: string | null;
};

// Takes every published post of a group down in one call, one platform after another on brain's side. A platform that
// can't come down (TikTok has no delete call) shows as `failed` in `results` and does not stop the others; calling again
// only tries what is still up. It calls every account, so it gets the connect timeout.
export const takeDownGroup = (groupId: string) =>
  api<{ posts: Post[]; results: TakedownResult[] }>(`/v1/post-groups/${enc(groupId)}/takedown`, "POST", undefined, CONNECT_TIMEOUT_MS);

// The character counting rules moved to lib/counts.ts (re-exported at the top of this file).

// Mirrors brain's checks, in brain's order, so most mistakes show before a request. brain stays the judge.
export function checkPost(body: string, media: string[], platform: Platform = "bluesky", xLong = false): Failure | null {
  const max = limits[platform];
  // A YouTube video needs a title, so it needs a body even with its video.
  if (!body.trim() && (media.length === 0 || platform === "youtube")) return "empty_post";
  if ((platform === "instagram" || platform === "youtube" || platform === "tiktok" || platform === "pinterest") && media.length === 0) return "media_required";
  if (platform === "youtube" && /[<>]/.test(body)) return "invalid_text";
  if (!withinLimit(platform, body, xLong)) return "too_long";
  if (media.length > max.media) return "too_many_images";
  if (media.some((m) => !/^https:\/\/[^\s/]+\/?\S*$/.test(m))) return "invalid_media";
  return null;
}

// Mirrors brain's first comment checks: blank is none, only four platforms take one, each with its own limit.
export function checkComment(text: string, platform: Platform): Failure | null {
  if (!text.trim()) return null;
  const max = limits[platform].comment;
  if (max === null) return "first_comment_not_supported";
  return [...text].length > max ? "first_comment_too_long" : null;
}

// Mirrors brain's TikTok settings checks: a level must be chosen, the disclosure needs one of its two boxes,
// and branded content cannot be private. Whether the account is offered the level is checked against its
// creator info in the editor.
export function checkTikTok(t: TikTokSettings): Failure | null {
  if (!t.privacy_level) return "tiktok_privacy_required";
  if (!(t.privacy_level in privacyName)) return "invalid_tiktok_privacy";
  if (!t.commercial_content && (t.your_brand || t.branded_content)) return "invalid_tiktok_disclosure";
  if (t.commercial_content && !t.your_brand && !t.branded_content) return "tiktok_disclosure_incomplete";
  return t.branded_content && t.privacy_level === "SELF_ONLY" ? "tiktok_branded_content_private" : null;
}

// Mirrors brain's cover checks: blank is none, three platforms take one, it is a public https link and the
// post has exactly one media item (that it is a video is only known to brain once it downloads it).
export function checkCover(url: string, platform: Platform, mediaCount: number): Failure | null {
  const cover = url.trim();
  if (!cover) return null;
  if (!limits[platform].cover) return "cover_not_supported";
  if (!/^https:\/\/[^\s/]+\/?\S*$/.test(cover)) return "invalid_cover";
  return mediaCount === 1 ? null : "cover_needs_one_video";
}

// A hint from the cover link's extension, like checkMediaTypes: Facebook and YouTube take a JPEG or PNG,
// Instagram a JPEG (brain turns a PNG or WebP into one). Never blocks a save; brain reads the file.
export function coverTypeHint(url: string, platform: Platform): Failure | null {
  const t = linkType(url.trim());
  return t === null || t === JPEG || t === PNG || (t === WEBP && platform === "instagram") ? null : "invalid_cover_type";
}

// checkPost for the first post and every part; `part` is the 1-based follow-up at fault, as brain answers.
export function checkThread(
  body: string,
  media: string[],
  thread: ThreadPart[],
  platform: Platform = "bluesky",
  xLong = false,
): { failure: Failure; part?: number } | null {
  const first = checkPost(body, media, platform, xLong);
  if (first) return { failure: first };
  if (thread.length > 0 && !limits[platform].thread) return { failure: "thread_not_supported" };
  if (thread.length > MAX_PARTS) return { failure: "too_many_parts" };
  for (const [i, p] of thread.entries()) {
    const failure = checkPost(p.body, p.media, platform, xLong);
    if (failure) return { failure, part: i + 1 };
  }
  return null;
}

// datetime-local works in the browser's time zone: "2026-11-02T09:30" is local time.
const pad = (n: number) => String(n).padStart(2, "0");
export function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

// How far `zone` is ahead of UTC at the instant `ms`, in ms (DST included).
// One formatter per zone: building an Intl.DateTimeFormat costs far more than using it, and the
// calendar reads a zone for every post in every cell of the month (perf run: most of a 1.6 s click).
const zoneFormats = new Map<string, Intl.DateTimeFormat>();
function zoneFormat(zone: string) {
  const known = zoneFormats.get(zone);
  if (known) return known;
  const made = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  zoneFormats.set(zone, made);
  return made;
}
function zoneOffset(ms: number, zone: string) {
  const parts = zoneFormat(zone).formatToParts(new Date(ms));
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - Math.floor(ms / 1000) * 1000;
}

// toLocalInput and fromLocalInput in an IANA `zone` instead of the browser's: the composer shows
// times in the set's queue zone. The same in every zone: a wall time a spring-forward change skips
// moves forward to the first time after the gap (02:30 becomes 03:00), and one a fall-back change
// repeats is its first occurrence (the earlier instant).
export function toZoneInput(iso: string | null, zone: string) {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  const d = new Date(ms + zoneOffset(ms, zone));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
export function fromZoneInput(value: string, zone: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const wall = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  // A change moves the offset at most once in a day: the offsets a day either side are the two.
  const DAY = 86_400_000;
  const before = zoneOffset(wall - DAY, zone);
  const after = zoneOffset(wall + DAY, zone);
  const fits = [wall - before, wall - after].filter((t) => zoneOffset(t, zone) === wall - t);
  if (fits.length) return new Date(Math.min(...fits)).toISOString();
  // In a gap: the change's instant, found by the minute, is the first valid time after it.
  let lo = Math.min(wall - before, wall - after);
  let hi = Math.max(wall - before, wall - after);
  while (hi - lo > 60_000) {
    const mid = lo + Math.floor((hi - lo) / 120_000) * 60_000;
    if (zoneOffset(mid, zone) === after) hi = mid;
    else lo = mid;
  }
  return new Date(hi).toISOString();
}

// The wall time of `d` in `zone` as a browser-local Date, so the calendar's date maths (getDate,
// sameDay, monthWeeks) reads days of `zone`. No zone: `d` as it is, the browser's.
export function inZone(d: Date, zone?: string) {
  if (!zone) return d;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(toZoneInput(d.toISOString(), zone))!;
  return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, d.getSeconds());
}

// `when` moved to the calendar day `day` at the same wall time in `zone`, the set's queue zone;
// null when that moment is not in the future. A skipped or repeated time follows fromZoneInput.
export function moveToZoneDay(when: Date, day: Date, zone: string, now = new Date()): Date | null {
  const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  const to = new Date(fromZoneInput(`${date}T${toZoneInput(when.toISOString(), zone).slice(11)}`, zone)!);
  return to.getTime() > now.getTime() ? to : null;
}

// The local month as an ISO range: from inclusive, to exclusive, as brain filters scheduled_at.
export const monthRange = (year: number, month: number) => ({
  from: new Date(year, month, 1).toISOString(),
  to: new Date(year, month + 1, 1).toISOString(),
});

// Weeks of the month, Monday first; days outside the month are null.
export function monthWeeks(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells: (Date | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

// The day a post sits on in the calendar: when it is planned for, else when it went out.
export const postDay = (p: Post) => {
  const when = p.scheduled_at ?? p.published_at;
  return when ? new Date(when) : null;
};

// One row per post: the versions of a group that share `key` (what the row shows once, such as the status
// and time) become one row, in the order they first appear. A post outside a group is its own row.
export function rows(posts: Post[], key: (p: Post) => string): Post[][] {
  const out = new Map<string, Post[]>();
  for (const p of posts) {
    const k = p.group_id ? `${p.group_id} ${key(p)}` : p.id;
    out.set(k, [...(out.get(k) ?? []), p]);
  }
  return [...out.values()];
}

// The Posts list's filters, kept in the URL as ?q=&status=&network=&approval=&label= (a value brain doesn't know means all; a label is its id, "all" for any).
export type PostFilters = { q: string; status: PostStatus | "all"; network: Platform | "all"; approval: "pending" | "rejected" | "all"; label: string };
const statuses: PostStatus[] = ["draft", "scheduled", "queued", "published", "failed", "deleted"];
export function parseFilters(params: { get: (k: string) => string | null }): PostFilters {
  const status = params.get("status") ?? "";
  const network = params.get("network") ?? "";
  const approval = params.get("approval");
  return {
    q: (params.get("q") ?? "").trim(),
    status: statuses.includes(status as PostStatus) ? (status as PostStatus) : "all",
    network: isPlatform(network) ? network : "all",
    approval: approval === "pending" || approval === "rejected" ? approval : "all",
    label: params.get("label") || "all",
  };
}
export function filterQuery(f: PostFilters): string {
  const q = new URLSearchParams();
  if (f.q) q.set("q", f.q);
  if (f.status !== "all") q.set("status", f.status);
  if (f.network !== "all") q.set("network", f.network);
  if (f.approval !== "all") q.set("approval", f.approval);
  if (f.label !== "all") q.set("label", f.label);
  return q.size ? `?${q}` : "";
}
// Whether a row (the versions of one post) passes the filters, leaving out `skip` to count that filter's choices.
export function matchesFilters(row: Post[], f: PostFilters, skip?: "status" | "network" | "approval" | "label"): boolean {
  const q = f.q.toLowerCase();
  return (
    (!q || row.some((p) => p.body.toLowerCase().includes(q))) &&
    (skip === "status" || f.status === "all" || row[0]!.status === f.status) &&
    (skip === "network" || f.network === "all" || row.some((p) => p.platform === f.network)) &&
    (skip === "approval" || f.approval === "all" || approvalState(row[0]!) === f.approval) &&
    (skip === "label" || f.label === "all" || row.some((p) => p.labels?.some((l) => l.id === f.label)))
  );
}

export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// `when` moved to the local day `day` at the same local time of day (the calendar's zone, the browser's);
// null when that moment is not in the future. A time a DST change skips moves on by the gap, as Date does.
export function moveToDay(when: Date, day: Date, now = new Date()): Date | null {
  const to = new Date(day.getFullYear(), day.getMonth(), day.getDate(), when.getHours(), when.getMinutes(), when.getSeconds(), when.getMilliseconds());
  return to.getTime() > now.getTime() ? to : null;
}

// A saved post as PUT /v1/posts/{id} takes it back, the way the editor sends an edit of an unchanged post,
// with only `scheduled_at` new. PUT replaces the post, so everything else must go back as it was, except the
// accounts, which brain keeps when they are left out.
export function editInput(p: Post, scheduled_at: string | null): PostInput {
  return {
    social_set_id: p.social_set_id,
    platform: p.platform,
    // No account_ids: brain keeps the post's pick, even with an account gone since.
    body: p.body,
    media: p.media,
    media_alt: p.media_alt,
    thread: limits[p.platform].thread ? (p.thread ?? []) : [],
    first_comment: p.first_comment?.trim() ? p.first_comment : undefined,
    cover: p.cover?.trim() || undefined,
    tiktok: p.platform === "tiktok" ? (p.tiktok ?? undefined) : undefined,
    youtube: p.platform === "youtube" ? { privacy: p.youtube?.privacy ?? "private" } : undefined,
    pinterest: p.platform === "pinterest" ? (p.pinterest ?? undefined) : undefined,
    instagram: p.platform === "instagram" && p.instagram?.trial_reel ? { trial_reel: p.instagram.trial_reel } : undefined,
    utm: p.utm ?? undefined,
    scheduled_at,
  };
}

// A post's public page, one per post or per group. `code` is null before the first save; `live` says
// whether anyone can open it now (switched on, the team allows pages, a version is published).
export type PostPage = { enabled: boolean; details: string; code: string | null; live: boolean };
export const DETAILS_MAX = 5000;
export const getPostPage = (id: string) => api<PostPage>(`/v1/posts/${enc(id)}/page`);
export const savePostPage = (id: string, input: { enabled: boolean; details: string }) => api<PostPage>(`/v1/posts/${enc(id)}/page`, "PUT", input);

// What brain shows anyone about a published post with a page.
export type PublicPost = {
  team: string;
  body: string;
  media: string[];
  // The alt text of each media link, in the same order; absent before brain sends it.
  media_alt?: string[];
  thread: ThreadPart[];
  details: string;
  // The team offers a newsletter sign-up on its pages.
  newsletter?: boolean;
  published_at: string;
  links: { platform: string; url: string }[];
};

// A page's code as brain knows it: ten characters of the team alphabet, in lower case. A link that picked up a
// capital letter or a space on the way still opens the page.
export const publicPageCode = (raw: string) => raw.trim().toLowerCase();

// null: there is no such page (or it is not public now); "error": brain could not be asked.
// `base` is brain's URL: the browser's apiUrl, or brainUrl() on the server.
export async function getPublicPost(code: string, base = apiUrl, timeoutMs = 10_000): Promise<PublicPost | null | "error"> {
  try {
    const res = await fetch(`${base}/v1/public/pages/${enc(publicPageCode(code))}`, { signal: AbortSignal.timeout(timeoutMs) });
    if (res.status === 404) return null;
    return res.ok ? ((await res.json()) as PublicPost) : "error";
  } catch {
    return "error";
  }
}

// Text split on its links: odd entries are http(s) links, to render as anchors.
// A link ends before closing punctuation, but keeps a ")" or "]" that closes one of its own.
const count = (s: string, c: string) => s.split(c).length - 1;
const trailing = (url: string) => {
  const last = url.at(-1)!;
  if (".,;:!?\u3002".includes(last)) return true;
  return (last === ")" && count(url, ")") > count(url, "(")) || (last === "]" && count(url, "]") > count(url, "["));
};
export function linked(text: string): string[] {
  const out: string[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    let url = m[0];
    while (trailing(url)) url = url.slice(0, -1);
    out.push(text.slice(at, m.index), url);
    at = m.index + url.length;
  }
  out.push(text.slice(at));
  return out;
}
// How a public page shows each media link: a picture (linked to the share page for Drive and Dropbox) or a
// link button for what a browser can't show inline (a video, a PDF, an unknown share). Non-https links are dropped.
// A picture's src goes through brain (GET /v1/public/image), so the author's host never sees the visitor;
// `original` keeps the author's own address, for a link preview a crawler fetches itself. A href is always the
// author's link. `alts` is the post's alt text for its media, in the same order, so a picture on the page
// carries the words the author wrote for it.
export type PageMedia = { kind: "image"; src: string; href?: string; alt?: string } | { kind: "link"; href: string; label: string };
const IMAGE_NAME = /\.(jpe?g|png|gif|webp)$/i;
const VIDEO_NAME = /\.(mp4|mov|webm)$/i;
const driveId = (u: URL) => {
  const id = /^\/file\/d\/([^/]+)/.exec(u.pathname)?.[1] ?? (u.pathname === "/open" || u.pathname === "/uc" ? u.searchParams.get("id") : null);
  return id && /^[\w-]+$/.test(id) ? id : null;
};
export const proxiedImage = (url: string) => `${apiUrl}/v1/public/image?url=${encodeURIComponent(url)}`;
export function pageMedia(media: string[], original = false, alts: string[] = []): PageMedia[] {
  // A picture a visitor's browser loads: fetched by brain, unless this is the crawler's preview.
  const image = (src: string, at: number, href?: string): PageMedia => ({
    kind: "image",
    src: original ? src : proxiedImage(src),
    ...(href ? { href } : {}),
    ...(alts[at]?.trim() ? { alt: alts[at]!.trim() } : {}),
  });
  return media.flatMap((m, at): PageMedia[] => {
    let u: URL;
    try {
      u = new URL(m);
    } catch {
      return [];
    }
    if (u.protocol !== "https:") return [];
    const href = u.href;
    const drive = u.hostname === "drive.google.com";
    const dropbox = u.hostname === "www.dropbox.com" || u.hostname === "dropbox.com";
    const id = drive ? driveId(u) : null;
    if (id) {
      const src = new URL("https://drive.google.com/thumbnail");
      src.searchParams.set("id", id);
      src.searchParams.set("sz", "w1600");
      return [image(src.href, at, href)];
    }
    if (dropbox && /^\/(s|scl\/fi)\//.test(u.pathname) && IMAGE_NAME.test(u.pathname)) {
      const src = new URL(href);
      src.searchParams.delete("dl");
      src.searchParams.set("raw", "1");
      return [image(src.href, at, href)];
    }
    if (!drive && !dropbox && IMAGE_NAME.test(u.pathname)) return [image(href, at)];
    return [{ kind: "link", href, label: VIDEO_NAME.test(u.pathname) ? "Open the video" : "Open the file" }];
  });
}

// A link preview of a public page: the first line as the title, the rest of the body (or the details) as
// the description, and the first picture. Kept out of search results like the page.
const cut = (text: string, max: number) => {
  const chars = [...text.replace(/\s+/g, " ").trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join("").trimEnd()}\u2026` : chars.join("");
};
export function pageMeta(post: PublicPost): Metadata {
  const { title: first, description: rest } = youtubeText(post.body);
  const title = first ? cut(first, 70) : `A post by ${post.team}`;
  const description = cut(rest || post.details, 200) || undefined;
  const image = pageMedia([post.media, ...post.thread.map((t) => t.media)].flat(), true).find((m) => m.kind === "image")?.src;
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, type: "article", images: image ? [image] : undefined },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}

// The one status of a post and the versions made with it (a group is one post to the person): published only when every
// version went out, "partial" when some version or account did and some did not.
export type Overall = PostStatus | "partial";
export function overallStatus(members: Post[]): Overall {
  if (members.some((m) => m.status === "queued")) return "queued";
  if (members.every((m) => m.status === "draft")) return "draft";
  if (members.some((m) => m.status === "scheduled" || m.status === "draft")) return "scheduled";
  if (members.every((m) => m.status === "deleted")) return "deleted";
  const live = members.filter((m) => m.status !== "deleted");
  const failed = (m: Post) => m.status === "failed" || m.targets.some((t) => t.status === "failed");
  const worked = (m: Post) => m.targets.some((t) => t.status === "published" || t.status === "deleted");
  const bad = live.some(failed);
  const good = live.some(worked);
  return bad && good ? "partial" : bad ? "failed" : "published";
}
export const overallName: Record<Overall, string> = { draft: "Draft", scheduled: "Scheduled", queued: "Publishing", published: "Published", failed: "Failed", deleted: "Taken down", partial: "Partly published" };

// brain's phrases for a failure that may already have posted: a retry would post twice, so brain offers none.
const MAY_HAVE_POSTED = ["may have posted", "may still post", "may be live"];
export const mayHavePosted = (error: string | null | undefined) => !!error && MAY_HAVE_POSTED.some((p) => error.includes(p));
// Whether Retry can send a failed target again (brain's `retryable`): it failed before anything went out, or midway
// through a thread, and the platform did not say it may have posted.
export const canRetry = (t: Target, p: Pick<Post, "thread" | "status">) =>
  (p.status === "published" || p.status === "failed") && t.status === "failed" && (!t.remote_id || (t.parts ?? []).length < (p.thread ?? []).length) && !mayHavePosted(t.error);

// What to do about a failed target, in plain words, from what brain's error says. `link` names where in the app to go.
export type Advice = { text: string; link?: "accounts" };
export function failureAdvice(t: Pick<Target, "error" | "retry_at" | "retried">, retryable: boolean, zone: string): Advice {
  const e = (t.error ?? "").toLowerCase();
  if (t.retry_at) {
    const at = new Date(t.retry_at).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: zone });
    return { text: `SocialReins sends it again by itself on ${at}. You do not need to do anything.` };
  }
  // Instagram's refusal of a trial reel says what to do itself; the account is fine.
  if (e.includes("as a trial reel")) return { text: "Instagram does not let this app post trial reels for the account. Use Duplicate, turn Trial reel off in the copy and publish it as a normal Reel, or post the trial reel in the Instagram app." };
  if (mayHavePosted(t.error)) return { text: "Check the account on the network first: the post may be live. If it is not, use Duplicate and publish the copy. Retry is not offered, since it could post twice." };
  // The network refused the content: sending it again changes nothing.
  if (/aspect|too large|too long|too many (images|files|characters|hashtags)|size|format|not supported|unsupported|dimension|resolution|duration|\b(image|video|media)\b/.test(e)) return { text: "The network refused the content. Use Duplicate, change the text or media as the message says, and publish the copy." };
  if (/reconnect|(token|access|password).{0,30}(expired|invalid|revoked|denied)|revoked|unauthori[sz]ed|\b401\b|\b403\b|permission/.test(e)) return { text: "Reconnect the account on the Accounts page, then Retry.", link: "accounts" };
  if (/tomorrow|daily (limit|quota)|per day/.test(e)) return { text: retryable ? "The network's daily limit was reached. Retry tomorrow." : "The network's daily limit was reached. Try again tomorrow with Duplicate." };
  if (/rate.?limit|\b429\b|too many requests|slow down/.test(e)) return { text: retryable ? "Wait a few minutes, then Retry." : "Try again later with Duplicate." };
  return { text: retryable ? `Retry once${t.retried ? " more" : ""}. If it fails again, use Duplicate and check the account on the Accounts page.` : "Use Duplicate, then check the account on the Accounts page." };
}

// One line of a post's history. When brain has no logged steps for a post (an older one), these are the times it does
// store: when the post was made, planned, decided on, published or taken down per account, and when it last changed (a failure).
// `planned` marks a time something is due, the only lines that can still be ahead of us.
export type TimelineEvent = { at: string; text: string; tone: "ok" | "bad" | "info"; planned?: boolean };

// One step the publisher took (GET /v1/posts/{id}/events), newest first: brain's own log.
export type PostEvent = {
  id: string;
  // One of the kinds brain documents, e.g. target_claimed, published or failed.
  kind: string;
  // Brain's own words or a code, never post text.
  detail: string | null;
  // The account's target, when the event is about one.
  target_id: string | null;
  created_at: string;
};
export type PostEventPage = { events: PostEvent[]; next_cursor: string | null };
// A post's timeline: the real steps, newest first, one page of up to 200.
export const listPostEvents = (id: string) => api<PostEventPage>(`/v1/posts/${enc(id)}/events?limit=200`);
export function timeline(members: Post[], names: { account: (id: string | null) => string; network: (p: Platform) => string }, author?: string): TimelineEvent[] {
  const first = [...members].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0];
  if (!first) return [];
  const out: TimelineEvent[] = [{ at: first.created_at, text: `Created${author ? ` by ${author}` : ""}${members.length > 1 ? ` for ${members.length} networks` : ""}`, tone: "info" }];
  const plan = members.find((m) => m.scheduled_at)?.scheduled_at;
  if (plan) out.push({ at: plan, text: "Planned for", tone: "info", planned: true });
  const decided = members.find((m) => m.approval_at);
  if (decided?.approval_at) out.push({ at: decided.approval_at, text: decided.approval === "approved" ? "Approved" : "Changes requested", tone: decided.approval === "approved" ? "ok" : "bad" });
  for (const m of members) {
    const net = names.network(m.platform);
    for (const t of m.targets) {
      const name = `${net}, ${names.account(t.social_account_id)}`;
      if (t.status === "published" && t.published_at) out.push({ at: t.published_at, text: `Published on ${name}`, tone: "ok" });
      if (t.status === "deleted") out.push({ at: m.updated_at, text: `Taken down from ${name}`, tone: "info" });
      if (t.status === "failed") out.push({ at: m.updated_at, text: `Failed on ${name}${t.retried ? " after an automatic retry" : ""}`, tone: "bad" });
      if (t.retry_at) out.push({ at: t.retry_at, text: `Automatic retry on ${name}`, tone: "info", planned: true });
    }
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
