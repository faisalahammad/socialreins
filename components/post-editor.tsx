"use client";

import { PostPagePanel } from "@/components/post-page-panel";
import { PostDetail, PostSummary } from "@/components/post-detail";
import { Preview } from "@/components/post-preview";

import { Activity, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { TeamLink as Link } from "@/components/team-link";
import { usePagePath, useTeamPath, useTeamRouter as useRouter } from "@/components/team-link";
import { ConfirmDialog } from "@/components/dialog";
import { useUnsavedWarning } from "@/components/use-unsaved";
import type { Failure } from "@/lib/auth";
import { listConnections, needingReconnect, xLongPosts, type Connection } from "@/lib/connections";
import {
  ALT_MAX,
  altList,
  altMap,
  altOut,
  altPlatforms,
  isImageLink,
  isVideoLink,
  keepsAlt,
  capAlt,
  charCount,
  checkComment,
  checkCover,
  checkMediaTypes,
  coverTypeHint,
  mediaTypes,
  sizeHint,
  TELEGRAM_CAPTION_CHARS,
  telegramTextApart,
  coverTypes,
  approvalState,
  charLimit,
  checkThread,
  checkTikTok,
  createPost,
  createPostGroup,
  decidePost,
  deletePost,
  fromZoneInput,
  getPost,
  getTikTokCreator,
  limits,
  listPosts,
  MAX_PARTS,
  mergeCreators,
  noTikTok,
  overLimit,
  publishing,
  publishPost,
  noRepeat,
  repeatForm,
  repeatProblem,
  repeatRule,
  repeatSummary,
  saveRepeat,
  type RepeatForm,
  takeDownGroup as takeDownGroupCall,
  toZoneInput,
  updatePost,
  postRef,
  retryCover,
  retryPost,
  utf8Bytes,
  YOUTUBE_DESCRIPTION_BYTES,
  youtubeText,
  type Platform,
  type Post,
  type PostGroupInput,
  type PostInput,
  type TakedownResult,
  type Target,
  type ThreadPart,
  type TikTokCreator,
  type TikTokSettings,
  type YouTubePrivacy,
  youtubePrivacyName,
  type TrialReel,
  trialReelName,
} from "@/lib/posts";
import { tiktokTooLong } from "@/lib/media-preview";
import { fitsList, listLists, partLabel, type PostList } from "@/lib/lists";
import { listSets, type SocialSet } from "@/lib/sets";
import { getQueue, hasKind, kindName, kindTone, nextOf, SLOT_KINDS, startZone, type Queue, type SlotKind } from "@/lib/queue";
import { ActionMenu, menuItem } from "@/components/menu";
import { BestTimeSuggestions } from "@/components/best-times";
import { WritingHelp } from "@/components/writing-help";
import { isStorageFull, storageFullText, UPLOAD_ACCEPT, uploadFile, uploadRefusal } from "@/lib/uploads";
import { isDriveFile } from "@/lib/drive";
import { DrivePickerButton } from "@/components/drive-picker";
import { MediaWarningNote } from "@/components/media-warnings";
import { accountName } from "@/components/connections";
import { PostTo } from "@/components/post-to";
import { Tip } from "@/components/tip";
import { useShortcutGroups } from "@/components/shortcuts";
import { platformName } from "@/components/platform-icons";
import { AccountNote, ApprovalBadge, ChangesDialog, PlatformMark, postMessages, snippet, StatusBadge } from "@/components/posts";
import { Notice, noticeClass } from "@/components/notices";
import { isFailure, linkButton, problemText, Status, useAction } from "@/components/team-ui";
import { RefreshStats, TargetStats } from "@/components/post-analytics";
import { hasStats } from "@/lib/analytics";
import { useCurrentSet, useSession } from "@/components/app-shell";
import { ReconnectNotice } from "@/components/connections";
import { TikTokConsent, TikTokPanel, VideoLength } from "@/components/tiktok-settings";
import { ShortLinksToggle } from "@/components/short-links";
import { UtmPanel, type UtmForm } from "@/components/utm-panel";
import { LabelPicker, useLabels } from "@/components/labels";
import { setPostLabels, unionLabels } from "@/lib/labels";
import { decisionName } from "@/lib/review";
import { commentOut, shortLinksOut, textMeasured, textOut } from "@/lib/short-links";
import { teamUtm, utmOut, type UtmTemplate } from "@/lib/utm";
import { noPin, PinterestPanel, pinForm, pinLinkOk, pinNeedsBoard, pinOut, pinTitleOk, type PinForm } from "@/components/pinterest-settings";
import { listMembers, manages } from "@/lib/teams";
import { Icon } from "@/components/ui";
import { RepeatControl } from "@/components/repeat";
import { LibraryPicker, SaveToLibrary, SnippetMenu } from "@/components/library";
import { takePostText } from "@/lib/testimonials";

const POLL_MS = 2000;
const POLL_FOR_MS = 60_000;
// In `zone`, the set's queue time zone, so the composer and the queue agree.
const when = (iso: string, zone: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const canEdit = (p: Post) => p.status === "draft" || p.status === "scheduled";
// Where the editor's tab strip stands: the shared post, or one platform's own version and settings.
type Tab = "all" | Platform;
// A problem the editor sees before saving, and where to fix it: `tab` and `field` (an element id). `inline`
// problems also show beside their field; the rest already have their own message there (a count, a TikTok alert).
type Issue = { platform: Platform; text: ReactNode; tab: Tab; field: string; inline: boolean };
const names = (list: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(list.map(platformName));

// What a check failure means for one platform, naming its own limit.
function platformProblem(platform: Platform, failure: Failure, xLong = false): ReactNode {
  const name = platformName(platform);
  if (failure === "too_long" && platform === "youtube")
    return `YouTube takes a title (the first line) of at most ${limits.youtube.chars} characters and a description (the rest) of at most ${YOUTUBE_DESCRIPTION_BYTES.toLocaleString("en")} bytes.`;
  if (failure === "too_long" && platform === "x") return `X takes at most ${charLimit("x", xLong).toLocaleString("en")} characters, where a link counts as 23 and an emoji or a Chinese, Japanese or Korean character as 2.`;
  if (failure === "too_long" && platform === "threads") return `Threads takes at most ${limits.threads.chars.toLocaleString("en")} characters, where an emoji counts as its UTF-8 bytes (4 for most).`;
  if (failure === "too_many_images" && platform === "tiktok") return "TikTok takes one video, or up to 35 photos.";
  if (failure === "too_long" && platform === "telegram") return `Telegram takes at most ${limits.telegram.chars.toLocaleString("en")} characters, where an emoji counts as 2.`;
  if (failure === "too_long" && platform === "mastodon") return `Mastodon takes at most ${limits.mastodon.chars.toLocaleString("en")} characters, where a link counts as 23 and a mention of someone on another server as just their name.`;
  if (failure === "too_many_images" && platform === "mastodon") return "Mastodon takes at most 4 images, or one video or GIF.";
  if (failure === "too_many_images" && platform === "telegram") return `Telegram takes at most ${limits.telegram.media} photos and videos in one post.`;
  if (failure === "too_long") return `${name} takes at most ${limits[platform].chars.toLocaleString("en")} characters.`;
  if (failure === "too_many_images" && platform === "x") return "X takes at most 4 images, or one GIF or video.";
  if (failure === "too_many_images") return platform === "youtube" ? "YouTube takes exactly one video." : `${name} takes at most ${limits[platform].media} images.`;
  if (failure === "media_required") return platform === "youtube" ? "YouTube needs one MP4 or MOV video: add its link." : platform === "tiktok" ? "TikTok needs one MP4 or MOV video, or JPEG, PNG or WebP photos: add their links." : `${name} needs at least one image or video.`;
  if (failure === "thread_not_supported") return `${name} can't post threads.`;
  if (failure === "first_comment_not_supported") return `${name} can't post a first comment.`;
  if (failure === "cover_not_supported") return `${name} can't take a cover image.`;
  if (failure === "tiktok_privacy_required") return "Choose who can view the TikTok post.";
  if (failure === "media_type_not_supported") return `${name} takes ${mediaTypes[platform].text}.`;
  if (failure === "mixed_media")
    return platform === "linkedin" ? "LinkedIn takes one video or one PDF on its own, or images." : platform === "x" ? "X takes up to 4 images, or one GIF, or one video, not a mix." : platform === "tiktok" ? "TikTok takes one MP4 or MOV video, or photos, not both." : `${name} takes a video on its own, not with other media.`;
  if (failure === "invalid_cover_type") return `${name} takes ${coverTypes[platform] ?? "a JPEG or PNG"} cover image.`;
  if (failure === "first_comment_too_long") return `${name} takes a first comment of at most ${(limits[platform].comment ?? 0).toLocaleString("en")} characters.`;
  return postMessages[failure] ?? failure;
}

// `id` opens a saved post; `from` starts a new one as a copy of that post (Duplicate), or with `add` as that
// post's version for one more platform;
// `testimonial` starts a new one from a quote kept on Testimonials (Post it).
// `onSaved`: a new post was saved and its address is about to become /posts/<ref>.
export function PostEditor({ id, from, add, testimonial, onSaved }: { id?: string; from?: string; add?: string; testimonial?: string; onSaved?: (ref: string) => void }) {
  useShortcutGroups("composer", [
    {
      title: "Writing a post",
      rows: [
        { keys: "Ctrl or Cmd + Enter", what: "Schedule it, or move to Publish at" },
        { keys: "Ctrl or Cmd + S", what: "Save the draft" },
      ],
    },
  ]);
  const { user } = useSession();
  const router = useRouter();
  const to = useTeamPath();
  const [post, setPost] = useState<Post | Failure | null>(null);
  const [sets, setSets] = useState<SocialSet[] | Failure | null>(null);
  const [accounts, setAccounts] = useState<Connection[]>([]);
  const [accountsLoaded, setAccountsLoaded] = useState(false);
  const [setId, setSetId] = useState("");
  // Read once: the set picked in the top bar when the editor opened.
  const [currentSet] = useCurrentSet();
  const startSet = useRef(currentSet);
  // A post started from a testimonial (Post it) opens with its quote; startPost left it on the way here.
  const [body, setBody] = useState(() => (testimonial ? (takePostText() ?? "") : ""));
  const [media, setMedia] = useState<string[]>([]);
  // The alt text of each image, by its link: the same link has the same description wherever it is used.
  const [alts, setAlts] = useState<Record<string, string>>({});
  const [thread, setThread] = useState<ThreadPart[]>([]);
  // The first comment, and per-platform text that replaces it on that platform.
  const [comment, setComment] = useState("");
  // Link tags: the team's switch to start with; a post that differs saves its own.
  const [utm, setUtm] = useState<UtmForm>(() => ({ on: !!teamUtm(user.current_team).on, campaign: "" }));
  // The template the post being edited already has, sent back whole (utmOut).
  const [utmKept, setUtmKept] = useState<UtmTemplate | null>(null);
  // Short links: the team's switch to start with, the post's own on an edit; sent only when it was changed (shortLinksOut).
  const [shortLinks, setShortLinks] = useState(() => !!user.current_team.short_links);
  const [shortLinksStart, setShortLinksStart] = useState(() => !!user.current_team.short_links);
  // The labels picked (lib/labels.ts); an edit sends them whole, so the post keeps exactly these.
  const [labelIds, setLabelIds] = useState<string[]>([]);
  // Whether the picker was used since the form loaded: only then does a save of one version change the labels.
  const [labelsTouched, setLabelsTouched] = useState(false);
  const { labels: teamLabels } = useLabels();
  const [commentCustom, setCommentCustom] = useState<Partial<Record<Platform, string>>>({});
  // The cover image link of the post's one video.
  const [cover, setCover] = useState("");
  // The TikTok settings, and the creator info of the set's TikTok accounts (read live, keyed by what was asked).
  const [tiktok, setTikTok] = useState<TikTokSettings>(noTikTok);
  const [videoRead, setVideoRead] = useState<{ url: string; seconds: number } | null>(null);
  const [creatorRead, setCreatorRead] = useState<{ key: string; value: TikTokCreator | Failure } | null>(null);
  const [creatorTry, setCreatorTry] = useState(0);
  // The picked set's queue, for Add to queue on a new post (keyed by the set it was read for).
  const [queueRead, setQueueRead] = useState<{ key: string; value: Queue | Failure } | null>(null);
  // Which kind of queue slot a new post takes when the queue has both.
  const [slotPick, setSlotPick] = useState<SlotKind>("primary");
  // The YouTube video's visibility: private unless chosen.
  const [ytPrivacy, setYtPrivacy] = useState<YouTubePrivacy>("private");
  // An Instagram trial reel's way to followers; null is a normal post (the default).
  const [trial, setTrial] = useState<TrialReel | null>(null);
  // The Pinterest pin's board, title and link.
  const [pin, setPin] = useState<PinForm>(noPin);
  // The open tab, and whether the action bar lists the issues.
  const [tab, setTab] = useState<Tab>("all");
  const [issuesOpen, setIssuesOpen] = useState(false);
  // On phones the Publish at row hides behind a Schedule button until asked for.
  const [scheduleOpen, setScheduleOpen] = useState(false);
  // The platforms ticked for a new post; null means every platform with an account in the set.
  const [chosen, setChosen] = useState<Platform[] | null>(null);
  // The accounts picked per platform; a platform not in it goes to every one of its accounts in the set.
  const [picked, setPicked] = useState<Partial<Record<Platform, string[]>>>({});
  // Files still uploading in any media box; nothing saves until they are in or cancelled.
  const [uploading, setUploading] = useState(0);
  const onUploading = (delta: number) => setUploading((n) => n + delta);
  // Per-platform text that replaces the main post on that platform.
  const [custom, setCustom] = useState<Partial<Record<Platform, string>>>({});
  // A platform's own files in place of the shared ones; an empty list posts it without any.
  const [mediaCustom, setMediaCustom] = useState<Partial<Record<Platform, string[]>>>({});
  // Every post of this post's group, this one included; empty for a single post.
  const [group, setGroup] = useState<Post[]>([]);
  // The form holds every version of the group that can still change, not only this page's post.
  const [whole, setWhole] = useState(false);
  // Group posts still to publish after Publish now stopped partway, in order.
  const [unsent, setUnsent] = useState<string[]>([]);
  // When to publish, as ISO; the field shows it in the set's time zone.
  const [at, setAt] = useState("");
  // The typed wall time a spring-forward change skips, when `at` moved past the gap.
  const [skipped, setSkipped] = useState("");
  // The Repeat control: what a new post is scheduled with, or a saved scheduled post's rule.
  const [repeat, setRepeat] = useState<RepeatForm>(noRepeat);
  const [lists, setLists] = useState<PostList[]>([]);
  const [listId, setListId] = useState("");
  const [local, setLocal] = useState<ReactNode>(null);
  const [confirming, setConfirming] = useState(false);
  const [pollNote, setPollNote] = useState("");
  // Take down all: the one confirmation, and what happened to each post (kept across a retry).
  const [askingAll, setAskingAll] = useState(false);
  const [downs, setDowns] = useState<TakedownResult[] | null>(null);
  const [downsShown, setDownsShown] = useState(0);
  // Bumped after Publish now, to move focus onto the status line that follows the post.
  const [sent, setSent] = useState(0);
  // The one platform this new post adds to the post it was copied from.
  const adding = !id && from ? publishing.find((p) => p === add) : undefined;
  // The post a duplicate was copied from, for the note above the form.
  const [copied, setCopied] = useState<Post | Failure | null>(null);
  // The "Request changes" dialog is open.
  const [rejecting, setRejecting] = useState(false);
  const [authors, setAuthors] = useState<Record<string, string>>({});
  const statusRef = useRef<HTMLParagraphElement>(null);
  const addPartRef = useRef<HTMLButtonElement>(null);
  const partRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const { busy, problem, done, run } = useAction();
  // What runs once the person agrees to drop their unsaved changes.
  const [dropping, setDropping] = useState<{ go: () => void } | null>(null);
  // The form as text, against what it was when it was last filled (null: just filled), to tell whether something is unsaved.
  // A saved post's repeat saves by itself, and its labels count only once touched.
  const form = JSON.stringify([body, media, alts, thread, comment, commentCustom, cover, utm, shortLinks, labelsTouched && labelIds, tiktok, ytPrivacy, trial, pin, custom, mediaCustom, at, picked, chosen, listId, !post && repeat]);
  const [filled, setFilled] = useState<string | null>(null);
  if (filled === null) setFilled(form);
  const dirty = filled !== null && filled !== form && (post === null || (!isFailure(post) && canEdit(post)));
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  });
  useUnsavedWarning(dirty);
  // The post `from` was copied from, so showing this page again does not copy it over the form.
  const copiedFrom = useRef<string | undefined>(undefined);
  // A new post follows the set picked in the top bar while it is empty; a saved or started one stays in its set.
  const [seenSet, setSeenSet] = useState(currentSet);
  if (seenSet !== currentSet) {
    setSeenSet(currentSet);
    if (!id && !post && !dirty && !body && media.length === 0 && Array.isArray(sets) && sets.some((s) => s.id === currentSet)) {
      setSetId(currentSet);
      setChosen(null);
      setPicked({});
    }
  }
  const confirmRef = useRef<HTMLButtonElement>(null);
  const askRef = useRef<HTMLButtonElement>(null);
  const askAllRef = useRef<HTMLButtonElement>(null);
  const confirmAllRef = useRef<HTMLButtonElement>(null);
  const downsRef = useRef<HTMLDivElement>(null);

  function load(p: Post) {
    setPost(p);
    setFilled(null);
    setSetId(p.social_set_id);
    setBody(p.body);
    setMedia(p.media);
    setAlts(altMap([p]));
    setThread(p.thread ?? []);
    setComment(p.first_comment ?? "");
    setCommentCustom({});
    setUtm({ on: p.utm?.on ?? !!teamUtm(user.current_team).on, campaign: p.utm?.campaign ?? "" });
    setUtmKept(p.utm ?? null);
    setShortLinks(!!p.short_links);
    setShortLinksStart(!!p.short_links);
    setLabelIds(unionLabels([p]).map((l) => l.id));
    setLabelsTouched(false);
    setCover(p.cover ?? "");
    setTikTok(p.tiktok ?? noTikTok);
    setYtPrivacy(p.youtube?.privacy ?? "private");
    setTrial(p.instagram?.trial_reel ?? null);
    setPin(pinForm(p.pinterest));
    setCustom({});
    setMediaCustom({});
    setAt(p.status === "scheduled" ? (p.scheduled_at ?? "") : "");
    setPicked(p.account_ids ? { [p.platform]: p.account_ids } : {});
    setSkipped("");
    setRepeat(repeatForm(p.repeat));
    setListId("");
    setWhole(false);
  }

  // Fills the form with every version in `all`: this page's post is the shared one, and a version that
  // differs from it gets its own text, media or first comment.
  function loadTogether(mine: Post, all: Post[]) {
    load(mine);
    fillGroup(mine, all);
    setWhole(true);
  }

  // The group's per-platform text, media, comment, thread, cover and settings, `mine` being the shared one.
  function fillGroup(mine: Post, all: Post[]) {
    const rest = all.filter((g) => g.id !== mine.id);
    setAlts(altMap([mine, ...rest]));
    // Labels belong to the whole group; a save sends the same ones to every version.
    setLabelIds(unionLabels(all).map((l) => l.id));
    setCustom(Object.fromEntries(rest.filter((g) => g.body !== mine.body).map((g) => [g.platform, g.body])));
    setMediaCustom(Object.fromEntries(rest.filter((g) => !same(g.media, mine.media)).map((g) => [g.platform, g.media])));
    const commented = all.filter((g) => limits[g.platform].comment !== null);
    const base = commented[0]?.first_comment ?? "";
    setComment(base);
    setCommentCustom(Object.fromEntries(commented.filter((g) => (g.first_comment ?? "") !== base).map((g) => [g.platform, g.first_comment ?? ""])));
    setThread(all.find((g) => limits[g.platform].thread)?.thread ?? []);
    setCover(all.find((g) => g.cover)?.cover ?? "");
    const tk = all.find((g) => g.platform === "tiktok");
    if (tk) setTikTok(tk.tiktok ?? noTikTok);
    const yt = all.find((g) => g.platform === "youtube");
    if (yt) setYtPrivacy(yt.youtube?.privacy ?? "private");
    const ig = all.find((g) => g.platform === "instagram");
    if (ig) setTrial(ig.instagram?.trial_reel ?? null);
    const pn = all.find((g) => g.platform === "pinterest");
    if (pn) setPin(pinForm(pn.pinterest));
    setPicked(Object.fromEntries(all.filter((g) => g.account_ids).map((g) => [g.platform, g.account_ids!])));
  }

  // Duplicate: a new post with the content and platforms of `mine` and its group, but no time, and TikTok's
  // privacy left unset, since TikTok has it chosen anew for every post.
  function copy(mine: Post, all: Post[]) {
    load(mine);
    fillGroup(mine, all);
    setPost(null);
    setAt("");
    setSkipped("");
    // A copy goes out once unless asked to repeat again.
    setRepeat(noRepeat);
    setChosen(all.map((g) => g.platform));
    setTikTok((t) => ({ ...t, privacy_level: null }));
    if (adding) {
      // One more version of `mine`: its words and its time, on this platform alone.
      setChosen([adding]);
      setPicked({});
      setCustom({});
      setMediaCustom({});
      setCommentCustom({});
      setAt(mine.status === "scheduled" ? (mine.scheduled_at ?? "") : "");
    }
    setCopied(mine);
  }

  useEffect(() => {
    listSets().then((r) => {
      setSets(r);
      // A new post starts in the set picked in the top bar.
      if (Array.isArray(r) && r[0]) setSetId((v) => v || (r.some((s) => s.id === startSet.current) ? startSet.current : (r.find((s) => s.is_default) ?? r[0]!).id));
    });
    listConnections().then((r) => {
      if (Array.isArray(r)) setAccounts(r);
      setAccountsLoaded(true);
    });
    listLists().then((r) => Array.isArray(r) && setLists(r));
    // Who made the post; left out when the member list can't be read.
    if (id) listMembers().then((r) => Array.isArray(r) && setAuthors(Object.fromEntries(r.map((m) => [m.id, m.name || m.email]))));
    if (id)
      getPost(id).then((r) => {
        // This also runs when Next shows the page again (Back): never over unsaved edits.
        if (dirtyRef.current) return;
        if (isFailure(r)) return setPost(r);
        // An old address with the UUID moves to the post's number, unless the person has already left this page.
        if (id !== postRef(r) && window.location.pathname.endsWith(`/posts/${id}`)) window.history.replaceState(null, "", to(`/posts/${postRef(r)}`) + window.location.search + window.location.hash);
        load(r);
        if (r.group_id) listPosts({ group_id: r.group_id }).then((g) => {
          if (!Array.isArray(g)) return;
          setGroup(g);
          if (!dirtyRef.current) setLabelIds(unionLabels(g).map((l) => l.id));
        });
      });
    else if (from && copiedFrom.current !== `${from} ${add ?? ""}`)
      getPost(from).then(async (r) => {
        if (isFailure(r)) return setCopied(r);
        const g = r.group_id ? await listPosts({ group_id: r.group_id }) : null;
        // A group that can't be read still copies the post itself.
        copiedFrom.current = `${from} ${add ?? ""}`;
        copy(r, Array.isArray(g) && g.some((v) => v.id === r.id) ? [r, ...g.filter((v) => v.id !== r.id)] : [r]);
      });
    // copy only calls state setters, so it never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, from, add]);

  const postId = post && !isFailure(post) ? post.id : undefined;
  const postNumber = post && !isFailure(post) ? postRef(post) : undefined;
  const status = post && !isFailure(post) ? post.status : undefined;
  // TikTok's guidelines have the editor show the account's live creator info while a TikTok post is edited.
  // X takes 25,000 characters when every X account of the picked set is on a paid plan, else 280.
  const xLong = xLongPosts(accounts, setId);
  const ttIds = accounts.filter((a) => a.provider === "tiktok" && a.set_ids.includes(setId)).map((a) => a.id).join(",");
  const ttPlatform = post && !isFailure(post) ? post.platform === "tiktok" || (whole && group.some((g) => g.platform === "tiktok")) : chosen === null || chosen.includes("tiktok");
  const ttEditable = !status || status === "draft" || status === "scheduled";
  const ttKey = ttIds && ttPlatform && ttEditable ? `${ttIds}:${creatorTry}` : "";
  const groupId = post && !isFailure(post) ? post.group_id : null;
  const pending = status === "queued" || group.some((g) => g.status === "queued");

  // After Publish now brain answers "queued"; ask again every 2s, for up to a minute.
  useEffect(() => {
    if (!pending || !postId) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > POLL_FOR_MS) {
        clearInterval(timer);
        setPollNote("Still publishing. Reload in a minute to see how it went.");
        return;
      }
      if (!groupId) {
        const r = await getPost(postId);
        if (!isFailure(r)) setPost(r);
        return;
      }
      const g = await listPosts({ group_id: groupId });
      if (isFailure(g)) return;
      setGroup(g);
      const mine = g.find((p) => p.id === postId);
      if (mine) setPost(mine);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [pending, postId, groupId]);

  useEffect(() => {
    if (!ttKey) return;
    let live = true;
    Promise.all(ttKey.split(":")[0]!.split(",").map(getTikTokCreator)).then((rs) => {
      if (live) setCreatorRead({ key: ttKey, value: rs.find(isFailure) ?? mergeCreators(rs as TikTokCreator[]) });
    });
    return () => {
      live = false;
    };
  }, [ttKey]);

  // Every post reads its set's queue for the time zone; only a new one offers Add to queue.
  const queueKey = !id && !postId ? setId : "";
  useEffect(() => {
    if (!setId) return;
    let live = true;
    getQueue(setId).then((value) => live && setQueueRead({ key: setId, value }));
    return () => {
      live = false;
    };
  }, [setId]);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  useEffect(() => {
    if (askingAll) confirmAllRef.current?.focus();
  }, [askingAll]);

  useEffect(() => {
    if (downsShown) downsRef.current?.focus();
  }, [downsShown]);

  useEffect(() => {
    if (sent) statusRef.current?.focus();
  }, [sent]);

  if (id && post === null) return <p className="text-ink-soft">Loading the post...</p>;
  if (isFailure(post))
    return (
      <p role="alert" className="waitlist-error">
        The post couldn&apos;t be loaded. {problemText(post, postMessages)}
      </p>
    );

  async function save(mode: "draft" | "schedule" | "publish" | "queue") {
    flushSync(() => setLocal(null));
    if (uploading > 0) return setLocal("Wait for the uploads to finish, or cancel them.");
    if (selected.length === 0) return setLocal("Pick at least one platform to post to.");
    for (const p of selected) {
      const e = entry(p);
      // The length of what goes out, short links included, as brain measures it.
      const invalid = checkThread(textMeasured(p, e.body, shortLinks, xLong), e.media, e.thread.map((t) => ({ ...t, body: textMeasured(p, t.body, shortLinks, xLong) })), p, xLong);
      if (invalid) return setLocal(<>{invalid.part ? `Post ${invalid.part + 1} of the thread: ` : ""}{platformProblem(p, invalid.failure, xLong)}</>);
      const bad = checkComment(commentOut(p, commentText(p), shortLinks), p) ?? checkCover(coverFor(p) ?? "", p, mediaFor(p).length);
      if (bad) return setLocal(platformProblem(p, bad));
    }
    const none = selected.find((p) => accountIdsFor(p)?.length === 0);
    if (none) return setLocal(`Pick at least one ${platformName(none)} account to post to.`);
    if (selected.includes("tiktok")) {
      const problem = tiktokProblem();
      if (problem) return setLocal(problem);
    }
    if (mode === "schedule" && !at) return setLocal("Pick a date and time to schedule the post.");
    // A new post's repeat ends on a day in the set's zone; a day already gone would save a rule that never copies.
    if (!postId && (mode === "schedule" || mode === "queue") && !hasTikTok) {
      const endProblem = repeatProblem(repeat, toZoneInput(new Date().toISOString(), zone).slice(0, 10));
      if (endProblem) return setLocal(endProblem);
    }
    const shared = {
      social_set_id: setId,
      // brain picks the time for a queued post and refuses one sent with scheduled_at.
      ...(mode === "queue" ? { queue: true as const, ...(split ? { queue_slot: slotKind } : {}) } : { scheduled_at: mode === "schedule" ? at : null }),
      list_id: listChoices.some((l) => l.id === listId) ? listId : undefined,
      utm: utmOut(utm.on, utm.campaign, teamUtm(user.current_team), utmKept),
      short_links: shortLinksOut(shortLinks, shortLinksStart),
      // Only while the picker shows: a failed load must not send [] and take a post's labels off.
      // An edit of one version of a group sends them only when they were changed, so a save never rewrites its siblings' labels.
      label_ids: Array.isArray(teamLabels) && teamLabels.length > 0 && (labelsTouched || !postId || together.length > 1) ? labelIds : undefined,
    };
    const input: PostInput = { ...shared, platform: selected[0]!, ...entry(selected[0]!) };
    // Customized text, and an empty thread where the platform can't post one, so brain takes the rest.
    // The same for the first comment: "" where the platform can't post one, its own text where customized.
    const overrides: NonNullable<PostGroupInput["overrides"]> = {};
    for (const p of selected) {
      const o = {
        body: customFor(p),
        media: mediaCustomFor(p) && mediaFor(p),
        media_alt: mediaCustomFor(p) ? altOut(mediaFor(p), alts, !!postId) : undefined,
        thread: limits[p].thread || parts.length === 0 ? undefined : [],
        first_comment: limits[p].comment === null ? (comment.trim() ? "" : undefined) : commentCustomFor(p),
        // The cover goes only to the platforms that take one, so none needs an empty override.
        cover: coverFor(p),
      };
      if (o.body !== undefined || o.media || o.thread || o.first_comment !== undefined || o.cover !== undefined) overrides[p] = o;
    }
    // Publish now leaves a scheduled post its time, so a refused publish changes nothing, and saves only what changed
    // (or what was sent back, since a save is what clears that).
    const asIs = (p: Post) => mode === "publish" && !dirty && p.approval !== "rejected";
    const time = (p: Post) => (mode === "publish" && p.status === "scheduled" ? { scheduled_at: p.scheduled_at } : {});
    const address = (p: Post) => {
      onSaved?.(postRef(p));
      window.history.replaceState(null, "", to(`/posts/${postRef(p)}`));
    };
    let made = 1;
    let all: Post[] | null = null;
    // A new post scheduled or queued with a repeat: one call on the first post covers its group. A refusal
    // leaves the post scheduled and is said beside the success.
    const rule = !postId && (mode === "schedule" || mode === "queue") && !hasTikTok ? repeatRule(repeat) : null;
    let unrepeated: Failure | null = null;
    const repeating = async (p: Post) => {
      if (!rule) return p;
      const r = await saveRepeat(p.id, rule);
      if (!isFailure(r) && r !== "ok") return r;
      unrepeated = isFailure(r) ? r : "error";
      return p;
    };
    await run(mode, async () => {
      if (together.length > 1) {
        // Each version is saved on its own; one that is refused is named and the rest wait for the next save.
        const saved: Post[] = [];
        for (const g of together) {
          const r = asIs(g) ? g : await updatePost(g.id, { ...shared, ...time(g), platform: g.platform, ...entry(g.platform) });
          setGroup((old) => old.map((x) => saved.find((v) => v.id === x.id) ?? x));
          if (isFailure(r)) {
            // The form keeps what was typed; this page's post is the saved one, so leaving the form shows it.
            const mine = saved.find((v) => v.id === postId);
            if (mine) setPost(mine);
            setLocal(<>{saved.length > 0 ? `Saved ${names(saved.map((v) => v.platform))}. ` : ""}{platformProblem(g.platform, r)} Fix it and save again, so every version is saved the same way.</>);
            return r;
          }
          saved.push(r);
        }
        setGroup((old) => old.map((x) => saved.find((v) => v.id === x.id) ?? x));
        all = saved;
        made = saved.length;
        if (mode !== "publish") return saved[0]!;
        const r = await publishAll(saved.map((v) => v.id));
        return isFailure(r) ? r : r[0]!;
      }
      if (postId || selected.length === 1) {
        const mine = post && !isFailure(post) ? post : null;
        const saved = !mine ? await createPost(adding && copied && !isFailure(copied) ? { ...input, with_post: copied.id } : input) : asIs(mine) ? mine : await updatePost(mine.id, { ...input, ...time(mine) });
        if (isFailure(saved)) return saved;
        // Labels are the group's: a change made here reaches the versions not saved with this one.
        if (postId && labelsTouched && input.label_ids) {
          for (const sib of group.filter((g) => g.id !== postId && g.status !== "deleted")) {
            const r = await setPostLabels(sib.id, input.label_ids);
            if (!isFailure(r)) {
              setGroup((old) => old.map((x) => (x.id === r.id ? r : x)));
              continue;
            }
            // This post is saved: show it so, and say which version's labels are still the old ones. Saving again retries them.
            load(saved);
            setLabelsTouched(true);
            setLocal(<>This post is saved, but the labels of the {platformName(sib.platform)} version could not be set. {problemText(r, postMessages)} Save again to label it too.</>);
            return r;
          }
        }
        // Keep this editor mounted on the new post's own address.
        if (!postId) address(saved);
        load(saved);
        if (!postId && saved.group_id) {
          const g = await listPosts({ group_id: saved.group_id });
          if (Array.isArray(g)) setGroup(g);
        }
        if (mode !== "publish") return repeating(saved);
        // Group posts a failed Publish now left behind go out with this one.
        const r = await publishAll([saved.id, ...unsent.filter((u) => u !== saved.id)]);
        return isFailure(r) ? r : r[0]!;
      }
      // Only the platforms with some unticked: brain gives the others every account, later ones too.
      const picked = selected.flatMap((p) => accountIdsFor(p) ?? []);
      const picks = picked.length ? picked : undefined;
      const g = await createPostGroup({ ...shared, platforms: selected, account_ids: picks, body, media: images, media_alt: altOut(images, alts, false), thread: parts, first_comment: comment.trim() ? comment : undefined, tiktok: selected.includes("tiktok") ? tiktokOut : undefined, youtube: selected.includes("youtube") ? { privacy: ytPrivacy } : undefined, pinterest: selected.includes("pinterest") ? pinOut(pinFor) : undefined, instagram: selected.includes("instagram") ? trialFor("instagram") : undefined, overrides });
      if (isFailure(g)) return g;
      const posts = g.posts;
      made = posts.length;
      // The editor carries on as the first post; the others are listed below it.
      address(posts[0]!);
      load(posts[0]!);
      setGroup(posts);
      if (mode !== "publish") return repeating(posts[0]!);
      const r = await publishAll(posts.map((p) => p.id));
      return isFailure(r) ? r : r[0]!;
    }, (p) => {
      if (all && mode !== "publish") loadTogether(p, all);
      else load(p);
      if (unrepeated) setLocal(<>The post is scheduled, but the repeat was not saved. {problemText(unrepeated, postMessages)}</>);
      // The status line says Publishing and updates itself; a separate message would go stale.
      if (mode === "publish") return void setSent((n) => n + 1);
      if (p.status === "scheduled" && mode === "queue") return `${made > 1 ? `Added ${made} posts, one per platform, to the queue for` : "Added to the queue for"} ${when(p.scheduled_at!, zone)}.`;
      if (p.status === "scheduled") return `${made > 1 ? `Scheduled ${made} posts, one per platform, for` : "Scheduled for"} ${when(p.scheduled_at!, zone)}.`;
      return made > 1 ? `Saved ${made} drafts, one per platform.` : "Draft saved.";
    });
  }

  // Publishes `ids` in order. On a failure the rest stay in `unsent`, so a retry carries on from there.
  async function publishAll(ids: string[]): Promise<Post[] | Failure> {
    const queued: Post[] = [];
    for (const [i, id] of ids.entries()) {
      const r = await publishPost(id);
      if (isFailure(r)) {
        setUnsent(ids.slice(i));
        return r;
      }
      queued.push(r);
      setGroup((g) => g.map((x) => (x.id === r.id ? r : x)));
    }
    setUnsent([]);
    return queued;
  }

  // Approves this post, or asks for changes, with the rest of its group. The form keeps what was typed.
  async function decide(what: "approve" | "reject", note = "") {
    if (!post || isFailure(post)) return;
    await run(what, () => decidePost(post, what, note), (out) => {
      const mine = out.find((p) => p.id === post.id);
      if (mine) setPost(mine);
      setGroup((g) => g.map((x) => out.find((o) => o.id === x.id) ?? x));
      const on = out.length > 1 ? ` on ${out.length} networks` : "";
      return what === "approve" ? `Approved${on}. It goes out at its scheduled time.` : `Asked for changes${on}. It stays unpublished until then.`;
    });
  }

  // A saved scheduled post: each change of the Repeat control is saved at once; a refusal puts the control back.
  async function changeRepeat(f: RepeatForm) {
    if (!post || isFailure(post)) return;
    flushSync(() => setLocal(null));
    // An end date already gone would save a rule that quietly makes no copy; put the control back and say why.
    const endProblem = repeatProblem(f, toZoneInput(new Date().toISOString(), zone).slice(0, 10));
    if (endProblem) {
      setRepeat(repeatForm(post.repeat));
      return setLocal(endProblem);
    }
    const rule = repeatRule(f);
    // Leaving a box unchanged saves nothing.
    if (same(rule, post.repeat ?? null)) return;
    const ok = await run("repeat", () => saveRepeat(post.id, rule), (r) => {
      const p = r === "ok" ? { ...post, repeat: null } : r;
      setPost(p);
      setRepeat(repeatForm(p.repeat));
      return p.repeat ? `${repeatSummary(p.repeat)}.` : "This post no longer repeats.";
    });
    if (!ok) setRepeat(repeatForm(post.repeat));
  }

  async function publishRest() {
    await run("publish", () => publishAll(unsent), (queued) => {
      const mine = queued.find((p) => p.id === postId);
      if (mine) load(mine);
      setSent((n) => n + 1);
    });
  }

  async function remove() {
    flushSync(() => setLocal(null));
    let takedown: string | null = null;
    const ok = await run(status === "published" ? "takedown" : "delete", async () => {
      const r = await deletePost(postId!);
      if (typeof r === "object" && "takedownFailed" in r) {
        takedown = r.takedownFailed;
        return "error" as const;
      }
      return r;
    }, (r) => {
      if (r === "ok") return;
      load(r);
      return `Taken down from ${platformName(r.platform)}.`;
    });
    flushSync(() => setConfirming(false));
    if (takedown !== null) {
      // brain's message says what to do, e.g. which account still has the post.
      flushSync(() => setLocal(takedown || postMessages.not_deletable));
      askRef.current?.focus();
    } else if (ok && status !== "published") router.push("/posts");
    else if (!ok) askRef.current?.focus();
  }

  // Takes the group's published posts down in one call, then shows each platform's result and the group as it now is.
  // TikTok has no delete call, so its answer is left out: the hint under the list says where to delete it.
  async function takeDownGroup() {
    flushSync(() => setAskingAll(false));
    const show = (posts: Post[]) => {
      setGroup(posts);
      const mine = posts.find((p) => p.id === postId);
      if (mine) setPost(mine);
    };
    return run("takedown-all", async () => {
      const r = await takeDownGroupCall(groupId!);
      // A call that failed as a whole (timeout, 5xx) may still have taken some posts down: read the group again.
      if (isFailure(r)) {
        const g = await listPosts({ group_id: groupId! });
        if (Array.isArray(g)) show(g);
      }
      return r;
    }, (r) => {
      show(r.posts);
      const fresh = r.results.filter((t) => t.platform !== "tiktok" && t.state !== "not_published");
      if (fresh.length === 0) return;
      // A retry says "already gone" for what the first call took down: keep the first answer.
      setDowns((old) => fresh.map((f) => (f.state === "already_gone" && old?.find((o) => o.post_id === f.post_id && o.state === "taken_down")) || f));
      setDownsShown((n) => n + 1);
    });
  }

  // Takes one version of a post down (the page's own, or another of its group); `true` when it came down.
  async function takeDownOne(p: Post) {
    flushSync(() => setLocal(null));
    let refused: string | null = null;
    const ok = await run("takedown", async () => {
      const r = await deletePost(p.id);
      if (typeof r === "object" && "takedownFailed" in r) {
        refused = r.takedownFailed;
        return "error" as const;
      }
      return r;
    }, (r) => {
      if (r === "ok") return;
      setGroup((g) => g.map((x) => (x.id === r.id ? r : x)));
      if (r.id === postId) setPost(r);
      return `Taken down from ${platformName(r.platform)}.`;
    });
    // brain's message says what to do, e.g. which account still has the post.
    if (refused !== null) flushSync(() => setLocal(refused || postMessages.not_deletable));
    return ok;
  }

  // Sends the failed accounts of a post, or of its whole group, again; the page polls until they settle.
  async function retry(p: Pick<Post, "id" | "group_id">) {
    flushSync(() => setLocal(null));
    await run("retry", () => retryPost(p), (out) => {
      setGroup((g) => g.map((x) => out.find((o) => o.id === x.id) ?? x));
      const mine = out.find((o) => o.id === postId);
      if (mine) setPost(mine);
      return "Retrying. This page updates by itself.";
    });
  }

  // Sets the cover again on a live video that went up without it.
  async function tryCover(id: string) {
    await run("cover", () => retryCover(id), (out) => {
      showPost(out);
      return out.targets.some((t) => t.cover_error) ? "The cover was not set. The reason is on this page." : "The cover is set.";
    });
  }

  function showPost(p: Post) {
    setPost((old) => (old && !isFailure(old) && old.id !== p.id ? old : p));
    setGroup((g) => g.map((x) => (x.id === p.id ? p : x)));
  }

  const inLists = post && !isFailure(post) ? post.lists : [];
  // Lists this set's post can join; one it is already in is left out, since sending it would move the post to the end.
  // With every version open, a list any of them is in is left out too.
  const listed = whole ? [...inLists, ...group.flatMap((g) => g.lists)] : inLists;
  const listChoices = lists.filter((l) => fitsList(l, setId) && !listed.some((x) => x.id === l.id));
  const editable = !status || status === "draft" || status === "scheduled";
  const mayReview = manages(user.current_team.role);
  // A member's post can't go out before an owner or admin approved it: brain answers approval_required.
  // Changing an approved one asks for approval again.
  const needsApproval = !!user.current_team.require_approval && !mayReview && !(post && !isFailure(post) && post.approval === "approved" && !dirty);
  const setQueue = queueRead?.key === setId && !isFailure(queueRead.value) ? queueRead.value : null;
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // The set's queue zone; the browser's until it is read, or when it can't be.
  const zone = setQueue ? startZone(setQueue, browserZone) : browserZone;
  // No time is typed before the set's zone is known (read, or failed to read), so none shifts after.
  const zoneKnown = !!setId && queueRead?.key === setId;
  const queue = queueKey ? setQueue : null;
  // A queue that couldn't be read leaves the button on: brain answers queue_empty if need be.
  const queueEmpty = queue?.slots.length === 0;
  // A queue with both primary and secondary slots lets the person pick which kind this post takes; the first is the default.
  const kindsHere = queue ? SLOT_KINDS.filter((k) => hasKind(queue, k)) : [];
  const split = kindsHere.length > 1;
  const slotKind: SlotKind = kindsHere.includes(slotPick) ? slotPick : (kindsHere[0] ?? "primary");
  const queueNext = queue ? (split ? nextOf(queue, slotKind)[0] : queue.next[0]) : undefined;
  const authorName = post && !isFailure(post) && post.created_by ? authors[post.created_by] : undefined;
  const setName = Array.isArray(sets) ? sets.find((s) => s.id === (post as Post | null)?.social_set_id)?.name : undefined;
  // A new post with something in it stays in its set when another one is picked in the top bar.
  const setNow = !id && !post && Array.isArray(sets) && setId ? sets.find((s) => s.id === currentSet && s.id !== setId) : undefined;
  const itsSet = Array.isArray(sets) ? sets.find((s) => s.id === setId)?.name : undefined;
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const shownProblem = local ? null : problem;
  const inSet = (p: Platform) => accounts.filter((a) => a.provider === p && a.set_ids.includes(setId));
  // A saved post keeps its platform; a new one offers each platform with an account in the set.
  // The versions the form changes together, this page's post first; fewer than two means only this post.
  const open = whole && post ? [post, ...group.filter((g) => g.id !== post.id && canEdit(g))] : [];
  const together = open.length > 1 && canEdit(open[0]!) ? open : [];
  const available: Platform[] = together.length > 1 ? together.map((g) => g.platform) : post ? [post.platform] : adding ? [adding] : publishing.filter((p) => inSet(p).length > 0);
  // A new post goes to the accounts ticked: the ones marked as default unless the person ticked others, or every account of the
  // platforms of the post a copy starts from.
  const tickedIds = (p: Platform) => {
    const all = inSet(p).map((a) => a.id);
    if (chosen && !chosen.includes(p) && !picked[p]) return [];
    const base = chosen?.includes(p) ? all : inSet(p).filter((a) => a.post_by_default !== false).map((a) => a.id);
    return picked[p]?.filter((id) => all.includes(id)) ?? base;
  };
  const selected = post ? available : available.filter((p) => tickedIds(p).length > 0);
  // TikTok has a person confirm every post, so a post with a TikTok version can't repeat.
  const hasTikTok = selected.includes("tiktok") || group.some((g) => g.platform === "tiktok");
  const threadable = selected.filter((p) => limits[p].thread);
  const noThread = selected.filter((p) => !limits[p].thread);
  // Custom text counts only while its box shows: two or more platforms, this one ticked.
  const customFor = (p: Platform) => (selected.length > 1 && selected.includes(p) ? custom[p] : undefined);
  const mainPlatforms = selected.filter((p) => customFor(p) === undefined);
  const images = links(media);
  // Own files count only while their box shows: two or more platforms, this one ticked.
  const mediaCustomFor = (p: Platform) => (selected.length > 1 && selected.includes(p) ? mediaCustom[p] : undefined);
  const mediaFor = (p: Platform) => (mediaCustomFor(p) ? links(mediaCustomFor(p)!) : images);
  // Telegram: the text is too long for a caption, so it follows the media as a reply.
  const tgApart = selected.includes("telegram") && telegramTextApart(customFor("telegram") ?? body, mediaFor("telegram").length);
  const mediaMain = selected.filter((p) => mediaCustomFor(p) === undefined);
  const parts = thread.map((p) => ({ ...p, media: links(p.media), media_alt: altOut(links(p.media), alts, !!postId) }));
  // The accounts `p` goes to when some are unticked; null for every one, which an edit must send to clear a pick.
  const accountIdsFor = (p: Platform) => {
    // Until the accounts are read, the pick stands as loaded, so an early save keeps it.
    if (!accountsLoaded) return picked[p] ?? null;
    const all = inSet(p).map((a) => a.id);
    const on = post ? picked[p]?.filter((id) => all.includes(id)) : tickedIds(p);
    return on && on.length < all.length ? on : null;
  };
  const toggleAccount = (p: Platform, id: string) => {
    const all = inSet(p).map((a) => a.id);
    const on = picked[p]?.filter((x) => all.includes(x)) ?? all;
    const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id];
    setPicked((old) => ({ ...old, [p]: next }));
  };
  // One platform's post: its own text if customized, and the thread only where it can post one.
  const entry = (p: Platform) => ({
    // An edit sends null to clear a pick; a new post leaves it out, which is the same.
    account_ids: accountIdsFor(p) ?? (postId ? null : undefined),
    body: customFor(p) ?? body,
    media: mediaFor(p),
    media_alt: altOut(mediaFor(p), alts, !!postId),
    thread: limits[p].thread ? parts : [],
    first_comment: commentText(p).trim() ? commentText(p) : undefined,
    cover: coverFor(p),
    tiktok: p === "tiktok" ? tiktokOut : undefined,
    youtube: p === "youtube" ? { privacy: ytPrivacy } : undefined,
    pinterest: p === "pinterest" ? pinOut(pinFor) : undefined,
    instagram: trialFor(p),
  });
  // Pinterest: the accounts the pin goes to, and the settings as sent. A board is picked only for one account:
  // a board belongs to an account, so with several each pin goes to its account's default board.
  const pinAccounts = (() => {
    const all = inSet("pinterest");
    const on = accountIdsFor("pinterest");
    return on ? all.filter((a) => on.includes(a.id)) : all;
  })();
  const pinFor: PinForm = pinAccounts.length === 1 ? pin : { ...pin, board: "" };
  // TikTok: the account's creator info (null while it loads), and the settings as sent. A photo post has no duet or
  // stitch, and an interaction the creator turned off in TikTok stays off.
  const creator = creatorRead?.key === ttKey && ttKey ? creatorRead.value : null;
  const tt = creator && !isFailure(creator) ? creator : null;
  const oneVideo = (list: string[]) => list.length === 1 && !/\.(jpe?g|png|gif|webp)([?#]|$)/i.test(list[0]!);
  const ttMedia = mediaFor("tiktok");
  const photosOnly = ttMedia.length > 0 && ttMedia.every((m) => /\.(jpe?g|png|gif|webp)([?#]|$)/i.test(m));
  const tiktokOut: TikTokSettings = {
    ...tiktok,
    privacy_level: tt?.privacy_level_options.includes(tiktok.privacy_level ?? "") ? tiktok.privacy_level : null,
    allow_comment: tiktok.allow_comment && !tt?.comment_disabled,
    allow_duet: tiktok.allow_duet && !photosOnly && !tt?.duet_disabled,
    allow_stitch: tiktok.allow_stitch && !photosOnly && !tt?.stitch_disabled,
    your_brand: tiktok.commercial_content && tiktok.your_brand,
    branded_content: tiktok.commercial_content && tiktok.branded_content,
  };
  // The guidelines have the publish button disabled, with the reason on hover, while the account cannot post, the video is longer than the
  // account may post, or the disclosure is on with neither box ticked. A draft may still be saved with a long video.
  const ttVideo = selected.includes("tiktok") && oneVideo(ttMedia) ? ttMedia[0]! : null;
  const ttLong = tt && ttVideo ? tiktokTooLong(videoRead?.url === ttVideo ? videoRead.seconds : null, tt.max_video_post_duration_sec) : null;
  const ttStop = !selected.includes("tiktok") || !tt
    ? null
    : !tt.can_post
      ? `${tt.reason ?? "TikTok does not let this account post right now."} Try again later.`
      : // Asked on its own: checkTikTok names the first problem only, so a privacy level not chosen yet would hide this one.
        tiktokOut.commercial_content && !tiktokOut.your_brand && !tiktokOut.branded_content
        ? "You need to indicate if your content promotes yourself, a third party, or both."
        : ttLong;
  const stopped = ttStop ? { title: ttStop, style: { cursor: "not-allowed" } } : {};
  // What stops a TikTok post from being saved: the account is not read or cannot post now, or TikTok's rules.
  function tiktokProblem(): ReactNode {
    if (creator === null) return "The TikTok account is still loading. Try again in a moment.";
    if (!tt) return `The TikTok account couldn't be read. ${problemText(creator as Failure, postMessages)}`;
    if (!tt.can_post) return `${tt.reason ?? "TikTok does not let this account post right now."} Try again later.`;
    const bad = checkTikTok(tiktokOut);
    return bad ? platformProblem("tiktok", bad) : null;
  }
  // The cover is offered while exactly one link is attached (a cover belongs to one video) that is not
  // plainly an image, and a ticked platform takes one. brain checks the file once it downloads it.
  const coverable = selected.filter((p) => limits[p].cover);
  const noCover = selected.filter((p) => !limits[p].cover);
  // A platform with its own media gets the cover only if that media is one video.
  const covered = coverable.filter((p) => oneVideo(mediaFor(p)));
  const noVideo = coverable.filter((p) => !covered.includes(p));
  const coverShown = covered.length > 0;
  // A trial reel is an Instagram Reel: offered, and sent, only while Instagram's media is one video .
  const reel = selected.includes("instagram") && oneVideo(mediaFor("instagram"));
  const trialFor = (p: Platform) => (p === "instagram" && reel && trial ? { trial_reel: trial } : undefined);
  const coverFor = (p: Platform) => (cover.trim() && limits[p].cover && oneVideo(mediaFor(p)) ? cover.trim() : undefined);
  // The first comment goes where the platform can post one; customized text counts only while its box shows.
  const commentable = selected.filter((p) => limits[p].comment !== null);
  const noComment = selected.filter((p) => limits[p].comment === null);
  const commentCustomFor = (p: Platform) => (commentable.length > 1 && commentable.includes(p) ? commentCustom[p] : undefined);
  const commentText = (p: Platform) => (limits[p].comment === null ? "" : (commentCustomFor(p) ?? comment));
  const commentMain = commentable.filter((p) => commentCustomFor(p) === undefined);
  // Shared images must fit every chosen platform.
  const cap = (list: Platform[]) => (list.length ? Math.min(...list.map((p) => limits[p].media)) : limits.bluesky.media);
  // Tabs show with two or more platforms; with one, its settings sit on the one form.
  const tabbed = selected.length > 1;
  const active: Tab = tabbed && tab !== "all" && selected.includes(tab) ? tab : "all";
  const place = (p: Platform, own: boolean, ownField: string, sharedField: string) => (own ? { tab: p, field: ownField } : { tab: "all" as const, field: sharedField });
  const mediaProblems: Issue[] = selected.flatMap((p) => {
    const files = mediaFor(p);
    const where = { platform: p, inline: true, ...place(p, mediaCustomFor(p) !== undefined, `media-${p}`, "media-shared") };
    if ((p === "instagram" || p === "youtube" || p === "tiktok" || p === "pinterest") && files.length === 0) return [{ ...where, text: platformProblem(p, "media_required") }];
    if (files.length > limits[p].media) return [{ ...where, text: platformProblem(p, "too_many_images") }];
    // Hints only: brain reads the files when the post is saved and has the last word.
    const bad = checkMediaTypes(files, p) ?? (coverFor(p) ? coverTypeHint(coverFor(p)!, p) : null);
    return bad ? [{ ...where, text: platformProblem(p, bad) }] : [];
  });
  // YouTube's title is the first line of its text, which brain refuses to leave out or to hold < or >.
  const ytBody = selected.includes("youtube") ? (customFor("youtube") ?? body) : null;
  const ytWhere = { platform: "youtube" as const, inline: true, ...place("youtube", customFor("youtube") !== undefined, "post-body-youtube", "post-body") };
  const textProblems: Issue[] =
    ytBody === null
      ? []
      : [
          ...(youtubeText(ytBody).title ? [] : [{ ...ytWhere, text: "YouTube needs a title: write it as the first line of the post." }]),
          ...(/[<>]/.test(ytBody) ? [{ ...ytWhere, text: platformProblem("youtube", "invalid_text") }] : []),
        ];
  // Over the limit in what goes out: a long link behind a short one costs only the short one.
  const over = (p: Platform, text: string) => overLimit(p, textMeasured(p, text, shortLinks, xLong), xLong);
  const tooLong: Issue[] = selected.flatMap((p) =>
    over(p, customFor(p) ?? body) ? [{ platform: p, inline: false, text: platformProblem(p, "too_long", xLong), ...place(p, customFor(p) !== undefined, `post-body-${p}`, "post-body") }] : [],
  );
  const commentLong: Issue[] = commentable.flatMap((p) =>
    commentOver(p, commentText(p), shortLinks) ? [{ platform: p, inline: false, text: platformProblem(p, "first_comment_too_long"), ...place(p, commentCustomFor(p) !== undefined, `post-comment-${p}`, "post-comment") }] : [],
  );
  // TikTok's own blockers, once its account is read (tiktokProblem says the same on save).
  const ttBad = !selected.includes("tiktok") || creator === null ? null : !tt ? "The TikTok account couldn't be read." : !tt.can_post ? `${tt.reason ?? "TikTok does not let this account post right now."} Try again later.` : checkTikTok(tiktokOut) ? platformProblem("tiktok", checkTikTok(tiktokOut)!) : ttLong;
  const ttIssues: Issue[] = ttBad ? [{ platform: "tiktok", inline: false, text: ttBad, tab: tabbed ? "tiktok" : "all", field: "tiktok-privacy" }] : [];
  // Pinterest's own blockers: the title, the link, and a board when neither the pin nor its account names one.
  const pinWhere = { platform: "pinterest" as const, inline: false, tab: tabbed ? ("pinterest" as const) : ("all" as const) };
  const pinIssues: Issue[] = !selected.includes("pinterest")
    ? []
    : [
        ...(pinTitleOk(pin.title) ? [] : [{ ...pinWhere, field: "pinterest-title", text: platformProblem("pinterest", "pinterest_title_too_long") }]),
        ...(pinLinkOk(pin.link) ? [] : [{ ...pinWhere, field: "pinterest-link", text: platformProblem("pinterest", "invalid_pinterest_link") }]),
        ...(pinAccounts.length > 0 && pinNeedsBoard(pinFor, pinAccounts) ? [{ ...pinWhere, field: pinAccounts.length === 1 ? "pinterest-board" : "pinterest-title", text: platformProblem("pinterest", "pinterest_board_required") }] : []),
      ];
  const issues = [...textProblems, ...mediaProblems, ...tooLong, ...commentLong, ...ttIssues, ...pinIssues];
  const shown = active !== "all" ? active : selected[0];
  const others = group.filter((g) => g.id !== postId);
  // The group with this page's own post as it now stands, and the posts still up.
  const members = group.map((g) => (post && g.id === post.id ? post : g));
  const live = members.filter((g) => g.status === "published" && g.platform !== "tiktok");
  // Another post's TikTok version: this page's own shows the same hint under its Take down.
  const tiktokUp = members.some((g) => g.id !== postId && g.status === "published" && g.platform === "tiktok");
  const left = (downs ?? []).filter((d) => d.state === "failed");
  const downNames = (downs ?? []).filter((d) => d.state === "taken_down").map((d) => d.platform);

  // As it goes out: with short links on, each link shows as the short link that takes its place.
  const asSent = (t: string) => textOut(shown ?? "bluesky", t, shortLinks, xLong);
  const written = shown ? [{ body: entry(shown).body, media: entry(shown).media, media_alt: entry(shown).media_alt }, ...entry(shown).thread] : [{ body, media: images, media_alt: altList(images, alts) }];
  const preview = (
    <Preview
      posts={written.map((p) => ({ ...p, body: asSent(p.body) }))}
      platform={shown ?? "bluesky"}
      account={shown ? (inSet(shown).find((a) => (accountIdsFor(shown) ?? [a.id]).includes(a.id)) ?? inSet(shown)[0]) : undefined}
    />
  );

  // The versions that can still change fit one form when they are in one set, saved for the same time, and share
  // what the form has only one of: the thread and the cover.
  const changeable = members.filter(canEdit);
  const threaded = changeable.filter((g) => limits[g.platform].thread);
  const fits =
    !!post &&
    canEdit(post) &&
    changeable.length > 1 &&
    changeable.every((g) => g.status === post.status && g.scheduled_at === post.scheduled_at && g.social_set_id === post.social_set_id) &&
    threaded.every((g) => same(g.thread ?? [], threaded[0]!.thread ?? [])) &&
    new Set(changeable.filter((g) => limits[g.platform].cover && oneVideo(g.media)).map((g) => g.cover ?? "")).size <= 1;
  // Every version of a post made for several platforms, so the whole post is one click apart.
  const dropFirst = (go: () => void) => (dirty ? setDropping({ go }) : go());
  // Another version's link: asked first while this one has unsaved changes. A new tab leaves this page alone.
  const toVersion = (g: Post) => (e: MouseEvent) => {
    if (!dirty || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    dropFirst(() => {
      load(post!);
      router.push(`/posts/${postRef(g)}`);
    });
  };
  const versions = others.length > 0 && (
    <nav aria-label="Versions of this post" className="grid gap-2">
      <p className="text-sm text-ink-soft">This post has {members.length} versions, one for each platform. Pick one to see or change it.</p>
      <ul className="flex flex-wrap gap-2">
        {members.map((g) => {
          const mark = (
            <>
              <PlatformMark platform={g.platform} className="size-4" named />
              <StatusBadge status={g.status} />
            </>
          );
          const box = "flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold";
          return (
            <li key={g.id}>
              {/* The open version is not a link: following it would reload the page and drop unsaved changes. */}
              {g.id === postId ? (
                <span aria-current="page" className={`${box} border-ink`}>
                  {mark}
                </span>
              ) : (
                <Link href={`/posts/${postRef(g)}`} onClick={toVersion(g)} className={`${box} border-ink/10 hover:bg-ink/5`}>
                  {mark}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {together.length > 1 ? (
        <button type="button" className="btn btn-secondary btn-sm justify-self-start" disabled={busy !== null} onClick={() => dropFirst(() => load(post!))}>
          Change only the {platformName(post!.platform)} version
        </button>
      ) : (
        fits && (
          <button type="button" className="btn btn-secondary btn-sm justify-self-start" disabled={busy !== null} onClick={() => dropFirst(() => loadTogether(post!, changeable))}>
            Change all {changeable.length} versions together
          </button>
        )
      )}
    </nav>
  );

  // The platforms of the set this post has no version for. A set or its accounts not read yet offers none.
  const more = post && editable ? publishing.filter((p) => inSet(p).length > 0 && p !== post.platform && !group.some((g) => g.platform === p && g.status !== "deleted")) : [];
  const addPlatform = more.length > 0 && (
    <div className="justify-self-start">
      <ActionMenu
        label="Add a platform"
        side="left"
        className="btn btn-secondary btn-sm"
        trigger={
          <>
            <Icon name="plus" className="size-4" />
            Add a platform
          </>
        }
      >
        {more.map((p) => (
          <Link
            key={p}
            href={`/posts/new?from=${postNumber}&add=${p}`}
            className={menuItem}
            onClick={(e) => {
              if (!dirty || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              dropFirst(() => {
                load(post!);
                router.push(`/posts/new?from=${postNumber}&add=${p}`);
              });
            }}
          >
            <PlatformMark platform={p} named className="size-4" />
          </Link>
        ))}
      </ActionMenu>
    </div>
  );

  const siblings = others.length > 0 && (
    <section aria-labelledby="group-heading" className="grid gap-3">
      <h2 id="group-heading" className="font-display text-lg font-extrabold tracking-tight">
        Same post on other platforms
      </h2>
      <ul className="card divide-y divide-ink/10">
        {others.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <PlatformMark platform={g.platform} className="size-5" />
            <Link href={`/posts/${postRef(g)}`} onClick={toVersion(g)} className="min-w-0 flex-1 font-bold hover:underline">
              {platformName(g.platform)} post
            </Link>
            <StatusBadge status={g.status} />
            {g.targets
              .filter((t) => t.remote_url && t.status === "published")
              .map((t) => (
                <a key={t.id} href={t.remote_url!} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                  View on {platformName(g.platform)}
                  <Icon name="external" className="size-4" />
                </a>
              ))}
          </li>
        ))}
      </ul>
      {live.length > 0 &&
        (askingAll ? (
          <div className="card grid gap-3 p-4">
            <p id="remove-all-q">
              Take {live.length === 1 ? "this post" : `these ${live.length} posts`} down from {names(live.map((g) => g.platform))}? {live.length === 1 ? "It stays" : "They stay"} here as taken down.
            </p>
            <div className="flex flex-wrap gap-2">
              <button ref={confirmAllRef} type="button" className="btn btn-primary btn-sm" aria-describedby="remove-all-q" disabled={busy !== null} onClick={takeDownGroup}>
                Yes, take {live.length === 1 ? "it" : "them all"} down
              </button>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  flushSync(() => setAskingAll(false));
                  askAllRef.current?.focus();
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button ref={askAllRef} type="button" className="btn btn-quiet btn-danger btn-sm justify-self-start" disabled={busy !== null} onClick={() => setAskingAll(true)}>
            <Icon name="trash" className="size-4" />
            {busy === "takedown-all" ? "Taking down..." : "Take down all"}
          </button>
        ))}
      {tiktokUp && <p className="hint">TikTok does not let other apps delete a post. Delete it in the TikTok app.</p>}
      {downs && (
        <div key={downsShown} ref={downsRef} tabIndex={-1} role={left.length ? "alert" : "status"} className="card grid gap-3 p-4">
          <p className="font-bold">
            {downNames.length > 0 && `Taken down from ${names(downNames)}. `}
            {left.length > 0 ? `Still to take down: ${names(left.map((d) => d.platform))}.` : downNames.length === 0 && "Those posts were already gone."}
          </p>
          <ul className="grid gap-1 text-sm">
            {downs.map((d) => (
              <li key={d.post_id}>
                <PlatformMark platform={d.platform} named />: {d.state === "taken_down" ? "taken down" : d.state === "already_gone" ? "already gone" : d.message || "could not be taken down"}
              </li>
            ))}
          </ul>
          {left.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null} onClick={takeDownGroup}>
                {busy === "takedown-all" ? "Taking down..." : `Retry ${names(left.map((d) => d.platform))}`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );

  // TikTok gives apps no way to delete a post, so there is nothing to confirm: say where to do it.
  const noTakedown = status === "published" && post?.platform === "tiktok";
  const confirm = noTakedown ? (
    <p className="hint">TikTok does not let other apps delete a post. Delete it in the TikTok app.</p>
  ) : confirming ? (
    <div className="card grid gap-3 p-4">
      <p id="remove-q">
        {status === "published" ? `Take this post down from ${platformName(post!.platform)}? It stays here as taken down.` : "Delete this post? This can't be undone."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button ref={confirmRef} type="button" className="btn btn-primary btn-sm" aria-describedby="remove-q" disabled={busy !== null} onClick={remove}>
          {busy === "takedown" ? "Taking down..." : busy === "delete" ? "Deleting..." : status === "published" ? "Yes, take it down" : "Yes, delete"}
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          disabled={busy !== null}
          onClick={() => {
            flushSync(() => setConfirming(false));
            askRef.current?.focus();
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  ) : (
    <button ref={askRef} type="button" className="btn btn-quiet btn-danger btn-sm justify-self-start" disabled={busy !== null} onClick={() => setConfirming(true)}>
      <Icon name="trash" className="size-4" />
      {status === "published" ? "Take down" : "Delete"}
    </button>
  );

  const messages = (
    <>
      {local && (
        <p role="alert" className="waitlist-error">
          {local}
        </p>
      )}
      <Status notice problem={shownProblem} done={done} overrides={postMessages} />
      {unsent.length > 0 && (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <p className="min-w-0 flex-1">
            Not published yet on {names(unsent.map((u) => group.find((g) => g.id === u)?.platform ?? "").filter(Boolean))}.
            {editable ? " Publish now sends them too." : ""}
          </p>
          {!editable && (
            <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null} onClick={publishRest}>
              <Icon name="send" className="size-4" />
              {busy === "publish" ? "Publishing..." : "Publish the rest"}
            </button>
          )}
        </div>
      )}
    </>
  );

  // A saved post, read-only or not, starts a new one with its content.
  const duplicate = postId && (
    <Link href={`/posts/new?from=${postNumber}`} className="btn btn-secondary btn-sm justify-self-start">
      <Icon name="copy" className="size-4" />
      Duplicate
    </Link>
  );

  if (!editable && post) {
    return (
      <PostDetail
        post={post}
        members={members.length > 0 ? members : [post]}
        zone={zone}
        setName={setName}
        author={authorName}
        accounts={accounts}
        messages={messages}
        pollNote={pollNote}
        statusRef={statusRef}
        busy={busy}
        downs={downs}
        downsShown={downsShown}
        onPost={showPost}
        onRetry={retry}
        onRetryCover={tryCover}
        onTakeDown={takeDownOne}
        onTakeDownAll={takeDownGroup}
      />
    );
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const mode = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value as "draft" | "schedule" | "publish" | "queue";
    save(mode || "draft");
  }

  // Ctrl or Cmd + S saves (never the browser's Save dialog); Ctrl or Cmd + Enter in a text box schedules
  // when a time is set and otherwise moves to the Publish at field. A held key and a save on its way do nothing more.
  function onKeys(e: KeyboardEvent<HTMLFormElement>) {
    // Enter in a one-line field presses Save draft, which would drop the time: with one set, or being typed, it does nothing.
    if (e.key === "Enter" && e.target instanceof HTMLInputElement && (at || status === "scheduled" || e.target.id === "post-at")) return e.preventDefault();
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const key = e.key.toLowerCase();
    if (key !== "s" && !(key === "enter" && e.target instanceof HTMLTextAreaElement)) return;
    e.preventDefault();
    if (e.repeat || busy !== null) return;
    // A scheduled post keeps its time: saving it as a draft here would silently unschedule it.
    if (key === "s") return void save(status === "scheduled" && at ? "schedule" : "draft");
    if (at) return void save("schedule");
    flushSync(() => setScheduleOpen(true));
    document.getElementById("post-at")?.focus();
  }

  function addPart() {
    flushSync(() => setThread((list) => [...list, { body: "", media: [] }]));
    partRefs.current[thread.length]?.focus();
  }

  function removePart(i: number) {
    flushSync(() => setThread((list) => list.filter((_, j) => j !== i)));
    addPartRef.current?.focus();
  }

  function customize(p: Platform) {
    flushSync(() => setCustom((c) => ({ ...c, [p]: body })));
    document.getElementById(`post-body-${p}`)?.focus();
  }

  function customizeMedia(p: Platform) {
    flushSync(() => setMediaCustom((c) => ({ ...c, [p]: media })));
    document.getElementById(`media-${p}`)?.focus();
  }

  function uncustomizeMedia(p: Platform) {
    flushSync(() => setMediaCustom((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== p))));
    document.getElementById(`media-customize-${p}`)?.focus();
  }

  function customizeComment(p: Platform) {
    flushSync(() => setCommentCustom((c) => ({ ...c, [p]: comment })));
    document.getElementById(`post-comment-${p}`)?.focus();
  }

  function uncustomizeComment(p: Platform) {
    flushSync(() => setCommentCustom((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== p))));
    document.getElementById(`comment-customize-${p}`)?.focus();
  }

  function uncustomize(p: Platform) {
    flushSync(() => setCustom((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== p))));
    document.getElementById(`customize-${p}`)?.focus();
  }

  // Opens a tab and moves focus to it (or to `focus`), for the arrow keys and the notes that link to a tab.
  function openTab(to: Tab, focus = `tab-${to}`) {
    flushSync(() => setTab(to));
    document.getElementById(`tab-${to}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    document.getElementById(focus)?.focus();
  }

  // The ARIA tabs pattern: Left and Right move along the strip, Home and End go to its ends.
  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    const keys: Tab[] = ["all", ...selected];
    const i = keys.indexOf(active);
    const j = e.key === "ArrowRight" ? (i + 1) % keys.length : e.key === "ArrowLeft" ? (i - 1 + keys.length) % keys.length : e.key === "Home" ? 0 : e.key === "End" ? keys.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    openTab(keys[j]!);
  }

  function goToIssue(i: Issue) {
    flushSync(() => {
      setTab(i.tab);
      setIssuesOpen(false);
    });
    (document.getElementById(i.field) ?? document.getElementById(`tab-${i.tab}`))?.focus();
  }

  const issueList = (list: Issue[]) =>
    list.length > 0 && (
      <ul className="grid gap-1">
        {list.map((m, i) => (
          <li key={i} className="waitlist-error">
            {m.text}
          </li>
        ))}
      </ul>
    );

  // On the All tab, a platform with its own text, media or first comment says so and links to its tab.
  const customized = tabbed
    ? selected.flatMap((p) => {
        const what = [customFor(p) !== undefined && "text", mediaCustomFor(p) !== undefined && "media", commentCustomFor(p) !== undefined && "first comment"].filter((w): w is string => !!w);
        return what.length ? [{ p, what }] : [];
      })
    : [];
  const ownRow = "flex flex-wrap items-center justify-between gap-x-3 gap-y-1";

  const shared = (
    <>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <label htmlFor="post-body" className="label">
              Post
            </label>
            <Tip label="the keyboard shortcuts" id="post-keys">
              <p>
                <kbd className="font-sans font-bold">Ctrl</kbd> or <kbd className="font-sans font-bold">Cmd</kbd> + <kbd className="font-sans font-bold">Enter</kbd> schedules, + <kbd className="font-sans font-bold">S</kbd> saves the draft.
              </p>
            </Tip>
          </span>
          <SnippetMenu target="post-body" label="Post" value={body} onChange={setBody} />
        </div>
        <textarea
          id="post-body"
          rows={6}
          className="field resize-y"
          placeholder="What do you want to say?"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-invalid={mainPlatforms.some((p) => over(p, body)) || undefined}
          aria-describedby="post-count post-keys"
        />
        <Counts id="post-count" text={body} platforms={mainPlatforms} xLong={xLong} short={shortLinks} alerts />
        <WritingHelp
          text={body}
          platforms={mainPlatforms}
          limitOf={(p) => charLimit(p, xLong)}
          onUse={setBody}
          onUseFor={selected.length > 1 ? (p, t) => setCustom((c) => ({ ...c, [p]: t })) : null}
          onAppend={(t) => setBody((b) => (b.trim() ? `${b.trimEnd()}\n\n${t}` : t))}
        />
        {!tabbed && selected[0] === "youtube" && <YouTubeNote />}
        {!tabbed && tgApart && <TelegramNote />}
        {customized.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {customized.map(({ p, what }) => (
              <li key={p}>
                <button type="button" className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-ink-soft ring-1 ring-[var(--line)] hover:bg-ink/5 hover:text-ink" onClick={() => openTab(p)}>
                  <Icon name="edit" className="size-3" />
                  Custom {new Intl.ListFormat("en", { type: "conjunction" }).format(what)} on {platformName(p)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <MediaWarningNote posts={group.length ? group : post && !isFailure(post) ? [post] : []} />
      <ImageLinks media={media} alts={alts} onAlts={setAlts} max={cap(mediaMain)} platforms={mediaMain} onChange={setMedia} onUploading={onUploading} />
      {issueList(issues.filter((i) => i.inline && i.tab === "all"))}
      {coverShown && (
        <fieldset className="grid gap-2">
          <legend className="sr-only">Cover image</legend>
          <label className="grid gap-1 text-sm font-bold">
            <span>Cover image link</span>
            <input type="url" inputMode="url" placeholder="https://" className="field font-normal" value={cover} onChange={(e) => setCover(e.target.value)} aria-describedby="post-cover-note" />
          </label>
          <Tip label="the cover image" id="post-cover-note">
            <p>Optional: an image for the video.</p>
            <p>
            {covered.map((p) => `${platformName(p)} takes ${coverTypes[p]}`).join("; ")}.
            {covered.some((p) => p !== "instagram") && " Facebook and YouTube set it after the video is live (YouTube needs a verified channel); if that fails, the post stays up and says why."}
            {noCover.length > 0 && ` ${names(noCover)} can't take one${noCover.includes("tiktok") ? " (TikTok can only pick a frame of the video)" : ""}, so ${noCover.length > 1 ? "they get" : "it gets"} none.`}
            {noVideo.length > 0 && ` ${names(noVideo)} ${noVideo.length > 1 ? "have" : "has"} no single video here, so ${noVideo.length > 1 ? "they get" : "it gets"} none.`}
            </p>
          </Tip>
        </fieldset>
      )}
      {commentable.length > 0 && (
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1">
              <label htmlFor="post-comment" className="label">
                First comment
              </label>
              <Tip label="the first comment" id="post-comment-note">
                <p>
                  Posted once, right after the post goes live.
                  {noComment.length > 0 && ` ${names(noComment)} can't post one, so ${noComment.length > 1 ? "they get" : "it gets"} none.`}
                </p>
              </Tip>
            </span>
            <SnippetMenu target="post-comment" label="First comment" value={comment} onChange={setComment} />
          </div>
          <textarea
            id="post-comment"
            rows={2}
            className="field resize-y"
            placeholder="Optional: sources, caveats, a link"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            aria-invalid={commentMain.some((p) => commentOver(p, comment, shortLinks)) || undefined}
            aria-describedby="post-comment-note post-comment-count"
          />
          <CommentCounts id="post-comment-count" text={comment} platforms={commentMain} short={shortLinks} />
        </div>
      )}
      {Array.isArray(teamLabels) && teamLabels.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="label">
            Labels
            <Tip label="labels" className="ml-1">
              <p>For finding the post again. A label never changes how it publishes.</p>
            </Tip>
          </legend>
          <LabelPicker labels={teamLabels} picked={labelIds} onChange={(ids) => (setLabelIds(ids), setLabelsTouched(true))} />
        </fieldset>
      )}
      <UtmPanel form={utm} onChange={setUtm} team={teamUtm(user.current_team)} texts={selected.map((p) => ({ platform: p, text: customFor(p) ?? body }))} listId={listChoices.some((l) => l.id === listId) ? listId : undefined} />
      <ShortLinksToggle on={shortLinks} onChange={setShortLinks} team={!!user.current_team.short_links} />
      {threadable.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="label">
            Thread
            <Tip label="threads" className="ml-1">
              <p>
                Follow-up posts go out as replies.
                {noThread.length > 0 && ` ${names(noThread)} can't post threads, so ${noThread.length > 1 ? "they get" : "it gets"} only the first post.`}
              </p>
            </Tip>
          </legend>
          {thread.length > 0 && (
            <ol className="grid gap-3">
              {thread.map((p, i) => {
                const partOver = threadable.some((x) => charCount(x, textMeasured(x, p.body, shortLinks, xLong)) > charLimit(x, xLong));
                return (
                  <li key={i} className="grid gap-1 border-l-2 border-[var(--line)] pl-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`post-part-${i}`} className="text-sm font-bold">
                        Post {i + 2}
                      </label>
                      <button type="button" className="icon-btn" aria-label={`Remove post ${i + 2}`} onClick={() => removePart(i)}>
                        <Icon name="close" className="size-4" />
                      </button>
                    </div>
                    <textarea
                      id={`post-part-${i}`}
                      ref={(el) => {
                        partRefs.current[i] = el;
                      }}
                      rows={3}
                      className="field resize-y"
                      value={p.body}
                      onChange={(e) => setThread((list) => list.map((v, j) => (j === i ? { ...v, body: e.target.value } : v)))}
                      aria-invalid={partOver || undefined}
                      aria-describedby={`post-part-${i}-count`}
                    />
                    <Counts id={`post-part-${i}-count`} text={p.body} platforms={threadable} xLong={xLong} short={shortLinks} />
                    <ImageLinks media={p.media} alts={alts} onAlts={setAlts} max={cap(threadable)} post={i + 2} onChange={(m) => setThread((list) => list.map((v, j) => (j === i ? { ...v, media: m } : v)))} onUploading={onUploading} />
                  </li>
                );
              })}
            </ol>
          )}
          {thread.length < MAX_PARTS && (
            <button ref={addPartRef} type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={addPart}>
              <Icon name="plus" className="size-4" />
              Add to thread
            </button>
          )}
        </fieldset>
      )}
    </>
  );

  // A platform's own settings: on its tab, or on the one form when it is the only platform.
  const settings = (p: Platform) => (
    <>
      {p === "youtube" && (
        <div className="grid gap-1.5">
          <label htmlFor="youtube-privacy" className="label">
            YouTube visibility
          </label>
          <select id="youtube-privacy" className="field justify-self-start" value={ytPrivacy} onChange={(e) => setYtPrivacy(e.target.value as YouTubePrivacy)}>
            {(Object.keys(youtubePrivacyName) as YouTubePrivacy[]).map((v) => (
              <option key={v} value={v}>
                {youtubePrivacyName[v]}
              </option>
            ))}
          </select>
        </div>
      )}
      {p === "instagram" && reel && (
        <fieldset className="grid gap-1.5" aria-describedby="trial-reel-note">
          <legend className="sr-only">Instagram trial reel</legend>
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" checked={trial !== null} onChange={(e) => setTrial(e.target.checked ? "SS_PERFORMANCE" : null)} />
            Trial reel
          </label>
          <p id="trial-reel-note" className="hint">
            Instagram shows a trial reel first only to people who don&apos;t follow the account. If Instagram does not allow trial reels for this app yet, the post fails with its message and nothing is posted: turn this off to post a normal Reel.
          </p>
          {trial !== null &&
            (Object.keys(trialReelName) as TrialReel[]).map((v) => (
              <label key={v} className="flex items-start gap-2.5 text-sm">
                <input type="radio" name="trial-reel" className="mt-1" checked={trial === v} onChange={() => setTrial(v)} />
                <span>
                  {trialReelName[v]}
                  {v === "MANUAL" && <span className="hint block">Share it to followers in the Instagram app: Instagram has no way to do that from here.</span>}
                </span>
              </label>
            ))}
        </fieldset>
      )}
      {p === "pinterest" && <PinterestPanel accounts={pinAccounts} settings={pin} onChange={setPin} />}
      {p === "tiktok" && <TikTokPanel creator={creator} settings={tiktokOut} onChange={setTikTok} photosOnly={photosOnly} onRetry={() => setCreatorTry((n) => n + 1)} />}
    </>
  );

  // One platform's tab: its own text, media and first comment in place of the shared ones, and its settings.
  const own = (p: Platform) => {
    const name = platformName(p);
    return (
      <>
        {custom[p] === undefined ? (
          <div className="grid gap-1.5">
            <div className={ownRow}>
              <p className="hint">Text: the shared post.</p>
              <button id={`customize-${p}`} type="button" className="btn btn-secondary btn-sm" onClick={() => customize(p)}>
                <Icon name="edit" className="size-4" />
                Customize for {name}
              </button>
            </div>
            <Counts id={`post-count-${p}`} text={body} platforms={[p]} xLong={xLong} short={shortLinks} alerts />
          </div>
        ) : (
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`post-body-${p}`} className="label">
                {name} text
              </label>
              <span className="flex items-center gap-1">
                <SnippetMenu target={`post-body-${p}`} label={`${name} text`} value={custom[p]!} onChange={(v) => setCustom((c) => ({ ...c, [p]: v }))} />
                <button type="button" className="icon-btn" aria-label={`Use the main post on ${name}`} onClick={() => uncustomize(p)}>
                  <Icon name="close" className="size-4" />
                </button>
              </span>
            </div>
            <textarea
              id={`post-body-${p}`}
              rows={6}
              className="field resize-y"
              value={custom[p]}
              onChange={(e) => setCustom((c) => ({ ...c, [p]: e.target.value }))}
              aria-invalid={over(p, custom[p]!) || undefined}
              aria-describedby={`post-body-${p}-count`}
            />
            <Counts id={`post-body-${p}-count`} text={custom[p]!} platforms={[p]} xLong={xLong} short={shortLinks} alerts />
          </div>
        )}
        {p === "youtube" && <YouTubeNote />}
        {p === "telegram" && tgApart && <TelegramNote />}
        {mediaCustom[p] === undefined ? (
          <div className="grid gap-1">
            <div className={ownRow}>
              <p className="hint">Media: the shared {images.length === 1 ? "file" : `${images.length || "no"} files`}.</p>
              <button id={`media-customize-${p}`} type="button" className="btn btn-secondary btn-sm" onClick={() => customizeMedia(p)}>
                <Icon name="image" className="size-4" />
                Different media for {name}
              </button>
            </div>
            <p className="hint">{mediaRule(p)}</p>
          </div>
        ) : (
          <ImageLinks media={mediaCustom[p]!} alts={alts} onAlts={setAlts} max={limits[p].media} own={p} onChange={(m) => setMediaCustom((c) => ({ ...c, [p]: m }))} onClose={() => uncustomizeMedia(p)} onUploading={onUploading} />
        )}
        {issueList(issues.filter((i) => i.inline && i.platform === p))}
        {limits[p].comment === null ? (
          comment.trim() && <p className="hint">{name} can&apos;t post a first comment, so it gets none.</p>
        ) : commentable.length < 2 ? null : commentCustom[p] === undefined ? (
          <div className="grid gap-1.5">
            <div className={ownRow}>
              <p className="hint">First comment: the shared one.</p>
              <button id={`comment-customize-${p}`} type="button" className="btn btn-secondary btn-sm" onClick={() => customizeComment(p)}>
                <Icon name="edit" className="size-4" />
                Customize the first comment for {name}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`post-comment-${p}`} className="label">
                {name} first comment
              </label>
              <span className="flex items-center gap-1">
                <SnippetMenu target={`post-comment-${p}`} label={`${name} first comment`} value={commentCustom[p]!} onChange={(v) => setCommentCustom((c) => ({ ...c, [p]: v }))} />
                <button type="button" className="icon-btn" aria-label={`Use the main first comment on ${name}`} onClick={() => uncustomizeComment(p)}>
                  <Icon name="close" className="size-4" />
                </button>
              </span>
            </div>
            <textarea
              id={`post-comment-${p}`}
              rows={2}
              className="field resize-y"
              value={commentCustom[p]}
              onChange={(e) => setCommentCustom((c) => ({ ...c, [p]: e.target.value }))}
              aria-invalid={commentOver(p, commentCustom[p]!, shortLinks) || undefined}
              aria-describedby={`post-comment-${p}-count`}
            />
            <CommentCounts id={`post-comment-${p}-count`} text={commentCustom[p]!} platforms={[p]} short={shortLinks} />
          </div>
        )}
        {settings(p)}
      </>
    );
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <AccountNote />
        {versions}
        {addPlatform}
        {copied && (
          <p role={isFailure(copied) ? "alert" : "status"} className={isFailure(copied) ? "waitlist-error" : "hint"}>
            {isFailure(copied) ? <>The post to copy couldn&apos;t be loaded. {problemText(copied, postMessages)}</> : adding ? <>The {platformName(adding)} version of {snippet(copied)}. Saving it changes nothing on the others.</> : <>Copied from {snippet(copied)}. Pick a time, and on TikTok who can see it, again.</>}
          </p>
        )}
        {post && (status === "scheduled" || status === "draft") && (
          <PostSummary post={post} zone={zone} setName={setName} author={authorName} repeat={post.repeat ? repeatSummary(post.repeat) : undefined} />
        )}
        {post && approvalState(post) && (
          <section aria-label="Approval" className="card flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
            <ApprovalBadge post={post} />
            <p className="min-w-0 flex-1 basis-60">
              {approvalState(post) === "pending" ? (
                "Waiting for an owner or admin to approve. It is not published until then."
              ) : (
                <>
                  An owner or admin asked for changes{post.approval_note ? <>: <strong>{post.approval_note}</strong></> : "."} Edit the post and schedule it again to ask for approval.
                </>
              )}
            </p>
            {mayReview && approvalState(post) === "pending" && (
              <div className="flex gap-2">
                <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => decide("approve")}>
                  {busy === "approve" ? "Approving..." : "Approve"}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => setRejecting(true)}>
                  Request changes
                </button>
              </div>
            )}
          </section>
        )}
        {post && (group.length ? group : [post]).some((g) => g.client_review) && (
          <section aria-label="Client review" className="card grid gap-2 p-4">
            <p className="text-sm text-ink-soft">What the client said on a review link. It is advice: it does not approve the post or change when it goes out.</p>
            {(group.length ? group : [post]).filter((g) => g.client_review).map((g) => (
              <p key={g.id} className="text-sm">
                <strong>{decisionName[g.client_review!.decision]}</strong> ({platformName(g.platform)}) on {new Date(g.client_review!.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.
                {g.client_review!.comment && <span className="block whitespace-pre-wrap break-words">{g.client_review!.comment}</span>}
              </p>
            ))}
          </section>
        )}
        {rejecting && post && (
          <ChangesDialog posts={[post, ...group.filter((g) => g.id !== post.id)]} onClose={() => setRejecting(false)} onSend={(_, note) => decide("reject", note)} />
        )}
        {dropping && (
          <ConfirmDialog
            title="Discard changes"
            action={["Yes, discard", "Discarding..."]}
            busy={false}
            problem={null}
            onClose={() => setDropping(null)}
            onConfirm={() => {
              setDropping(null);
              dropping.go();
            }}
          >
            Your unsaved changes will be lost.
          </ConfirmDialog>
        )}
        {/* Save draft is the first submit button, so Enter in a field saves rather than publishes. */}
        <form onSubmit={onSubmit} onKeyDown={onKeys} className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {setNow && itsSet && (
            <p className="hint flex flex-wrap items-center gap-x-2">
              This post is still in {itsSet}.
              {/* A version added to a saved post belongs in that post's set. */}
              {!adding && (
                <button
                  type="button"
                  className={linkButton}
                  disabled={busy !== null}
                  onClick={() => {
                    flushSync(() => {
                      setSetId(setNow.id);
                      setChosen(null);
                      setPicked({});
                      setListId("");
                    });
                    document.getElementById("post-body")?.focus();
                  }}
                >
                  Move it to {setNow.name}
                </button>
              )}
            </p>
          )}
          <div className="card grid gap-4 p-4 sm:p-5">
            {!post && (
              <fieldset className="grid gap-2">
                <legend className="label mb-1.5">
                  Post to
                  <Tip label="Post to" className="ml-1">
                    <p>One post per network, to the accounts ticked. The set is the one picked in the top bar.</p>
                    <p>A network with several accounts opens a list of them. Mark an account as off by default on Connections and it starts unticked.</p>
                  </Tip>
                </legend>
                {available.length === 0 && !accountsLoaded ? (
                  <p className="hint">Loading accounts...</p>
                ) : available.length === 0 ? (
                  <p className="hint">
                    No connected account is in this set. Add one on{" "}
                    <Link href="/connections" className="font-bold underline">
                      Connections
                    </Link>
                    .
                  </p>
                ) : (
                  <PostTo
                    platforms={available}
                    accountsOf={inSet}
                    ticked={tickedIds}
                    onChange={(changes) => {
                      // From here the ticks are the person's: write every network's, so none falls back to the defaults.
                      setChosen(null);
                      setPicked(Object.fromEntries(available.map((q) => [q, changes[q] ?? tickedIds(q)])));
                    }}
                  />
                )}
              </fieldset>
            )}
            {post && editable && selected.some((p) => inSet(p).length > 1) && (
              <fieldset className="grid gap-2">
                <legend className="label mb-1.5">Accounts</legend>
                <p className="hint">Untick an account to leave it out of this post.</p>
                {selected
                  .filter((p) => inSet(p).length > 1)
                  .map((p) => (
                    <ul key={p} className="flex flex-wrap items-center gap-1.5" aria-label={`${platformName(p)} accounts`}>
                      <li>
                        <PlatformMark platform={p} className="size-4" />
                      </li>
                      {inSet(p).map((a) => (
                        <li key={a.id}>
                          <label className="flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ring-1 ring-[var(--line)] hover:ring-[var(--edge)] has-checked:bg-ink/[0.04] has-checked:ring-[var(--color-ink)]/40">
                            <input type="checkbox" className="size-3.5 accent-[var(--color-signal-deep)]" checked={(accountIdsFor(p) ?? [a.id]).includes(a.id)} onChange={() => toggleAccount(p, a.id)} />
                            {accountName(a)}
                            <span className="sr-only"> on {platformName(p)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  ))}
              </fieldset>
            )}
            {(listChoices.length > 0 || inLists.length > 0) && (
              <details className="group text-sm">
                <summary className="cursor-pointer select-none font-bold text-ink-soft hover:text-ink">Advanced</summary>
                <div className="mt-2 grid max-w-sm content-start gap-1.5">
                  <span className="flex items-center gap-1">
                    <label htmlFor="post-list" className="label">
                      List
                    </label>
                    <Tip label="the list" id="post-list-note">
                      <p>{inLists.length > 0 ? `Now ${inLists.map(partLabel).join(", ")}. ` : ""}Adds the post as the last part of the list.</p>
                    </Tip>
                  </span>
                  <select id="post-list" className="field" value={listChoices.some((l) => l.id === listId) ? listId : ""} onChange={(e) => setListId(e.target.value)} aria-describedby="post-list-note">
                    <option value="">No list</option>
                    {listChoices.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </details>
            )}
            <ReconnectNotice
              accounts={needingReconnect(selected.flatMap(inSet).filter((a) => accountIdsFor(a.provider as Platform)?.includes(a.id) ?? true))}
              canManage={manages(user.current_team.role)}
              title="An account needs reconnecting"
              lead="Posts to these accounts fail while their sign-in has ended, and may fail soon if it ends within a week."
            />
          </div>
          <div className="card">
            {tabbed && (
              // The strip keeps its paper while the list inside fades at the edge it scrolls past.
              <div className="sticky top-[3.0625rem] z-[4] rounded-t-lg border-b border-[var(--line)] bg-paper p-2 md:top-12">
              <div role="tablist" aria-label="Post versions" onKeyDown={onTabKey} className="scroll-fade relative flex gap-1 overflow-x-auto">
                {(["all", ...selected] as Tab[]).map((k) => {
                  const bad = k === "all" ? 0 : issues.filter((i) => i.platform === k).length;
                  return (
                    <button
                      key={k}
                      id={`tab-${k}`}
                      type="button"
                      role="tab"
                      aria-selected={active === k}
                      aria-controls="post-panel"
                      tabIndex={active === k ? 0 : -1}
                      onClick={() => openTab(k)}
                      className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 focus-visible:outline-offset-[-3px] text-sm text-ink-soft hover:bg-ink/[0.04] hover:text-ink aria-selected:bg-ink/[0.07] aria-selected:text-ink aria-selected:shadow-[inset_0_-2px_0_var(--color-signal-deep)]"
                    >
                      {k === "all" ? <span className="font-bold">All networks</span> : <PlatformMark platform={k} className="size-4" named />}
                      {bad > 0 && (
                        <>
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-signal-deep" />
                          <span className="sr-only">({bad === 1 ? "1 issue" : `${bad} issues`})</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              </div>
            )}
            <div id="post-panel" role={tabbed ? "tabpanel" : undefined} aria-labelledby={tabbed ? `tab-${active}` : undefined} className="grid grid-cols-[minmax(0,1fr)] gap-5 p-4 sm:p-5">
              {active === "all" ? shared : own(active)}
              {!tabbed && selected[0] && settings(selected[0])}
            </div>
          </div>
          <div className="sticky bottom-3 z-10 grid gap-2 rounded-lg bg-paper/95 p-3 shadow-[0_0_0_1px_var(--line),0_-6px_20px_rgb(0_0_0/0.07)] backdrop-blur sm:px-4">
            {messages}
            {issuesOpen && issues.length > 0 && (
              <ul id="post-issues" className="grid gap-1 text-sm">
                {issues.map((i, n) => (
                  <li key={n}>
                    <button type="button" className="text-left font-bold text-signal-deep hover:underline" onClick={() => goToIssue(i)}>
                      {i.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {ttVideo && <VideoLength url={ttVideo} onRead={setVideoRead} />}
            {ttLong && (
              <p role="alert" className="waitlist-error text-sm">
                {ttLong}
              </p>
            )}
            {selected.includes("tiktok") && <TikTokConsent settings={tiktokOut} />}
            <div className="flex flex-wrap items-center gap-2">
              {issues.length > 0 && (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm text-signal-deep"
                  aria-expanded={issuesOpen}
                  aria-controls={issuesOpen ? "post-issues" : undefined}
                  onClick={() => setIssuesOpen((o) => !o)}
                >
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  {issues.length} {issues.length === 1 ? "issue" : "issues"}
                </button>
              )}
              {!scheduleOpen && !at && (
                <button
                  type="button"
                  className="icon-btn sm:hidden"
                  aria-label="Schedule"
                  title="Schedule"
                  aria-expanded={false}
                  onClick={() => {
                    flushSync(() => setScheduleOpen(true));
                    document.getElementById("post-at")?.focus();
                  }}
                >
                  <Icon name="clock" className="size-4" />
                </button>
              )}
              <div className="ml-auto flex gap-2">
                <button type="submit" name="mode" value="draft" className="btn btn-secondary" disabled={busy !== null || uploading > 0} aria-describedby={uploading > 0 ? "post-upload-note" : undefined}>
                  {busy === "draft" ? "Saving..." : "Save draft"}
                </button>
                <button type="submit" name="mode" value="publish" className="btn btn-primary" {...stopped} disabled={busy !== null || needsApproval || ttStop !== null || uploading > 0} aria-describedby={needsApproval ? "post-approval-note" : uploading > 0 ? "post-upload-note" : undefined}>
                  <Icon name="send" className="size-4" />
                  {busy === "publish" ? "Publishing..." : "Publish now"}
                </button>
              </div>
              {uploading > 0 && (
                <Notice>
                  <p id="post-upload-note" role="status" className={noticeClass}>
                    Saving waits for {uploading === 1 ? "the upload" : `${uploading} uploads`} to finish. Cancel {uploading === 1 ? "it" : "them"} to save without.
                  </p>
                </Notice>
              )}
              {needsApproval && (
                <p id="post-approval-note" className="hint basis-full text-xs sm:text-right">
                  An owner or admin has to approve this post before it goes out. Schedule it to ask for approval.
                </p>
              )}
            </div>
            <div className={`${scheduleOpen || at ? "flex" : "hidden"} flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--line)] pt-2 sm:flex`}>
              <label htmlFor="post-at" className="text-xs font-bold whitespace-nowrap">
                Publish at
              </label>
              <input id="post-at" type="datetime-local" className="field w-auto min-w-0 max-w-full flex-1 sm:flex-none" value={zoneKnown ? toZoneInput(at, zone) : ""}
                disabled={!zoneKnown}
                onChange={(e) => {
                  const typed = e.target.value.slice(0, 16);
                  const iso = fromZoneInput(typed, zone);
                  setAt(iso ?? "");
                  setSkipped(iso && toZoneInput(iso, zone) !== typed ? typed.slice(11) : "");
                }}
                aria-describedby="post-at-note"
              />
              <button type="submit" name="mode" value="schedule" className="btn btn-secondary" {...stopped} disabled={busy !== null || ttStop !== null || uploading > 0} aria-describedby={uploading > 0 ? "post-upload-note" : undefined}>
                <Icon name="clock" className="size-4" />
                {busy === "schedule" ? "Scheduling..." : "Schedule"}
              </button>
              {queueKey && (
                <>
                  {split ? (
                    <span className="inline-flex">
                      <button type="submit" name="mode" value="queue" className="btn btn-secondary rounded-r-none" {...stopped} disabled={busy !== null || queueEmpty || ttStop !== null || uploading > 0} aria-describedby={uploading > 0 ? "post-queue-note post-upload-note" : "post-queue-note"}>
                        <span aria-hidden="true" className="dot" data-status={kindTone(slotKind)} />
                        {busy === "queue" ? "Adding..." : `Next ${slotKind} slot`}
                      </button>
                      <ActionMenu label="Choose which slot to take" className="btn btn-secondary h-full rounded-l-none border-l-0 px-2" side="left" trigger={<svg viewBox="0 0 12 12" aria-hidden="true" className="size-3"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}>
                        {SLOT_KINDS.map((k) => (
                          <button key={k} type="button" className={menuItem} aria-pressed={slotKind === k} onClick={() => setSlotPick(k)}>
                            <span aria-hidden="true" className="dot" data-status={kindTone(k)} />
                            Schedule to next {k}
                          </button>
                        ))}
                      </ActionMenu>
                    </span>
                  ) : (
                    <button type="submit" name="mode" value="queue" className="btn btn-secondary" {...stopped} disabled={busy !== null || queueEmpty || ttStop !== null || uploading > 0} aria-describedby={uploading > 0 ? "post-queue-note post-upload-note" : "post-queue-note"}>
                      <Icon name="lists" className="size-4" />
                      {busy === "queue" ? "Adding..." : "Add to queue"}
                    </button>
                  )}
                  <p id="post-queue-note" className="hint text-xs">
                    {queueEmpty ? (
                      <>
                        No queue times for this set.{" "}
                        <Link href="/calendar/slots" className="font-bold underline">
                          Set up the queue
                        </Link>
                      </>
                    ) : (
                      queueNext ? `Next ${split ? `${slotKind} ` : ""}slot: ${when(queueNext, zone)}` : split ? `No ${slotKind} slot is free.` : null
                    )}
                  </p>
                </>
              )}
              <p id="post-at-note" className="hint text-xs sm:ml-auto">
                {!zoneKnown ? "Loading time zone..." : setQueue ? `In this set's time zone, ${zone}.` : `In your time zone, ${zone}.`}
                {zoneKnown && skipped && at && ` ${skipped} does not exist that day (the clocks go forward), so it is ${toZoneInput(at, zone).slice(11)}.`}
              </p>
              {zoneKnown && editable && (
                <BestTimeSuggestions
                  setId={setId}
                  zone={zone}
                  platforms={selected}
                  accountFor={(p) => {
                    const on = accountIdsFor(p);
                    return on?.length === 1 ? on[0] : undefined;
                  }}
                  open={scheduleOpen || !!at}
                  at={at}
                  onPick={(iso, wanted) => {
                    setAt(iso);
                    // A wall time a spring-forward change skips moves to the first one after it: the same note as a typed time.
                    setSkipped(toZoneInput(iso, zone).slice(11) !== wanted ? wanted : "");
                  }}
                />
              )}
              <div className="flex basis-full flex-wrap items-center gap-x-2 gap-y-1">
                {hasTikTok ? (
                  <p className="hint text-xs">A post that goes to TikTok can&apos;t repeat: TikTok needs a person to confirm each post.</p>
                ) : (
                  <>
                    <RepeatControl
                      value={repeat}
                      disabled={status === "draft"}
                      onChange={setRepeat}
                      onCommit={status === "scheduled" ? changeRepeat : undefined}
                    />
                    {(status === "scheduled" || repeat.every !== "none") && (
                      <p id="post-repeat-note" className="hint basis-full text-xs">
                        {status === "scheduled" && "Each time it goes out, the next one is scheduled."}
                        {repeat.every !== "none" && ` An end date is a day in ${setQueue ? "this set's" : "your"} time zone, ${zone}.`}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </form>
        {siblings}
        {postId && <PostPagePanel id={postId} />}
        {duplicate}
        {postId && together.length < 2 && confirm}
      </div>
      {preview}
    </div>
  );
}

// Where a target's first comment stands. A failed one is never retried, so it says what to do instead.
function commentStatus(t: Target): string {
  if (t.comment_status === "posted") return "posted.";
  if (t.comment_status === "posting") return "being posted.";
  if (t.comment_status === "failed") return `not posted. ${t.comment_error ?? ""} It is not tried again: add the comment on the platform yourself.`.replace(/\s+/g, " ");
  return t.status === "published" ? "not sent." : t.status === "failed" || t.status === "deleted" ? "not posted." : "waits for the post.";
}

const links = (media: string[]) => media.map((m) => m.trim()).filter(Boolean);

// "N/M" chips for each platform, red when over; `alerts` also says how far over a limit the text is.
function Counts({ id, text: written, platforms, xLong = false, short, alerts }: { id: string; text: string; platforms: Platform[]; xLong?: boolean; short: boolean; alerts?: boolean }) {
  // YouTube counts its title (the first line) in characters and its description (the rest) in bytes.
  // With short links on (`short`) it counts the text as it goes out.
  const counts = platforms.flatMap((p) => {
    const text = textMeasured(p, written, short, xLong);
    return p === "youtube"
      ? [
          { key: p, name: "YouTube title", n: charCount(p, text), max: limits[p].chars, unit: "characters" },
          { key: `${p}-description`, name: "YouTube description", n: utf8Bytes(youtubeText(text).description), max: YOUTUBE_DESCRIPTION_BYTES, unit: "bytes" },
        ]
      : [{ key: p, name: platformName(p), n: charCount(p, text), max: charLimit(p, xLong), unit: "characters" }];
  });
  return (
    <>
      <CountChips id={id} counts={counts} />
      {alerts &&
        counts
          .filter(({ n, max }) => n > max)
          .map(({ key, name, n, max, unit }) => (
            <p key={key} role="alert" className="waitlist-error">
              That is {(n - max).toLocaleString("en")} over {name}&apos;s limit of {max.toLocaleString("en")} {unit}.
            </p>
          ))}
    </>
  );
}

// One scrolling line of small count chips, e.g. "Bluesky 9/300", those near or over a limit first so they always show.
function CountChips({ id, counts }: { id: string; counts: { key: string; name: string; n: number; max: number; unit: string }[] }) {
  return (
    <ul id={id} className="scroll-fade relative flex gap-1 overflow-x-auto text-xs whitespace-nowrap tabular-nums">
      {[...counts].sort((a, b) => Number(b.n > b.max - 20) - Number(a.n > a.max - 20) || Number(b.n > b.max) - Number(a.n > a.max)).map(({ key, name, n, max, unit }) => (
        <li
          key={key}
          title={`${name}: ${n.toLocaleString("en")} of ${max.toLocaleString("en")} ${unit}`}
          className={`rounded px-1.5 py-0.5 ${n > max ? "bg-signal-deep/10 font-bold text-signal-deep" : n > max - 20 ? "bg-ink/[0.05] text-signal-deep" : "bg-ink/[0.05] text-ink-soft"}`}
        >
          {name} {n.toLocaleString("en")}/{max.toLocaleString("en")}
          {unit === "bytes" ? " bytes" : ""}
        </li>
      ))}
    </ul>
  );
}

const commentOver = (p: Platform, text: string, short: boolean) => [...commentOut(p, text, short)].length > (limits[p].comment ?? Infinity);

// The first comment's count for each platform that takes one; over a limit it also says by how much.
function CommentCounts({ id, text, platforms, short }: { id: string; text: string; platforms: Platform[]; short: boolean }) {
  const length = (p: Platform) => [...commentOut(p, text, short)].length;
  return (
    <>
      <CountChips id={id} counts={platforms.map((p) => ({ key: p, name: platformName(p), n: length(p), max: limits[p].comment!, unit: "characters" }))} />
      {platforms
        .filter((p) => commentOver(p, text, short))
        .map((p) => (
          <p key={p} role="alert" className="waitlist-error">
            That is {(length(p) - limits[p].comment!).toLocaleString("en")} over {platformName(p)}&apos;s first comment limit of {limits[p].comment!.toLocaleString("en")} characters.
          </p>
        ))}
    </>
  );
}

// What the first line and the rest of a YouTube post become.
function YouTubeNote() {
  return <p className="hint">On YouTube the first line is the video&apos;s title and the rest its description.</p>;
}

// Telegram shows a text of up to 1,024 characters as the caption of its media; brain sends a longer one as its own message.
function TelegramNote() {
  return (
    <p className="hint">
      On Telegram a caption takes {TELEGRAM_CAPTION_CHARS.toLocaleString("en")} characters. This text is longer, so it goes out as its own message, a reply under the photos or videos.
    </p>
  );
}

// What each platform takes as media, said once per platform on its tab (or the one form).
const mediaRules: Partial<Record<Platform, string>> = {
  bluesky: "Bluesky takes JPEG, PNG, WebP or GIF images, or one MP4 or MOV video.",
  instagram: "Instagram takes JPEG, PNG or WebP images or MP4 or MOV videos.",
  linkedin: "LinkedIn takes JPEG, PNG or GIF images, or one MP4 video or one PDF (posted as a document, the swipeable carousel) on its own.",
  youtube: "YouTube takes exactly one MP4 or MOV video.",
  x: "X takes up to 4 JPEG, PNG or WebP images, or one GIF or MP4 or MOV video.",
  tiktok: "TikTok takes one MP4 or MOV video, or up to 35 JPEG, PNG or WebP photos.",
  telegram: "Telegram takes up to 10 JPEG, PNG or WebP images and MP4 videos, in any mix.",
  mastodon: "Mastodon takes up to 4 JPEG, PNG, WebP or GIF images, or one MP4 or MOV video or GIF on its own.",
};
const mediaRule = (p: Platform) => `${mediaRules[p] ?? `${platformName(p)} takes ${mediaTypes[p].text}.`} ${sizeHint([p])}`;

// The image links of one post. `post` is its number in a thread; the first post leaves it out.
// `post` is a thread part's number; `own` is the one platform these files go to in place of the shared ones.
// `rule` is the one platform of a post for one platform, whose media rule the shared hint then says.
function ImageLinks({
  media,
  alts,
  onAlts,
  max,
  post,
  own,
  platforms,
  onChange,
  onClose,
  onUploading,
}: {
  media: string[];
  // The alt texts by link, and how to change them.
  alts: Record<string, string>;
  onAlts: (alts: Record<string, string>) => void;
  max: number;
  post?: number;
  own?: Platform;
  platforms?: Platform[];
  onChange: (media: string[]) => void;
  onClose?: () => void;
  // +1 as a file starts uploading, -1 as it ends, whatever the outcome.
  onUploading?: (delta: number) => void;
}) {
  const addRef = useRef<HTMLButtonElement>(null);
  const imageRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [saved, setSaved] = useState<{ text: string; ok: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Files on their way to brain, each with the share sent so far and its cancel.
  const [sending, setSending] = useState<{ key: number; name: string; sent: number; ctrl: AbortController }[]>([]);
  // One line per file that did not go up, and one for files left out.
  const [upErrors, setUpErrors] = useState<{ key: number; text: ReactNode }[]>([]);
  // Closing the editor (or this box) cancels what is still uploading.
  const running = useRef(new Set<AbortController>());
  useEffect(() => {
    const all = running.current;
    return () => all.forEach((c) => c.abort());
  }, []);
  // Uploads finish in any order, so each adds its link to the media as it is then.
  const latest = useRef(media);
  useEffect(() => {
    latest.current = media;
  }, [media]);
  const of = post ? ` of post ${post}` : own ? ` for ${platformName(own)}` : "";
  // Library picks fill the empty link boxes first, then follow the links already there.
  const filled = media.filter((m) => m.trim());

  function addImage() {
    flushSync(() => onChange([...media, ""]));
    imageRefs.current[media.length]?.focus();
  }

  async function upload(files: File[]) {
    const room = max - latest.current.filter((m) => m.trim()).length - sending.length;
    setUpErrors(files.length > room ? [{ key: -1, text: `Only ${Math.max(room, 0)} more ${room === 1 ? "file fits" : "files fit"}; the rest were left out.` }] : []);
    await Promise.all(
      files.slice(0, Math.max(room, 0)).map(async (file) => {
        const key = Math.random();
        const ctrl = new AbortController();
        running.current.add(ctrl);
        onUploading?.(1);
        setSending((s) => [...s, { key, name: file.name, sent: 0, ctrl }]);
        const r = await uploadFile(file, (sent) => setSending((s) => s.map((x) => (x.key === key ? { ...x, sent } : x))), ctrl.signal);
        running.current.delete(ctrl);
        onUploading?.(-1);
        setSending((s) => s.filter((x) => x.key !== key));
        if (ctrl.signal.aborted) return;
        if (!isFailure(r) && !isStorageFull(r)) {
          latest.current = [...latest.current.filter((m) => m.trim()), r.url].slice(0, max);
          return onChange(latest.current);
        }
        const why = isStorageFull(r) ? storageFullText(r) : (uploadRefusal(r) ?? problemText(r, postMessages));
        setUpErrors((list) => [
          ...list,
          {
            key,
            text: (
              <>
                {file.name} was not uploaded: {why}
              </>
            ),
          },
        ]);
      }),
    );
  }

  function removeImage(i: number) {
    flushSync(() => onChange(media.filter((_, j) => j !== i)));
    addRef.current?.focus();
  }

  return (
    <fieldset
      id={own ? `media-${own}` : post ? undefined : "media-shared"}
      tabIndex={post ? undefined : -1}
      className="grid gap-2"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        void upload([...e.dataTransfer.files]);
      }}
    >
      <legend className={post ? "text-sm font-bold" : "label"}>
        {own ? `${platformName(own)} media` : <>Images<span className="sr-only">{of}</span></>}
        {!post && !own && (
          <Tip label="images" className="ml-1">
            <p>Add alt text to each image below: {altPlatforms.map(platformName).join(", ")} get it with the post. A pin on Pinterest has one alt text, the first image&apos;s, cut to 500 characters.</p>
            {platforms && platforms.length > 0 && (
              <ul className="grid list-disc gap-0.5 pl-5">
                {platforms.map((p) => (
                  <li key={p}>{mediaRules[p] ?? `${platformName(p)} takes ${mediaTypes[p].text}.`}</li>
                ))}
                <li>{sizeHint(platforms)}</li>
              </ul>
            )}
          </Tip>
        )}
      </legend>
      {own && (
        <div className="flex items-start justify-between gap-2">
          <p className="hint">
            Only {platformName(own)} gets these, in place of the shared media.
            {own === "instagram" || own === "youtube" || own === "tiktok" ? "" : " Leave it empty to post without any."} {mediaRule(own)}
          </p>
          <button type="button" className="icon-btn" aria-label={`Use the main images on ${platformName(own)}`} onClick={onClose}>
            <Icon name="close" className="size-4" />
          </button>
        </div>
      )}
      {!post && !own && (
        <p className="hint">Up to {max}. Drop files here, upload them, or add a link.</p>
      )}
      {media.length > 0 && (
        <ul className="grid gap-2">
          {media.map((m, i) =>
            isDriveFile(m) ? (
              // A video that stays in Google Drive: brain's own address for it means nothing to read or edit, so it shows by what it is.
              <li key={i} className="flex items-center gap-2">
                <span className="field flex-1 font-normal" data-testid="drive-file">
                  Video {i + 1} from Google Drive<span className="sr-only">{of}</span>
                  <span className="hint"> (stays in Google Drive, nothing is copied)</span>
                </span>
                <button type="button" className="icon-btn" aria-label={`Remove video ${i + 1}${of}`} onClick={() => removeImage(i)}>
                  <Icon name="close" className="size-4" />
                </button>
              </li>
            ) : (
            <li key={i} className="grid gap-1">
              <div className="flex items-end gap-2">
                <label className="grid flex-1 gap-1 text-sm font-bold">
                  <span>
                    {isVideoLink(m) ? "Video" : "Image"} {i + 1} link<span className="sr-only">{of}</span>
                  </span>
                  <input
                    ref={(el) => {
                      imageRefs.current[i] = el;
                    }}
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    className="field font-normal"
                    value={m}
                    onChange={(e) => {
                      const next = e.target.value;
                      onChange(media.map((v, j) => (j === i ? next : v)));
                      // Typing the same link on keeps its description; a pasted or clearly different link is
                      // most likely another image, so the old description is not carried over to it.
                      if (m in alts && next !== m) {
                        const { [m]: moved, ...rest } = alts;
                        const type = (e.nativeEvent as InputEvent).inputType;
                        onAlts(next.trim() && !(next in rest) && keepsAlt(m, next, type) ? { ...rest, [next]: moved! } : rest);
                      }
                    }}
                  />
                </label>
                {/* An upload in the library is kept while it is there (brain's sweep checks the library). */}
                <SaveToLibrary url={m} label={`${isVideoLink(m) ? "Video" : "Image"} ${i + 1}${of}`} onResult={(text, ok) => setSaved({ text, ok })} />
                <button type="button" className="icon-btn mb-1" aria-label={`Remove ${isVideoLink(m) ? "video" : "image"} ${i + 1}${of}`} onClick={() => removeImage(i)}>
                  <Icon name="close" className="size-4" />
                </button>
              </div>
              {m.trim() && isImageLink(m) && <AltText n={i + 1} of={of} value={alts[m] ?? ""} onChange={(v) => onAlts({ ...alts, [m]: v })} />}
            </li>
            ),
          )}
        </ul>
      )}
      {saved && (
        <p role={saved.ok ? "status" : "alert"} className={saved.ok ? "hint" : "waitlist-error"}>
          {saved.text}
        </p>
      )}
      {sending.length > 0 && (
        <ul className="grid gap-1" aria-live="polite">
          {sending.map((f) => (
            <li key={f.key} className="flex items-center gap-2 text-sm">
              <span className="truncate">{f.name}</span>
              <progress className="w-32" value={f.sent} max={1} aria-label={`Uploading ${f.name}`} />
              <span className="hint tabular-nums">{Math.round(f.sent * 100)}%</span>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => f.ctrl.abort()}>
                Cancel<span className="sr-only"> uploading {f.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {upErrors.length > 0 && (
        <ul role="alert" className="grid gap-1">
          {upErrors.map((e) => (
            <li key={e.key} className="waitlist-error">
              {e.text}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={UPLOAD_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={`Upload files${of}`}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            void upload(files);
          }}
        />
        {filled.length + sending.length < max && (
          <button type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={() => fileRef.current?.click()}>
            <Icon name="image" className="size-4" />
            Upload<span className="sr-only">{post ? ` to post ${post}` : of}</span>
          </button>
        )}
        {media.length < max && (
          <button ref={addRef} type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={addImage}>
            <Icon name="image" className="size-4" />
            Add image<span className="sr-only">{post ? ` to post ${post}` : of}</span>
          </button>
        )}
        <DrivePickerButton remaining={max - filled.length - sending.length} of={post ? ` to post ${post}` : of} onPick={(urls) => onChange([...filled, ...urls.filter((u) => !filled.includes(u))].slice(0, max))} />
        <LibraryPicker remaining={max - filled.length} of={post ? ` to post ${post}` : of} onPick={(urls) => onChange([...filled, ...urls.filter((u) => !filled.includes(u))].slice(0, max))} />
      </div>
    </fieldset>
  );
}

// One image's alt text: a button that opens a box with a counter, and a nudge while it is empty (never a block).
function AltText({ n, of, value, onChange }: { n: number; of: string; value: string; onChange: (text: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  const shown = open || value !== "";
  return (
    <div className="grid gap-1 pl-3">
      {shown ? (
        <div className="grid gap-1">
          <label htmlFor={id} className="text-sm font-bold">
            Alt text for image {n}
            <span className="sr-only">{of}</span>
          </label>
          <textarea
            id={id}
            ref={box}
            rows={2}
            className="field font-normal"
            placeholder="Describe the image for people who cannot see it"
            aria-describedby={`${id}-count`}
            value={value}
            onChange={(e) => onChange(capAlt(e.target.value))}
          />
          <p id={`${id}-count`} className="hint tabular-nums">
            {[...value].length} of {ALT_MAX} characters
          </p>
        </div>
      ) : (
        <button type="button" className="btn btn-quiet btn-sm justify-self-start" onClick={() => setOpen(true)}>
          Add alt text<span className="sr-only"> for image {n}{of}</span>
        </button>
      )}
      {!value.trim() && <p className="hint">Add alt text so screen reader users can follow your post.</p>}
    </div>
  );
}

// The New post page. Next keeps this page and its form when the person leaves it, so unsaved text is there on the way
// back. A saved post took the page to /posts/<ref>: coming to /posts/new again starts a fresh form, and Back to another
// saved post's address opens that post, with the form kept beside it.
export function NewPost({ from, add, testimonial }: { from?: string; add?: string; testimonial?: string }) {
  const path = usePagePath();
  const [fresh, setFresh] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  // The post the form on this page became.
  const saved = useRef<string | null>(null);
  // An effect, since the hidden page sees every other page's address and must not act on it.
  useEffect(() => {
    const ref = /^\/posts\/([^/]+)$/.exec(path)?.[1];
    if (!ref) return;
    setOpen(ref === "new" || ref === saved.current ? null : ref);
    if (ref !== "new" || !saved.current) return;
    saved.current = null;
    setFresh((n) => n + 1);
  }, [path]);
  return (
    <>
      {open && <PostEditor key={open} id={open} />}
      <Activity mode={open ? "hidden" : "visible"}>
        <PostEditor
          key={fresh}
          from={from}
          add={add}
          testimonial={testimonial}
          onSaved={(ref) => {
            saved.current = ref;
          }}
        />
      </Activity>
    </>
  );
}
