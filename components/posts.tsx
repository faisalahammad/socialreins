"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { TeamLink as Link, useTeamPath } from "@/components/team-link";
import { MediaWarningBadge } from "@/components/media-warnings";
import type { Failure } from "@/lib/auth";
import { listConnections } from "@/lib/connections";
import { partLabel } from "@/lib/lists";
import {
  approvalName,
  approvalState,
  decidePost,
  editInput,
  filterQuery,
  isPlatform,
  listPosts,
  matchesFilters,
  monthRange,
  monthWeeks,
  inZone,
  isTrialReel,
  moveToZoneDay,
  NOTE_MAX,
  parseFilters,
  postDay,
  postRef,
  repeatSummary,
  rows,
  sameDay,
  toZoneInput,
  updatePost,
  type Platform,
  type Post,
  type PostFilters,
  type PostStatus,
} from "@/lib/posts";
import { listSets, type SocialSet } from "@/lib/sets";
import { loadZones, setZones, zoneFor, zoneOf, zoneTag, browserZone } from "@/lib/queue";
import { PlatformIcon, platformName, platformOf } from "@/components/platform-icons";
import { manages } from "@/lib/teams";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { useCurrentSet, useSession } from "@/components/app-shell";
import { useShortcutGroups, useShortcuts } from "@/components/shortcuts";
import { listGroup, shortcutKeyLabel, typing as inABox } from "@/lib/shortcuts";
import { EmptyState, Icon, LoadFailed, Skeleton, SkeletonRows } from "@/components/ui";
import { Tip } from "@/components/tip";
import { postTotals, statWords } from "@/lib/analytics";
import { BulkLabels, LabelChips, LabelDots, useLabels } from "@/components/labels";
import { labelsOf, unionLabels } from "@/lib/labels";

export const postMessages: Partial<Record<Failure, ReactNode>> = {
  too_long:
    "The post is too long: at most 300 characters (and 3000 bytes) on Bluesky, 500 on Threads, 3000 on LinkedIn, 2200 on Instagram, 280 on X (a link counts as 23, an emoji as 2), 2200 on TikTok, 800 on Pinterest, 4096 on Telegram. On YouTube the first line is the title, at most 100 characters, and the rest the description, at most 5000 bytes.",
  too_many_images: "Too many images: at most 4 on Bluesky and X, 20 on Threads, Instagram and LinkedIn (or one PDF), 10 on Facebook, one video on YouTube, one video or 35 photos on TikTok, 5 images or one video on Pinterest, 10 photos and videos on Telegram.",
  media_required: "Instagram and Pinterest need at least one image or video, and YouTube and TikTok need a video (TikTok also takes photos).",
  invalid_text: "YouTube doesn't allow < or > in a title or description.",
  thread_not_supported: "LinkedIn, Facebook, Instagram, YouTube, TikTok, Pinterest and Telegram can't post threads.",
  invalid_labels: "A label on this post is gone or is not the team's. Reload the page and pick the labels again.",
  invalid_utm: "The link tags aren't valid: use letters and digits in the campaign.",
  first_comment_not_supported: "Only Facebook, Instagram, LinkedIn and YouTube can post a first comment.",
  first_comment_too_long: "The first comment is too long: at most 8000 characters on Facebook, 2200 on Instagram, 1250 on LinkedIn, 10000 on YouTube.",
  cover_not_supported: "Only Instagram, Facebook and YouTube take a cover image. TikTok can only pick a frame of the video.",
  invalid_cover: "The cover image needs a public https link.",
  cover_needs_one_video: "A cover image goes with exactly one video: add one link to the video.",
  trial_reel_needs_one_video: "A trial reel is an Instagram Reel: the post needs exactly one video. Turn Trial reel off or use one video.",
  trial_reel_unavailable: "Trial reels aren't available yet. Post it as a normal Reel.",
  media_type_not_supported: "A media file is a type this platform doesn't take. Bluesky and X take JPEG, PNG, WebP or GIF images or an MP4 or MOV video, Instagram JPEG, PNG or WebP images or videos, TikTok a video or JPEG, PNG or WebP photos, Pinterest JPEG, PNG or WebP images or one video, Telegram JPEG, PNG or WebP images or MP4 videos, YouTube one MP4 or MOV video, and only LinkedIn takes a PDF.",
  mixed_media: "A video goes on its own on Bluesky, Facebook, LinkedIn, X, TikTok and Pinterest (a PDF on LinkedIn and a GIF on X too): post it without the other images.",
  media_source_unreadable: "A video from Google Drive can't be read now. Check that it is an MP4 or MOV and that the team's Google Drive is still connected (Team, Google Drive), then pick the video again.",
  media_too_large: "A media file is too large: up to 100 MB, or a video up to 1 GB, and less on some networks.",
  invalid_cover_type: "The cover image must be a JPEG or PNG (Instagram also takes WebP).",
  alt_text_too_long: "An image's alt text is too long: at most 1000 characters.",
  invalid_alt_text: "An image's alt text has a character that is not allowed. Use plain text.",
  cover_too_large: "The cover image is too large: at most 8 MB on Instagram, 10 MB on Facebook, 2 MB on YouTube.",
  tiktok_privacy_not_offered: "TikTok doesn't offer that visibility to this account now. Pick one of the choices shown and save again.",
  tiktok_privacy_required: "Choose who can see the TikTok post.",
  invalid_tiktok_privacy: "That TikTok visibility isn't one TikTok knows.",
  invalid_tiktok_disclosure: "Turn on the content disclosure before choosing Your brand or Branded content.",
  tiktok_disclosure_incomplete: "You need to indicate if your content promotes yourself, a third party, or both.",
  tiktok_branded_content_private: "Branded content visibility cannot be set to private.",
  tiktok_not_supported: "Only a TikTok post takes TikTok settings.",
  pinterest_not_supported: "Only a Pinterest post takes Pinterest settings.",
  invalid_pinterest_board: "That isn't a Pinterest board id. Pick one of the account's boards.",
  pinterest_title_too_long: "A pin's title can have at most 100 characters.",
  invalid_pinterest_link: "The link must be a web address starting with http:// or https://, at most 2048 characters.",
  pinterest_board_required: "Choose a board for the pin, or set a default board for the Pinterest account under Accounts.",
  invalid_board: "That board isn't one of this Pinterest account's boards.",
  pinterest_failed: "Pinterest could not be reached. Try again in a moment.",
  reconnect_required: "The network refused the account's access. Reconnect it under Connections.",
  tiktok_failed: "TikTok could not be reached. Try again in a moment.",
  invalid_override: "A customized platform isn't one the post goes to.",
  no_accounts: "This set has no connected account to post to.",
  too_many_parts: "A thread can have at most 25 follow-up posts.",
  invalid_media: "Images must be public https links to JPEG, PNG, WebP or GIF files, or Google Drive or Dropbox share links. LinkedIn also takes one PDF.",
  empty_post: "Write something or add an image first. YouTube also needs a title: the first line.",
  invalid_set: "That set no longer exists. Pick another one.",
  invalid_with_post: "The post this version belongs to can't change any more, or was deleted. Start a new post instead.",
  platform_in_group: "That post already has a version for this platform. Open it to change it.",
  invalid_accounts: "Pick at least one account of each platform in this set; an account you picked may have left the set.",
  invalid_upload: "An uploaded file is no longer kept, or belongs to another team. Upload it again.",
  too_many_uploads: "Your team keeps too many uploads (200 files). An upload clears a day after it was made, once every post that names it has gone out.",
  storage_limit: "This team's upload storage is full. An admin can raise it, or add a link in the Library instead.",
  upload_interrupted: "The upload stopped before the whole file arrived. Try again.",
  uploads_in_progress: "Your team has 3 uploads running already. Wait for one to finish, then try again.",
  unsupported_platform: "That platform can't publish yet.",
  too_many_posts: "This team has 2000 drafts, scheduled or failed posts, the most allowed. Delete some first. Published posts do not count.",
  not_editable: "This post is publishing or already went out, so it can't change. Reload to see it.",
  not_deletable: "A post that is publishing, or failed with something still on a network, can't be deleted.",
  publish_quota: "The team reached its limit of 100 published posts today. Schedule this one for tomorrow.",
  rate_limited: "Too many publish or take down actions. Wait a minute, then try again.",
  not_found: "This post no longer exists.",
  queue_empty: "This set's queue has no times yet. Add some under Calendar, Time slots, or pick a time to schedule.",
  queue_with_scheduled_at: "A post goes in the queue or at a time you pick, not both.",
  queue_not_supported: "A saved post can't move to the queue. Pick a time to schedule it.",
  approval_required: "This team's posts need an owner or admin to approve them before they go out. Schedule the post to ask for approval.",
  not_awaiting_approval: "This post is no longer waiting for approval. Reload to see it.",
  not_scheduled: "Only a scheduled post can repeat. Schedule it first.",
  repeat_not_supported: "TikTok posts can't repeat: TikTok needs a person to confirm each post.",
  invalid_repeat: "That repeat isn't valid. Repeat every 1 to 12 days, weeks or months, and end it never, after 1 to 100 more posts or on a date after the post's own.",
  publish_in_progress: "This post is still going out. Wait for it to finish, then try again.",
  nothing_to_retry: "Nothing is left to retry. Reload to see the post as it is now.",
  outcome_unknown: "Every failure here may already have posted. Check the accounts on the networks first, and use Duplicate if a post is missing.",
  refreshed_recently: "The stats were refreshed less than a minute ago. Wait a minute, then try again.",
  too_many_repeats: "Too many repeating posts. Turn the repeat off on another post first.",
};

// The words of a post's real timeline (GET /v1/posts/{id}/events), one short label per kind
// brain logs. A kind brain adds later falls back to "Updated", so an old page still reads.
export const postEventMessages: Record<string, string> = {
  target_claimed: "Picked up to publish",
  attempt_started: "Sending started",
  published: "Published",
  failed: "Failed",
  retry_scheduled: "Automatic retry scheduled",
  late_to_draft: "More than an hour late, so it went back to draft",
  taken_down: "Taken down",
  comment_posted: "First comment posted",
  comment_failed: "First comment failed",
  cover_set: "Cover image set",
  cover_failed: "Cover image not set",
};

// One line of a post's real timeline: its label, the account it was about (`on`), and the detail
// that helps (a reason, an attempt's number, a retry's time in the set's zone).
export function eventText(kind: string, detail: string | null, on?: string, when?: (iso: string) => string): string {
  const at = on ? ` on ${on}` : "";
  const why = detail ? `: ${detail}` : "";
  switch (kind) {
    case "target_claimed":
      return `Picked up to publish${at}`;
    case "attempt_started":
      return `Sending started${at}${detail ? `, attempt ${detail}` : ""}`;
    case "published":
      return `Published${at}`;
    case "failed":
      return `Failed${at}${why}`;
    case "retry_scheduled":
      return `Automatic retry${at}${detail ? ` for ${when ? when(detail) : detail}` : ""}`;
    case "late_to_draft":
      return postEventMessages.late_to_draft!;
    case "taken_down":
      return `Taken down from${on ? ` ${on}` : " the network"}`;
    case "comment_posted":
      return `First comment posted${at}`;
    case "comment_failed":
      return `First comment failed${at}${why}`;
    case "cover_set":
      return `Cover image set${at}`;
    case "cover_failed":
      return `Cover image not set${at}${why}`;
    default:
      return postEventMessages[kind] ?? "Updated";
  }
}

export const statusName: Record<PostStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  queued: "Publishing",
  published: "Published",
  failed: "Failed",
  deleted: "Taken down",
};

// A post's time of day in the zone of its set, tagged with the zone ("GMT+6") when that is not the browser's.
// `block` puts the tag on its own line, for a column.
function Stamp({ post, block }: { post: Post; block?: boolean }) {
  const d = postDay(post)!;
  const zone = zoneFor(post.social_set_id);
  const text = d.toLocaleTimeString(undefined, { timeStyle: "short", timeZone: zone });
  const tag = zoneTag(zone, d);
  return (
    <span title={`${text} in ${zone.replaceAll("_", " ")}`} className="tabular-nums">
      {text}
      {tag && <span className={`${block ? "block" : "ml-1"} text-[0.65rem] leading-3`}>{tag}</span>}
    </span>
  );
}

// The calendar's one rule for days: a post sits on, and moves between, days of its own set's time zone
// (its queue zone), and the grid's dates (today, the month) are those of the set picked in the top bar,
// or the browser's for all sets. `at` gives a post's wall time there as a local Date for the date maths.
const at = (p: Post) => {
  const d = postDay(p);
  return d && inZone(d, setZones.get(p.social_set_id));
};
export const snippet = (p: Post) => (p.body.trim() ? p.body.trim().slice(0, 60) + (p.body.trim().length > 60 ? "..." : "") : "(images only)");
const bluesky = platformOf("bluesky")!;
const legend: PostStatus[] = ["scheduled", "queued", "published", "failed", "deleted"];

export function StatusBadge({ status }: { status: PostStatus }) {
  return (
    <span className="badge tone" data-status={status}>
      {statusName[status]}
    </span>
  );
}

// "Needs approval" or "Changes requested"; nothing for a post with neither.
export function ApprovalBadge({ post }: { post: Post }) {
  const a = approvalState(post);
  return a && (
    <span className="badge tone" data-approval={a}>
      {approvalName[a]}
    </span>
  );
}
// "Repeats" on a post that goes out again, with the rule in plain words as its title.
export function RepeatBadge({ post }: { post: Post }) {
  return post.repeat ? (
    <span className="badge tone" title={repeatSummary(post.repeat)}>
      <Icon name="repeat" className="size-3" />
      Repeats
      <span className="sr-only">: {repeatSummary(post.repeat)}</span>
    </span>
  ) : null;
}
// "Trial reel" on a post whose Instagram version is shown first only to non-followers.
export function TrialBadge({ posts }: { posts: Post[] }) {
  return isTrialReel(posts) ? (
    <span className="badge tone" title="Instagram trial reel: shown first only to people who don't follow the account">
      Trial reel
    </span>
  ) : null;
}
// A post's status for screen readers, with its approval state: "Scheduled, needs approval".
const stateName = (p: Post) => statusName[p.status] + (approvalState(p) ? `, ${approvalName[approvalState(p)!].toLowerCase()}` : "");

// "Request changes": an optional note for the author, sent with the rejection.
export function ChangesDialog({ posts, onClose, onSend }: { posts: Post[]; onClose: () => void; onSend: (posts: Post[], note: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [note, setNote] = useState("");
  useEffect(() => ref.current?.showModal(), []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    ref.current?.close();
    onSend(posts, note);
  };
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} className="m-auto w-[min(26rem,calc(100vw-1rem))] rounded-lg bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/20">
      <form onSubmit={submit} className="grid gap-3 p-4">
        <h3 id={id} className="text-sm font-bold">
          Request changes: {snippet(posts[0]!)}
        </h3>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-note`} className="label">
            Note for the author (optional)
          </label>
          <textarea id={`${id}-note`} className="field min-h-24" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-hint`} />
          <p id={`${id}-hint`} className="hint">
            The post is not published{posts.length > 1 ? ` on any of its ${posts.length} networks` : ""} until the author edits it and it is approved.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm">
            Request changes
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => ref.current?.close()}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}

// Shown when the team has no account brain publishes to, since posts go to the accounts of their set.
export function AccountNote() {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    listConnections().then((r) => setMissing(Array.isArray(r) && !r.some((c) => isPlatform(c.provider))));
  }, []);
  if (!missing) return null;
  return (
    <div className="card flex flex-wrap items-center gap-4 border-signal/40 p-5">
      <span className="grid size-11 place-items-center rounded-xl bg-[#1185FE]/10" style={{ color: bluesky.color }}>
        <PlatformIcon platform={bluesky} className="size-6" />
      </span>
      <p className="min-w-0 flex-1 basis-60">
        <strong className="block">Connect an account first</strong>
        <span className="text-ink-soft">No social account is connected to this team yet, so posts have nowhere to go.</span>
      </p>
      <Link href="/connections" className="btn btn-primary">
        Connect an account
      </Link>
    </div>
  );
}

// A platform's icon, named for screen readers, or beside its name with `named`.
export function PlatformMark({ platform, className = "size-3.5", named }: { platform: string; className?: string; named?: boolean }) {
  const p = platformOf(platform);
  return (
    <>
      <span className="inline-flex shrink-0 align-[-0.15em]" style={{ color: p?.color }} title={named ? undefined : platformName(platform)}>
        {p && <PlatformIcon platform={p} className={className} />}
      </span>
      {named ? <span className="font-bold">{platformName(platform)}</span> : <span className="sr-only">{platformName(platform)}: </span>}
    </>
  );
}

// The versions of one post on a day's line: the same status and time, so both show once.
const chips = (posts: Post[]) => rows(posts, (p) => `${p.status} ${approvalState(p)} ${p.social_set_id} ${Math.floor((postDay(p)?.getTime() ?? 0) / 60_000)}`);

function PostChip({ posts }: { posts: Post[] }) {
  const p = posts[0]!;
  const remote = posts.flatMap((v) => v.targets.filter((t) => t.remote_url && t.status === "published").map((t) => ({ ...t, platform: v.platform })));
  return (
    <li className="flex min-w-0 items-center rounded text-xs hover:bg-ink/[0.045]">
      <span aria-hidden="true" className="dot ml-1.5 shrink-0" data-status={p.status} data-approval={approvalState(p) ?? undefined} />
      <Link href={`/posts/${postRef(p)}`} className="min-w-0 flex-1 truncate px-1.5 py-1 hover:underline">
        {p.lists.length > 0 && <span className="block truncate font-bold">{p.lists.map(partLabel).join(", ")}</span>}
        {posts.map((v) => (
          <PlatformMark key={v.id} platform={v.platform} />
        ))}{" "}
        <span className="text-ink-soft"><Stamp post={p} /></span> {snippet(p)}
      </Link>
      <LabelDots labels={unionLabels(posts)} />
      <span className="sr-only">{stateName(p)}</span>
      {remote.map((t) => (
        <a
          key={t.id}
          href={t.remote_url!}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View on ${platformName(t.platform)}`}
          className="shrink-0 rounded-md p-1 hover:bg-ink/10"
        >
          <Icon name="external" className="size-3.5" />
        </a>
      ))}
    </li>
  );
}

// Only a scheduled post has a time that can change; brain refuses an edit once it is publishing or out.
const movable = (posts: Post[]) => posts.every((p) => p.status === "scheduled" && p.scheduled_at);

// A post in a calendar cell: time and networks on the first line, the text on the second; the "+N more" list has the links out.
// A scheduled one drags to another day, or moves with its "Move to..." button.
function GridChip({ posts, onDrag, onMove }: { posts: Post[]; onDrag: (posts: Post[] | null) => void; onMove: (posts: Post[]) => void }) {
  const p = posts[0]!;
  const can = movable(posts);
  return (
    <li
      className={`group relative min-w-0 rounded text-xs hover:bg-ink/[0.045] ${can ? "cursor-grab" : ""}`}
      draggable={can || undefined}
      data-movable={can || undefined}
      onDragStart={(e) => {
        if (!can) return;
        e.dataTransfer.setData("text/plain", p.id);
        e.dataTransfer.effectAllowed = "move";
        onDrag(posts);
      }}
      onDragEnd={() => onDrag(null)}
    >
      {can && (
        <button
          type="button"
          aria-label={`Move to... ${snippet(p)}`}
          title="Move to..."
          onClick={() => onMove(posts)}
          className="absolute right-0.5 top-0.5 z-10 rounded bg-paper p-0.5 text-ink-soft opacity-0 shadow-sm hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Icon name="clock" className="size-3" />
        </button>
      )}
      <Link href={`/posts/${postRef(p)}`} className="grid min-w-0 px-1.5 py-0.5 leading-4 hover:underline">
        <span className="flex min-w-0 items-center gap-1 whitespace-nowrap text-ink-soft">
          <span aria-hidden="true" className="dot shrink-0" data-status={p.status} data-approval={approvalState(p) ?? undefined} />
          <span className="sr-only">{stateName(p)}: </span>
          <Stamp post={p} />
          {posts.map((v) => (
            <PlatformMark key={v.id} platform={v.platform} className="size-3" />
          ))}
          {p.repeat && (
            <span title={repeatSummary(p.repeat)} data-repeat>
              <Icon name="repeat" className="size-3" />
              <span className="sr-only">{repeatSummary(p.repeat)}</span>
            </span>
          )}
          {p.lists.length > 0 && <span className="min-w-0 truncate font-bold text-ink">{p.lists.map(partLabel).join(", ")}</span>}
          <LabelDots labels={unionLabels(posts)} />
        </span>
        <span className="truncate">{p.body.trim().slice(0, 200) || "(images only)"}</span>
      </Link>
    </li>
  );
}

// "+N more" in a calendar cell: a dialog next to the button with every post of the day as a full row.
function DayMore({ day, list, hidden, onMove }: { day: Date; list: Post[][]; hidden: number; onMove: (posts: Post[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const date = day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const open = (e: MouseEvent<HTMLButtonElement>) => {
    const d = ref.current!;
    d.showModal();
    const b = e.currentTarget.getBoundingClientRect();
    const { width, height } = d.getBoundingClientRect();
    // Beside the day, so its three chips stay in view; under or over the button when neither side has room.
    const cell = e.currentTarget.closest("td")?.getBoundingClientRect();
    const side = cell && (cell.right + 4 + width <= innerWidth - 8 ? cell.right + 4 : cell.left - width - 4 >= 8 ? cell.left - width - 4 : null);
    d.style.left = `${side ?? Math.max(8, Math.min(b.left, innerWidth - width - 8))}px`;
    d.style.top = `${side != null ? Math.max(8, Math.min(cell!.top, innerHeight - height - 8)) : b.bottom + height + 12 < innerHeight ? b.bottom + 4 : Math.max(8, b.top - height - 4)}px`;
  };
  return (
    <>
      <button
        type="button"
        aria-label={`Show all ${list.length} posts on ${date}`}
        aria-haspopup="dialog"
        onClick={open}
        className="rounded px-1.5 text-left text-xs font-bold leading-5 text-ink-soft hover:bg-ink/[0.045] hover:text-ink"
      >
        +{hidden} more
      </button>
      <dialog
        ref={ref}
        aria-labelledby={id}
        onClick={(e) => e.target === ref.current && ref.current.close()}
        className="fixed m-0 max-h-[calc(100vh-1rem)] w-[min(30rem,calc(100vw-1rem))] overflow-auto rounded-lg bg-paper p-0 text-ink shadow-2xl backdrop:bg-transparent"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] bg-[var(--side)] py-1.5 pl-3 pr-1.5 sm:pl-4">
          <h3 id={id} className="text-xs font-bold">
            {date} <span className="font-normal text-ink-soft">{list.length} posts</span>
          </h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <ul className="divide-y divide-[var(--line-soft)]">
          {list.map((v) => (
            <PostRow key={v[0]!.id} posts={v} onMove={movable(v) ? onMove : undefined} />
          ))}
        </ul>
      </dialog>
    </>
  );
}

// "Move to...": a date picker that moves the posts to that day at the same time, the keyboard way to drag a chip.
function MoveDialog({ posts, onClose, onMove }: { posts: Post[]; onClose: () => void; onMove: (posts: Post[], day: Date) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const when = postDay(posts[0]!)!;
  const setId = posts[0]!.social_set_id;
  // The post keeps its time of day in its set's time zone, and the dates are that zone's days, as `move` reads them.
  const [zone, setZone] = useState<string | null>(setZones.get(setId) ?? null);
  const [value, setValue] = useState(zone ? toZoneInput(when.toISOString(), zone).slice(0, 10) : "");
  const day = value ? new Date(`${value}T00:00`) : null;
  const ok = day !== null && zone !== null && moveToZoneDay(when, day, zone) !== null;
  useEffect(() => ref.current?.showModal(), []);
  const iso = when.toISOString();
  useEffect(() => {
    if (zone) return;
    let live = true;
    zoneOf(setId).then((z) => {
      if (!live) return;
      setZone(z);
      setValue((v) => v || toZoneInput(iso, z).slice(0, 10));
    });
    return () => {
      live = false;
    };
  }, [setId, zone, iso]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    ref.current?.close();
    onMove(posts, day);
  };
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} className="m-auto w-[min(22rem,calc(100vw-1rem))] rounded-lg bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/20">
      <form onSubmit={submit} className="grid gap-3 p-4">
        <h3 id={id} className="text-sm font-bold">
          Move {snippet(posts[0]!)}
        </h3>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-date`} className="label">
            New date
          </label>
          <input
            id={`${id}-date`}
            type="date"
            className="field"
            required
            min={toZoneInput(new Date().toISOString(), zoneFor(setId)).slice(0, 10)}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className="hint">
            {zone === null ? "Loading time zone..." : `It keeps its time, ${when.toLocaleTimeString(undefined, { timeStyle: "short", timeZone: zone })} in ${zone}${posts.length > 1 ? `, on all ${posts.length} networks` : ""}.`}
          </p>
          {value && zone !== null && !ok && <p className="waitlist-error">That is in the past. Pick a later day.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={!ok}>
            Move
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => ref.current?.close()}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}

// The month's days that have posts, in order, for screens too narrow for the grid. This month starts at today, its earlier days folded.
function MonthList({ posts, y, m, title, now }: { posts: Post[]; y: number; m: number; title: string; now: Date }) {
  const days = new Map<number, Post[]>();
  for (const p of posts.filter(postDay).sort((a, b) => postDay(a)!.getTime() - postDay(b)!.getTime())) {
    const d = at(p)!;
    if (d.getFullYear() === y && d.getMonth() === m) days.set(d.getDate(), [...(days.get(d.getDate()) ?? []), p]);
  }
  if (days.size === 0) return <EmptyState title={`Nothing scheduled or published in ${title}.`} />;
  const thisMonth = now.getFullYear() === y && now.getMonth() === m;
  const earlier = thisMonth ? [...days].filter(([d]) => d < now.getDate()) : [];
  const upcoming = [...days].slice(earlier.length);
  const dayList = (label: string, entries: [number, Post[]][], className: string) => (
    <ol aria-label={label} className={`divide-y divide-ink/10 ${className}`}>
      {entries.map(([date, list]) => (
        <li key={date} aria-current={thisMonth && date === now.getDate() ? "date" : undefined} className="grid gap-2 p-3">
          <p className="text-xs font-bold text-ink-soft">
            {thisMonth && date === now.getDate() && <span className="text-signal-deep">Today, </span>}
            {new Date(y, m, date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <ul className="grid gap-1">
            {chips(list).map((v) => (
              <PostChip key={v[0]!.id} posts={v} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
  return (
    <div className="enter grid gap-4">
      {upcoming.length > 0 && dayList(`Posts in ${title}`, upcoming, "card")}
      {earlier.length > 0 && (
        <EarlierDays posts={earlier.reduce((n, [, l]) => n + chips(l).length, 0)} open={upcoming.length === 0}>
          {dayList(`Earlier posts in ${title}`, earlier, "border-t border-[var(--line-soft)]")}
        </EarlierDays>
      )}
    </div>
  );
}

// This month's days before today, folded under one line.
function EarlierDays({ posts, open, children }: { posts: number; open?: boolean; children: ReactNode }) {
  return (
    <details className="card group overflow-hidden" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-bold sm:px-4 [&::-webkit-details-marker]:hidden">
        <Icon name="right" className="size-4 transition-transform group-open:rotate-90" />
        Earlier this month ({posts === 1 ? "1 post" : `${posts} posts`})
      </summary>
      {children}
    </details>
  );
}

// Says which time zone the days and times are in: the one zone, or each post's own when its sets differ.
function ZoneNote({ setId, sets, posts }: { setId: string; sets: SocialSet[] | Failure | null; posts: Post[] }) {
  const name = (id: string) => (Array.isArray(sets) ? sets.find((s) => s.id === id)?.name : undefined) ?? "its set";
  // The default set is every set, so its posts speak for themselves.
  const one = Array.isArray(sets) && sets.some((s) => s.id === setId && !s.is_default);
  const byZone = new Map<string, string[]>();
  for (const id of one ? [setId] : [...new Set(posts.map((p) => p.social_set_id))]) byZone.set(zoneFor(id), [...(byZone.get(zoneFor(id)) ?? []), name(id)]);
  const pretty = (z: string) => z.replaceAll("_", " ");
  if (byZone.size > 1)
    return (
      <p className="flex items-center gap-1 text-sm text-ink-soft" data-zone-note>
        Times in each set&apos;s own zone
        <Tip label="time zones">
          <p>
            Your sets use different time zones, so each post shows the day and time of its own set&apos;s zone: {[...byZone].map(([z, n]) => `${pretty(z)} (${n.join(", ")})`).join(", ")}. A time in a zone other than your browser&apos;s ({pretty(browserZone())}) carries its zone.
          </p>
        </Tip>
      </p>
    );
  const zone = [...byZone.keys()][0] ?? browserZone();
  return (
    <p className="flex items-center gap-1 text-sm text-ink-soft" data-zone-note>
      Times in {pretty(zone)}
      <Tip label="time zones">
        <p>
          Days and times are in {pretty(zone)}
          {one ? `, the time zone of ${name(setId)}` : zone === browserZone() ? ", your browser's zone" : ""}. Change a set&apos;s zone on the{" "}
          <Link href="/calendar/slots" className="underline">
            Time slots
          </Link>{" "}
          tab.
        </p>
      </Tip>
    </p>
  );
}

// The Posts list's choices, in the order the chips show them.
const statusChips: PostStatus[] = ["scheduled", "queued", "published", "failed", "deleted", "draft"];
const noFilters: PostFilters = { q: "", status: "all", network: "all", approval: "all", label: "all" };
// What an owner or admin can do with a row that waits for approval.
// Picking rows to label several at once: which are picked, by their first post's id.
type Picks = { has: (id: string) => boolean; toggle: (id: string) => void };
type Review = { busy: boolean; approve: (posts: Post[]) => void; reject: (posts: Post[]) => void };
const failText = (posts: Post[]) => posts.map((p) => p.error ?? p.targets.find((t) => t.error)?.error).find(Boolean);

// One line of the Posts list: time, networks, text and status; the whole line opens the post.
function PostRow({ posts, onMove, review, picks }: { posts: Post[]; onMove?: (posts: Post[]) => void; review?: Review; picks?: Picks }) {
  const p = posts[0]!;
  const approval = approvalState(p);
  const remote = posts.flatMap((v) => v.targets.filter((t) => t.remote_url && t.status === "published").map((t) => ({ ...t, platform: v.platform })));
  const error = p.status === "failed" ? failText(posts) : undefined;
  // The earliest retry still waiting, else whether one has run.
  const retryAt = posts.flatMap((v) => v.targets.flatMap((t) => (t.retry_at ? [new Date(t.retry_at)] : []))).sort((a, b) => +a - +b)[0];
  const retried = !retryAt && posts.some((v) => v.targets.some((t) => t.retried));
  // A published row's likes and comments over all its networks, once brain has read any.
  const totals = p.status === "published" ? postTotals(posts) : null;
  const stats = totals && statWords(totals, ["likes", "comments"]);
  return (
    <li className="relative flex flex-wrap items-start gap-x-3 gap-y-0.5 px-3 py-2.5 hover:bg-ink/[0.03] sm:items-center sm:px-4">
      {picks && <input type="checkbox" className="relative z-10 size-5 shrink-0 accent-[var(--color-signal-deep)]" aria-label={`Pick ${snippet(p)}`} checked={picks.has(p.id)} onChange={() => picks.toggle(p.id)} />}
      <Link data-nav href={`/posts/${postRef(p)}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm after:absolute after:inset-0 sm:flex-nowrap">
        <span className="w-[4.5rem] shrink-0 text-ink-soft">
          <Stamp post={p} block />
        </span>
        <span className="flex min-w-9 shrink-0 items-center gap-1">
          {posts.map((v) => (
            <PlatformMark key={v.id} platform={v.platform} className="size-4" />
          ))}
        </span>
        <span className="min-w-0 basis-full truncate sm:flex-1 sm:basis-auto">
          {p.lists.length > 0 && <span className="font-bold">{p.lists.map(partLabel).join(", ")}: </span>}
          {p.body.trim().slice(0, 200) || "(images only)"}
        </span>
      </Link>
      <LabelChips labels={unionLabels(posts)} />
      {stats && (
        <span className="text-xs text-ink-soft tabular-nums" data-row-stats>
          {stats}
        </span>
      )}
      <StatusBadge status={p.status} />
      <ApprovalBadge post={p} />
      <RepeatBadge post={p} />
      <TrialBadge posts={posts} />
      <MediaWarningBadge posts={posts} />
      {retryAt && (
        <span className="text-xs text-ink-soft" title="Sending again once by itself, after an error that posted nothing">
          Retrying at {retryAt.toLocaleTimeString(undefined, { timeStyle: "short", timeZone: zoneFor(p.social_set_id) })}
        </span>
      )}
      {retried && (
        <span className="text-xs text-ink-soft" title="Sent again once by itself, after an error that posted nothing">
          Retried once
        </span>
      )}
      {review && approval === "pending" && (
        <>
          <button type="button" className="btn btn-primary btn-sm relative z-10" disabled={review.busy} aria-label={`Approve ${snippet(p)}`} onClick={() => review.approve(posts)}>
            Approve
          </button>
          <button type="button" className="btn btn-quiet btn-sm relative z-10" disabled={review.busy} aria-label={`Request changes: ${snippet(p)}`} onClick={() => review.reject(posts)}>
            Request changes
          </button>
        </>
      )}
      {onMove && (
        <button type="button" className="btn btn-quiet btn-sm relative z-10" aria-label={`Move to... ${snippet(p)}`} onClick={() => onMove(posts)}>
          <Icon name="clock" className="size-3.5" />
          Move to...
        </button>
      )}
      <Link
        href={`/posts/new?from=${postRef(p)}`}
        aria-label={`Duplicate ${snippet(p)}`}
        title="Duplicate"
        className="relative z-10 shrink-0 rounded-md p-1 text-ink-soft hover:bg-ink/10 hover:text-ink"
      >
        <Icon name="copy" className="size-3.5" />
      </Link>
      {remote.map((t) => (
        <a
          key={t.id}
          href={t.remote_url!}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View on ${platformName(t.platform)}`}
          className="relative z-10 shrink-0 rounded-md p-1 text-ink-soft hover:bg-ink/10 hover:text-ink"
        >
          <Icon name="external" className="size-3.5" />
        </a>
      ))}
      {error && (
        <p className="basis-full truncate text-xs sm:pl-[5.25rem] text-signal-deep" title={error}>
          {error}
        </p>
      )}
      {approval === "rejected" && p.approval_note && (
        <p className="basis-full truncate text-xs sm:pl-[5.25rem] text-signal-deep" title={p.approval_note}>
          {p.approval_note}
        </p>
      )}
    </li>
  );
}

function DayGroup({ date, list, today, review, picks }: { date: Date; list: Post[][]; today: boolean; review?: Review; picks?: Picks }) {
  return (
    <li aria-current={today ? "date" : undefined}>
      <h3 className={`flex items-baseline gap-2 border-b border-[var(--line-soft)] bg-[var(--side)] px-3 py-1.5 text-xs sm:px-4 ${today ? "text-ink" : "text-ink-soft"}`}>
        {today && <span className="font-bold text-signal-deep">Today</span>}
        <span className="font-bold">{date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</span>
        <span className="ml-auto tabular-nums">{list.length === 1 ? "1 post" : `${list.length} posts`}</span>
      </h3>
      <ul className="divide-y divide-[var(--line-soft)]">
        {list.map((v) => (
          <PostRow key={v[0]!.id} posts={v} review={review} picks={picks} />
        ))}
      </ul>
    </li>
  );
}

// A row of toggle chips; `counts` is filled once the posts are in.
function Chips<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: { id: T; name: ReactNode; count?: number }[]; onPick: (v: T) => void }) {
  return (
    <ul aria-label={label} className="flex gap-1.5 max-sm:overflow-x-auto max-sm:px-0.5 sm:flex-wrap">
      {options.map((o) => (
        <li key={o.id} className="shrink-0">
          <button
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onPick(o.id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-bold ${
              value === o.id ? "border-ink bg-ink text-paper" : "border-ink/15 text-ink-soft hover:border-ink hover:text-ink"
            }`}
          >
            {o.name}
            {o.count !== undefined && <span className={`tabular-nums ${value === o.id ? "opacity-75" : "font-normal"}`}>{o.count}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

// The month's posts by day under the filters: from today on first, earlier days of the current month folded.
function PostList({ rows: all, y, m, title, filters, onClear, review, picks, now }: { rows: Post[][]; y: number; m: number; title: string; filters: PostFilters; onClear: () => void; review?: Review; picks?: Picks; now: Date }) {
  const days = new Map<number, Post[][]>();
  for (const r of all.filter((r) => matchesFilters(r, filters))) {
    const d = at(r[0]!)!;
    days.set(d.getDate(), [...(days.get(d.getDate()) ?? []), r]);
  }
  if (all.length === 0)
    return (
      <EmptyState
        title={`Nothing scheduled or published in ${title}.`}
        action={
          <Link href="/posts/new" className="btn btn-primary btn-sm">
            Write a post
          </Link>
        }
      />
    );
  if (days.size === 0)
    return (
      <div className="card grid justify-items-start gap-3 p-5">
        <p className="text-ink-soft">
          {filters.status === "draft" ? "Drafts have no day, so they are listed under Drafts." : `No posts in ${title} match these filters.`}
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClear}>
          Clear filters
        </button>
      </div>
    );
  const thisMonth = now.getFullYear() === y && now.getMonth() === m;
  const entries = [...days].sort(([a], [b]) => a - b);
  const earlier = thisMonth ? entries.filter(([d]) => d < now.getDate()) : [];
  const upcoming = thisMonth ? entries.filter(([d]) => d >= now.getDate()) : entries;
  const group = ([d, list]: [number, Post[][]]) => <DayGroup key={d} date={new Date(y, m, d)} list={list} today={thisMonth && d === now.getDate()} review={review} picks={picks} />;
  const count = earlier.reduce((n, [, l]) => n + l.length, 0);
  return (
    <div className="enter grid gap-4">
      {upcoming.length > 0 ? (
        <ol aria-label={`Posts in ${title}`} className="card overflow-hidden">
          {upcoming.map(group)}
        </ol>
      ) : (
        <p className="card p-5 text-ink-soft">Nothing else planned in {title}.</p>
      )}
      {earlier.length > 0 && (
        <EarlierDays posts={count}>
          <ol aria-label={`Earlier posts in ${title}`} className="border-t border-[var(--line-soft)]">
            {earlier.map(group)}
          </ol>
        </EarlierDays>
      )}
    </div>
  );
}

// /posts lists the month's posts by day with the drafts below; /calendar shows the month as a grid (a list of days on narrow screens).
export function Posts({ view }: { view: "list" | "calendar" }) {
  // The set picked in the top bar filters the calendar and drafts, and its zone dates the grid.
  const [setId] = useCurrentSet();
  const { keys } = useShortcuts();
  const todayKey = keys["calendar-today"];
  const now = inZone(new Date(), setId ? setZones.get(setId) : undefined);
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sets, setSets] = useState<SocialSet[] | Failure | null>(null);
  const [posts, setPosts] = useState<Post[] | Failure | null>(null);
  const [drafts, setDrafts] = useState<Post[] | Failure | null>(null);
  // Unique ids: Next can keep /posts and /calendar both mounted, one hidden.
  const ids = useId();
  // Rescheduling: the chip being dragged, the day under it, the posts the "Move to..." picker is open for,
  // what the last move did, and a counter that reloads the month after one.
  const [dragging, setDragging] = useState<Post[] | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [picking, setPicking] = useState<Post[] | null>(null);
  const [moved, setMoved] = useState<{ ok: boolean; text: ReactNode } | null>(null);
  const [reload, setReload] = useState(0);
  const [draftsReload, setDraftsReload] = useState(0);
  // Approvals: owners and admins approve a waiting row or ask for changes (the dialog is open for `rejecting`).
  const team = useSession().user.current_team;
  const requires = !!team.require_approval;
  const decision = useAction();
  const [rejecting, setRejecting] = useState<Post[] | null>(null);
  async function decide(group: Post[], what: "approve" | "reject", note = "") {
    const name = snippet(group[0]!);
    await decision.run(what, () => decidePost(group[0]!, what, note), (out) => {
      const on = out.length > 1 ? ` on ${out.length} networks` : "";
      return what === "approve" ? `Approved ${name}${on}. It goes out at its scheduled time.` : `Asked for changes to ${name}${on}. It stays unpublished until then.`;
    });
    // Also after a refusal: the row was stale.
    setReload((n) => n + 1);
  }
  const review: Review | undefined = manages(team.role) ? { busy: decision.busy !== null, approve: (g) => decide(g, "approve"), reject: setRejecting } : undefined;

  // Each set's zone is read before the month's posts show, so none jumps a day.
  const [zonesRead, setZonesRead] = useState(false);
  useEffect(() => {
    listSets().then(async (r) => {
      setSets(r);
      if (Array.isArray(r)) await loadZones(r.map((s) => s.id));
      setZonesRead(true);
    });
  }, []);

  useEffect(() => {
    if (!zonesRead) return;
    let live = true;
    // A day either side: a post's day in its set's zone can be a day off the browser's month.
    const { from, to } = monthRange(month.y, month.m);
    const pad = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
    listPosts({ social_set_id: setId, from: pad(from, -1), to: pad(to, 1) }).then((r) => live && setPosts(r));
    return () => {
      live = false;
    };
  }, [month, setId, reload, zonesRead]);

  // Moves the versions of one post to `day` at the same time: shown there at once, then one PUT each with
  // the post as it is and the new time. A version brain refuses goes back to its day, named with brain's reason.
  async function move(group: Post[], day: Date) {
    setDragging(null);
    setOver(null);
    // The same wall time in the set's time zone, as the composer schedules it.
    const zone = setZones.get(group[0]!.social_set_id) ?? (await zoneOf(group[0]!.social_set_id));
    const to = moveToZoneDay(postDay(group[0]!)!, day, zone);
    if (!to) return setMoved({ ok: false, text: "A post can't move to a time that has passed." });
    const iso = to.toISOString();
    const label = to.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: zone });
    const ids = new Set(group.map((p) => p.id));
    setMoved({ ok: true, text: `Moving to ${label}...` });
    setPosts((old) => (Array.isArray(old) ? old.map((p) => (ids.has(p.id) ? { ...p, scheduled_at: iso } : p)) : old));
    const saved: Post[] = [];
    const failed: { platform: Platform; failure: Failure }[] = [];
    for (const p of group) {
      const r = await updatePost(p.id, editInput(p, iso));
      if (isFailure(r)) failed.push({ platform: p.platform, failure: r });
      else saved.push(r);
    }
    setPosts((old) => (Array.isArray(old) ? old.map((p) => saved.find((v) => v.id === p.id) ?? (ids.has(p.id) ? group.find((g) => g.id === p.id)! : p)) : old));
    setMoved({
      ok: failed.length === 0,
      text: (
        <>
          {saved.length > 0 && `Moved ${failed.length ? `${saved.map((v) => platformName(v.platform)).join(", ")} ` : ""}to ${label}. `}
          {failed.map((f) => (
            <span key={f.platform}>
              Not moved on {platformName(f.platform)}: {problemText(f.failure, postMessages)}{" "}
            </span>
          ))}
        </>
      ),
    });
    setReload((n) => n + 1);
  }

  useEffect(() => {
    if (view !== "list") return;
    let live = true;
    listPosts({ social_set_id: setId, status: "draft" }).then((r) => live && setDrafts(r));
    return () => {
      live = false;
    };
  }, [setId, view, draftsReload]);

  // Another month starts from the placeholders, not from "Nothing scheduled".
  const step = (by: number) => {
    setPosts(null);
    setMonth(({ y, m }) => ({ y: m + by < 0 ? y - 1 : m + by > 11 ? y + 1 : y, m: (m + by + 12) % 12 }));
  };
  const title = new Date(month.y, month.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  // The arrow keys change the month and T comes back to this one, on the list and the calendar alike.
  useShortcutGroups(`posts-${view}`, [
    {
      title: view === "list" ? "Posts" : "Calendar",
      rows: [
        { keys: "Left or Right arrow", what: "Previous or next month" },
        ...(todayKey === null ? [] : [{ keys: shortcutKeyLabel(todayKey), what: "Back to this month" }]),
      ],
    },
    ...(view === "list" ? [listGroup(keys)] : []),
  ]);
  const keyStep = useRef(step);
  const keyNow = useRef(now);
  useEffect(() => {
    keyStep.current = step;
    keyNow.current = now;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || inABox(e.target) || document.querySelector("dialog[open]") || (e.target as Element | null)?.closest?.('[role="tablist"], [role="radiogroup"], [role="slider"]')) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        keyStep.current(e.key === "ArrowLeft" ? -1 : 1);
      } else if (todayKey !== null && e.key.toLowerCase() === todayKey.toLowerCase()) {
        e.preventDefault();
        setPosts(null);
        setMonth({ y: keyNow.current.getFullYear(), m: keyNow.current.getMonth() });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [todayKey]);
  // 1 January 2024 was a Monday, so these are Monday to Sunday in the browser's language.
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" }));
  const allCalendarPosts = Array.isArray(posts) ? posts.filter((p) => p.status !== "draft") : [];
  const setName = (id: string) => (Array.isArray(sets) ? sets.find((s) => s.id === id)?.name : undefined);

  // The list's filters live in the URL, written with replaceState so typing doesn't add history or reload.
  // The approval filter only counts while the team requires approval, since its chips are hidden otherwise.
  const parsed = parseFilters(useSearchParams());
  const filters: PostFilters = requires ? parsed : { ...parsed, approval: "all" };
  // The calendar has one filter, the label; the list has them all and filters its own rows.
  // A group stays whole: one of its versions carrying the label keeps them all, so a drag still moves the group.
  const withLabel = new Set(allCalendarPosts.filter((p) => labelsOf(p).some((l) => l.id === filters.label)).map((p) => p.group_id ?? p.id));
  const calendarPosts = view === "calendar" && filters.label !== "all" ? allCalendarPosts.filter((p) => withLabel.has(p.group_id ?? p.id)) : allCalendarPosts;
  const teamPath = useTeamPath();
  const search = useRef<HTMLInputElement>(null);
  const setFilters = (f: PostFilters) => window.history.replaceState(null, "", teamPath(`/${view === "list" ? "posts" : "calendar"}${filterQuery(f)}`));
  const { labels: teamLabels } = useLabels();
  // Typing waits a moment before the month is read again: filtering 300 posts is about 60 ms of work,
  // which no keystroke should pay. The box itself keeps every letter at once (it is uncontrolled).
  const typing = useRef<number | null>(null);
  const searchTyped = (q: string) => {
    if (typing.current) window.clearTimeout(typing.current);
    typing.current = window.setTimeout(() => {
      // The address as it is now, so a chip picked while typing stays picked.
      setFilters({ ...parseFilters(new URLSearchParams(window.location.search)), q });
    }, 200);
  };
  useEffect(() => () => {
    if (typing.current) window.clearTimeout(typing.current);
  }, []);
  const clear = () => {
    if (typing.current) window.clearTimeout(typing.current);
    if (search.current) search.current.value = "";
    setFilters(noFilters);
  };
  const monthRows = chips(
    calendarPosts
      .filter((p) => at(p)?.getFullYear() === month.y && at(p)?.getMonth() === month.m)
      .sort((a, b) => postDay(a)!.getTime() - postDay(b)!.getTime()),
  );
  // Each row's day, read once for the grid: its 42 cells ask for one otherwise, a zone conversion a row.
  const rowsByDay = new Map<string, Post[][]>();
  for (const r of monthRows) {
    const d = at(r[0]!);
    if (!d) continue;
    const k = d.toDateString();
    const held = rowsByDay.get(k);
    if (held) held.push(r);
    else rowsByDay.set(k, [r]);
  }
  // Where the chip being dragged is, and when, for the days that say whether they can take it.
  const draggedDay = dragging ? at(dragging[0]!) : null;
  const draftRows = Array.isArray(drafts) ? rows(drafts, () => "") : [];
  const shownDrafts = draftRows.filter((r) => matchesFilters(r, filters));
  const loaded = Array.isArray(posts);
  const counted = (skip: "status" | "network" | "approval" | "label") => [...monthRows, ...draftRows].filter((r) => matchesFilters(r, filters, skip));
  const byStatus = counted("status");
  const byNetwork = counted("network");
  const byApproval = counted("approval");
  const byLabel = counted("label");
  const networks = [...new Set([...monthRows, ...draftRows].flat().map((p) => p.platform))];
  if (filters.network !== "all" && !networks.includes(filters.network)) networks.push(filters.network);
  const filtered = filters.q !== "" || filters.status !== "all" || filters.network !== "all" || filters.approval !== "all" || filters.label !== "all";
  // Offered once the team has a label (or the address names one), on the calendar as on the list.
  const labelList = Array.isArray(teamLabels) ? teamLabels : [];
  // Picking posts to label: null until "Label posts" is pressed. Only rows on screen under the filters count as picked.
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const shownRows = view === "list" && picked ? monthRows.filter((r) => matchesFilters(r, filters)) : [];
  const picks: Picks | undefined =
    picked && labelList.length > 0
      ? {
          has: (id) => picked.has(id),
          toggle: (id) => {
            const next = new Set(picked);
            if (!next.delete(id)) next.add(id);
            setPicked(next);
          },
        }
      : undefined;
  const labelChips = (labelList.length > 0 || filters.label !== "all") && (
    <Chips
      label="Label"
      value={filters.label}
      onPick={(label) => setFilters({ ...filters, label })}
      options={[
        { id: "all", name: "All labels", count: loaded && view === "list" ? byLabel.length : undefined },
        ...labelList.map((l) => ({ id: l.id, name: <LabelChips labels={[l]} />, count: loaded && view === "list" ? byLabel.filter((r) => r.some((p) => labelsOf(p).some((x) => x.id === l.id))).length : undefined })),
      ]}
    />
  );

  return (
    <div className="grid gap-10">
      <AccountNote />
      <section aria-labelledby={`${ids}-month`} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => step(-1)}>
              <Icon name="left" />
            </button>
            <button type="button" className="icon-btn" aria-label="Next month" onClick={() => step(1)}>
              <Icon name="right" />
            </button>
            <h2 id={`${ids}-month`} className="ml-2 font-display text-xl font-extrabold tracking-tight" aria-live="polite">
              {title}
            </h2>
          </div>
        </div>
        {zonesRead && <ZoneNote setId={setId} sets={sets} posts={calendarPosts} />}
        {view === "list" && (
          <div className="grid gap-3">
            <div role="search" className="flex w-full max-w-md items-center gap-2">
              <input
                ref={search}
                type="search"
                aria-label="Search posts"
                placeholder="Search posts"
                defaultValue={filters.q}
                maxLength={200}
                className="field min-w-0 flex-1"
                onChange={(e) => searchTyped(e.target.value.trim())}
              />
              {labelList.length > 0 && monthRows.length > 0 && !picked && (
                <button type="button" className="btn btn-secondary shrink-0" onClick={() => setPicked(new Set())}>
                  Label posts
                </button>
              )}
            </div>
            {(!loaded || byStatus.length > 0 || filters.status !== "all") && (
            <Chips
              label="Status"
              value={filters.status}
              onPick={(status) => setFilters({ ...filters, status })}
              options={[
                { id: "all" as const, name: "All", count: loaded ? byStatus.length : undefined },
                ...statusChips.map((s) => ({ id: s, name: statusName[s], count: loaded ? byStatus.filter((r) => r[0]!.status === s).length : undefined })),
              ]}
            />
            )}
            {networks.length > 1 || filters.network !== "all" ? (
              <Chips
                label="Network"
                value={filters.network}
                onPick={(network) => setFilters({ ...filters, network })}
                options={[
                  { id: "all" as Platform | "all", name: "All networks", count: loaded ? byNetwork.length : undefined },
                  ...networks.map((n) => ({
                    id: n,
                    name: <PlatformMark platform={n} named className="size-3.5" />,
                    count: loaded ? byNetwork.filter((r) => r.some((p) => p.platform === n)).length : undefined,
                  })),
                ]}
              />
            ) : null}
            {requires && (
              <Chips
                label="Approval"
                value={filters.approval}
                onPick={(approval) => setFilters({ ...filters, approval })}
                options={[
                  { id: "all" as PostFilters["approval"], name: "All", count: loaded ? byApproval.length : undefined },
                  ...(["pending", "rejected"] as const).map((a) => ({ id: a, name: approvalName[a], count: loaded ? byApproval.filter((r) => approvalState(r[0]!) === a).length : undefined })),
                ]}
              />
            )}
            {labelChips}
            <Status problem={decision.problem} done={decision.done} overrides={postMessages} />
          </div>
        )}
        {view === "calendar" && labelChips}
        {rejecting && <ChangesDialog key={rejecting[0]!.id} posts={rejecting} onClose={() => setRejecting(null)} onSend={(g, note) => decide(g, "reject", note)} />}
        {view === "calendar" && moved && (
          <p role={moved.ok ? "status" : "alert"} className={moved.ok ? "waitlist-done" : "waitlist-error"}>
            {moved.text}
          </p>
        )}
        {picking && <MoveDialog key={picking[0]!.id} posts={picking} onClose={() => setPicking(null)} onMove={move} />}
        {isFailure(posts) ? (
          <LoadFailed
            what="posts"
            retry={() => {
              setPosts(null);
              setReload((n) => n + 1);
            }}
          >
            Posts couldn&apos;t be loaded. {problemText(posts, postMessages)}
          </LoadFailed>
        ) : posts === null && view === "list" ? (
          <SkeletonRows label="Loading posts..." rows={6} />
        ) : (
          <>
            {/* The calendar keeps its grid while the month loads, so nothing jumps when the posts arrive. */}
            {posts === null && (
              <p role="status" className="sr-only max-lg:hidden">
                Loading posts...
              </p>
            )}
            {view === "list" && <PostList rows={monthRows} y={month.y} m={month.m} title={title} filters={filters} onClear={clear} review={review} picks={picks} now={now} />}
            {view === "list" && picks && (
              <BulkLabels
                rows={shownRows.filter((r) => picks.has(r[0]!.id))}
                total={shownRows.length}
                labels={labelList}
                onAll={() => setPicked(new Set(shownRows.map((r) => r[0]!.id)))}
                onSaved={(p) => setPosts((old) => (Array.isArray(old) ? old.map((x) => (x.id === p.id ? { ...x, labels: p.labels } : x)) : old))}
                onClose={() => setPicked(null)}
              />
            )}
            {/* Narrow screens get the month as a list of days; the grid needs about 46rem. */}
            {view === "calendar" && (
            <div className="lg:hidden">
              {posts === null ? <SkeletonRows label="Loading posts..." rows={5} /> : <MonthList posts={calendarPosts} y={month.y} m={month.m} title={title} now={now} />}
            </div>
            )}
            {view === "calendar" && (
            <div className="card hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[46rem] table-fixed border-collapse text-sm">
              <caption className="sr-only">Posts in {title}</caption>
              <thead>
                <tr>
                  {weekdays.map((w) => (
                    <th key={w} scope="col" className="border-b border-[var(--line)] bg-[var(--side)] px-2.5 py-2 text-left text-xs font-normal text-ink-soft">
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthWeeks(month.y, month.m).map((week, i) => (
                  <tr key={i}>
                    {week.map((day, j) => {
                      const list = day ? (rowsByDay.get(day.toDateString()) ?? []) : [];
                      const today = day && sameDay(day, now);
                      // While a chip is dragged, each day says whether it can take it: not its own day, not the past.
                      const from = draggedDay;
                      const real = dragging && postDay(dragging[0]!);
                      const drop = day && from && real ? (!sameDay(day, from) && moveToZoneDay(real, day, zoneFor(dragging[0]!.social_set_id)) ? "ok" : "no") : undefined;
                      const key = day?.toDateString() ?? "";
                      return (
                        <td
                          key={j}
                          aria-current={today ? "date" : undefined}
                          data-drop={drop}
                          title={drop === "no" ? "Can't move here" : undefined}
                          onDragOver={(e) => {
                            if (drop !== "ok") return void (e.dataTransfer.dropEffect = "none");
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            setOver(key);
                          }}
                          onDragLeave={() => setOver((o) => (o === key ? null : o))}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (drop === "ok" && dragging && day) move(dragging, day);
                          }}
                          className={`border-[var(--line-soft)] p-0 align-top [&:not(:last-child)]:border-r ${i > 0 ? "border-t" : ""} ${
                            day ? (today ? "bg-signal/[0.05] shadow-[inset_0_2px_0_var(--color-signal-deep)]" : "") : "bg-[var(--side)]"
                          } ${drop === "no" ? "cursor-not-allowed opacity-45" : ""} ${drop === "ok" && over === key ? "outline-2 -outline-offset-2 outline-dashed outline-signal-deep bg-signal/10" : ""}`}
                        >
                          {/* Every week is as tall as three two-line chips and "+N more", however busy the days. */}
                          <div className="flex h-[10.5rem] flex-col gap-0.5 overflow-hidden p-1">
                            {day && (
                              <>
                                <p
                                  className={`ml-0.5 inline-grid h-5 min-w-5 place-items-center self-start rounded px-1 text-xs tabular-nums ${
                                    today ? "bg-signal-deep font-bold text-paper" : "text-ink-soft"
                                  }`}
                                >
                                  {day.getDate()}
                                </p>
                                {posts === null && (i + j) % 2 === 0 && <Skeleton className="mx-1.5 mt-1 h-3 w-3/4" />}
                                {list.length > 0 && (
                                  <ul className="enter grid gap-0.5">
                                    {list.slice(0, 3).map((v) => (
                                      <GridChip key={v[0]!.id} posts={v} onDrag={setDragging} onMove={setPicking} />
                                    ))}
                                  </ul>
                                )}
                                {list.length > 3 && <DayMore day={day} list={list} hidden={list.length - 3} onMove={setPicking} />}
                              </>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            )}
          </>
        )}
        {/* The list names each post's status; the calendar's dots need the key. */}
        {view === "calendar" && (
        <ul aria-label="Colors" className="flex flex-wrap gap-2">
          {legend.map((s) => (
            <li key={s}>
              <StatusBadge status={s} />
            </li>
          ))}
          {requires && (
            <li>
              <span className="badge tone" data-approval="pending">
                <span aria-hidden="true" className="dot" data-approval="pending" />
                {approvalName.pending}
              </span>
            </li>
          )}
        </ul>
        )}
      </section>
      {view === "list" && (
      <section aria-labelledby={`${ids}-drafts`} className="grid gap-4">
        <h2 id={`${ids}-drafts`} className="font-display text-xl font-extrabold tracking-tight">
          Drafts
        </h2>
        {drafts === null ? (
          <div role="status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Loading drafts...</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="tone grid h-[5.5rem] content-start gap-2.5 rounded-2xl p-4" data-status="draft">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3.5 w-1/2" />
              </div>
            ))}
          </div>
        ) : isFailure(drafts) ? (
          <LoadFailed
            what="drafts"
            retry={() => {
              setDrafts(null);
              setDraftsReload((n) => n + 1);
            }}
          >
            Drafts couldn&apos;t be loaded. {problemText(drafts, postMessages)}
          </LoadFailed>
        ) : drafts.length === 0 ? (
          <p className="text-ink-soft">No drafts. Posts you save without scheduling show up here.</p>
        ) : shownDrafts.length === 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-ink-soft">No drafts match these filters.</p>
            {filtered && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={clear}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <ul className="enter grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shownDrafts.map((v) => {
              const p = v[0]!;
              return (
              <li key={p.id} className="tone relative grid content-start gap-2 rounded-2xl bg-paper p-4 hover:bg-ink/[0.02]" data-status="draft">
                <Link data-nav href={`/posts/${postRef(p)}`} className="font-bold text-ink after:absolute after:inset-0 after:rounded-2xl">
                  {v.map((v) => (
                    <PlatformMark key={v.id} platform={v.platform} className="size-4" />
                  ))}{" "}
                  {snippet(p)}
                </Link>
                {p.lists.length > 0 && <p className="text-sm font-bold">{p.lists.map(partLabel).join(", ")}</p>}
                <LabelChips labels={unionLabels(v)} />
                <MediaWarningBadge posts={v} />
                {/* Why brain put it back, e.g. it was over an hour late. */}
                {p.error && <p className="text-sm text-signal-deep">{p.error}</p>}
                {approvalState(p) && (
                  <p className="text-sm text-signal-deep">
                    <ApprovalBadge post={p} /> {p.approval_note}
                  </p>
                )}
                <p className="text-sm text-ink-soft">
                  {setName(p.social_set_id) ? `${setName(p.social_set_id)}. ` : ""}Saved{" "}
                  {new Date(p.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.
                </p>
              </li>
              );
            })}
          </ul>
        )}
      </section>
      )}
    </div>
  );
}
