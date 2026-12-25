"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from "react";
import { Notice, noticeButton, noticeClass } from "@/components/notices";
import { flushSync } from "react-dom";
import { TeamLink as Link } from "@/components/team-link";
import { useSearchParams } from "next/navigation";
import { useTeamRouter as useRouter } from "@/components/team-link";
import type { Failure } from "@/lib/auth";
import { atHandle, connectOf, listConnections, safeAvatar, type Connection } from "@/lib/connections";
import { commentCapable, commentsHref, firstToAnswer, getCommentCounts, groupByPost, type PostGroup, inboxCommentsHref, inSet, listArguments, listOf, narrows, readFilters, setAccountIds, type CommentCounts, type Filters as CommentFilters } from "@/lib/comments";
import { listContactTags, updateContact } from "@/lib/contacts";
import {
  alsoReads,
  accountGroups,
  assignItem,
  bulkChange,
  bulkModerate,
  type BulkLeft,
  bulkModerationWords,
  moderatePlan,
  type BulkModerationAction,
  type ModerationPlan,
  bulkWords,
  isBulkRefusal,
  attachmentName,
  authorName,
  chatRows,
  countItems,
  getConversation,
  getItem,
  getThread,
  belowPost,
  getReplyItems,
  isTopComment,
  repliesUnder,
  replyTree,
  replyTarget,
  hasThread,
  accountLabel,
  inboxBadge,
  inboxCapable,
  inboxFilters,
  inboxFiltersHref,
  inboxName,
  isActivity,
  checkItem,
  itemSummary,
  limitNote,
  missingContent,
  kindName,
  listeningSummary,
  listInboxes,
  refreshedWords,
  refreshInbox,
  listItems,
  maxFor,
  mergeConversation,
  mergeFresh,
  messageCount,
  NETWORK_PREFIX,
  readByThem,
  relativeTime,
  replyLength,
  replyToItem,
  waitForReply,
  settleGone,
  shortcutGroups,
  type PickedSuggestion,
  discardDraft,
  runAction,
  sameInboxFilters,
  sentAlready,
  setItemState,
  shortcutFor,
  stepInbox,
  threadKey,
  unboxed,
  reactNote,
  windowNote,
  type AccountGroup,
  type Attachment,
  type Author,
  initialColour,
  type ConversationPage,
  type Inbox as InboxT,
  type Item,
  type ItemState,
  type ListKind,
  type Page,
  type Reaction,
  type ThreadContext,
} from "@/lib/inbox";
import { taskTitle } from "@/lib/tasks";
import { createSnippet, isProblem, libraryText, type Problem } from "@/lib/library";
import { proxiedImage } from "@/lib/posts";
import { listSets, type SocialSet } from "@/lib/sets";
import { address, addressOf, isUuid, moveParam, moveToNumber } from "@/lib/ref";
import { getBilling, type Billing } from "@/lib/billing";
import { listMembers, manages } from "@/lib/teams";
import { store, useCurrentSet, useSession, useStored } from "@/components/app-shell";
import { accountName } from "@/components/connections";
import { CommentsPanel, excerpt, Group as FilterGroup, usePosts } from "@/components/comments-panel";
import { SavedViews, useViews } from "@/components/saved-views";
import { InboxEditor, inboxMessages } from "@/components/inbox-editor";
import { BlueskyLike, DeleteReply, DmTools, ItemActionsMenu, MessageTools, useItemActions } from "@/components/inbox-actions";
import { LikeButton, MessageReaction, ModerationBar } from "@/components/inbox-moderation";
import { ReplyContext, ReplyLine, ReplyParent } from "@/components/reply-context";
import { ItemAutomations, automationLine, useItemAutomations } from "@/components/item-automations";
import { SnippetMenu } from "@/components/library";
import { platformName, platformOf, PlatformIcon } from "@/components/platform-icons";
import { useShortcutGroups, useShortcuts } from "@/components/shortcuts";
import { shortcutKeyLabel } from "@/lib/shortcuts";
import { closeDialog, Dialog } from "@/components/dialog";
import { TagEditor } from "@/components/tag-editor";
import { AddAsTestimonial } from "@/components/testimonials";
import { ReplySuggestions, useReplySuggestions, type Suggested } from "@/components/reply-suggestions";
import { CreateTask } from "@/components/tasks";
import { nudgeAttention, refreshAttention } from "@/lib/attention-signal";
import { isFailure, linkButton, planLimit, problemText, Status, useAction, useSearchInUrl } from "@/components/team-ui";
import { Icon } from "@/components/ui";
import { useUnsavedWarning } from "@/components/use-unsaved";
import { ReplyImageButton, ReplyImages, useReplyPictures } from "@/components/reply-images";
import { picturesBlock, replyImages, replyImageSupport, type Picture } from "@/lib/reply-images";
import { ThreadsActions } from "@/components/threads-actions";
import { XActions } from "@/components/x-inbox";
import { YouTubeContext, YouTubeDeleteReply } from "@/components/youtube-inbox";
import { Face as PostFace, familyOf, hasPostCard, PostCard, postCardStyle, PostPreview, Thumb } from "@/components/post-card";
import { ReaderNotices } from "@/components/reader-notices";
import { ReconnectBanner } from "@/components/reconnect-banner";
import { needsReconnectToReply, reconnectInPopup, reconnectToReply } from "@/lib/reconnect";

// New comments arrive on brain's per-minute tick; the open list checks twice a minute.
const REFRESH_MS = 30_000;
// The open counts of every inbox cost brain a pass over the team's open items: they refresh when 2.5 minutes have passed since the last time, and when the tab shows again.
const COUNTS_AFTER_MS = 150_000;

// The Facebook and Instagram comments already asked about this session, so opening one again does not ask Meta again.
const checkedGone = new Set<string>();

const replyMessages: Partial<Record<Failure, ReactNode>> = {
  reply_in_progress: "Another reply to this is going out right now. Wait a moment, then reload.",
  rate_limited: "Too many replies and posts in a minute. Wait a minute, then try again.",
  invalid_text: "Write something first, within the length limit.",
  not_found: "This item is no longer there. Reload to see the latest.",
  timeout: "The network is taking a long time to answer. The reply may still go out, so reload before sending it again.",
};

const accountsLink = (
  <Link href="/connections" className="underline decoration-2 underline-offset-4">
    Open Accounts
  </Link>
);
const sendMessages: Record<string, ReactNode> = {
  meta_reconnect_required: <>{reconnectToReply("this account")}. {accountsLink}</>,
  no_dm_access: <>This account&apos;s app password doesn&apos;t allow DMs. Reconnect with an app password that allows DMs. {accountsLink}</>,
  dm_not_allowed: "They only accept DMs from people they follow, so Bluesky didn't take it.",
  reconnect_required: <>{reconnectToReply("this account")}. {accountsLink}</>,
  threads_reconnect_required: <>{reconnectToReply("this account")}. {accountsLink}</>,
  threads_permission_missing: <>{reconnectToReply("this account")}. {accountsLink}</>,
  threads_no_dm: "Threads has no direct messages, so nothing was sent.",
  mastodon_reconnect_required: <>{reconnectToReply("this account")}. {accountsLink}</>,
  mastodon_permission_missing: <>{reconnectToReply("this account")}. {accountsLink}</>,
  outside_window: "Meta takes no message more than 24 hours after the person's last one.",
  x_reconnect_required: <>{reconnectToReply("this account")}. {accountsLink}</>,
  youtube_no_dm: "YouTube has no DMs, so a comment takes only a public reply.",
  linkedin_no_dm: "LinkedIn gives apps no messages, so a comment takes only a public reply.",
  unsupported_platform: "This kind of item can't take a message.",
  images_not_supported: "This reply takes no images: they go on a public reply on Bluesky or Facebook and on a Facebook or Instagram DM. Nothing was sent.",
  too_many_images: "Too many images: a reply takes up to 4 on Bluesky and in a Facebook or Instagram DM, and 1 on a Facebook comment. Nothing was sent.",
  image_not_supported: "Bluesky takes JPEG, PNG, WebP or GIF images, Facebook and Instagram JPEG, PNG or GIF. Nothing was sent.",
  image_too_large: "An image is over the limit: 1 MB on Bluesky (a larger one is shrunk, but not a GIF), 8 MB on Facebook and Instagram. Nothing was sent.",
};

const kindOptions: { value: ListKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "comment", label: "Comments" },
  { value: "mention", label: "Mentions" },
  { value: "dm", label: "DMs" },
  { value: "activity", label: "Activity (likes, reposts, follows)" },
];

// Who the list shows: everyone's items, mine, or the ones nobody has. In the address as ?assigned=.
const assignedOptions = [
  { value: "", label: "Anyone" },
  { value: "me", label: "Me" },
  { value: "none", label: "Unassigned" },
];

// What the confirm dialog says for each bulk moderation, so the wording is in one place.
const askCopy: Record<BulkModerationAction, { title: string; about: string; done: string; was: string; yes: string }> = {
  hide: {
    title: "Hide these comments?",
    about: "A hidden comment stays on the post but no one but the author sees it until you show it again.",
    done: "hidden",
    was: "hidden",
    yes: "Hide",
  },
  unhide: {
    title: "Show these comments?",
    about: "Showing them puts them back under their posts, as they were.",
    done: "shown",
    was: "visible",
    yes: "Show",
  },
  delete: {
    title: "Delete these comments?",
    about: "Deleting removes them from the post for good, and they cannot be answered here. This cannot be undone.",
    done: "deleted",
    was: "deleted",
    yes: "Delete",
  },
  hold: {
    title: "Hold these comments for review?",
    about: "A held YouTube comment is hidden from viewers until you publish it, and holding costs 50 of the channel's 40 write calls a day.",
    done: "held",
    was: "held",
    yes: "Hold",
  },
  publish: {
    title: "Publish these comments?",
    about: "Publishing puts a held YouTube comment back under its video.",
    done: "published",
    was: "published",
    yes: "Publish",
  },
};

// How long Mark done offers Undo.
const UNDO_MS = 5_000;
// The reader's tabs, in the order they are drawn. Replying is the default; the last one a person picks is kept.
type ReaderTab = "reply" | "details" | "automations";
const READER_TABS: { key: ReaderTab; label: string }[] = [
  { key: "reply", label: "Reply" },
  { key: "details", label: "Details" },
  { key: "automations", label: "Automations" },
];
// A done item that left the list at once: where it was, and the PATCH still on its way. Each has its own
// line, so a second Mark done never takes the first one's Undo away.
// How far a row of a comment's thread sits in: a reply under the comment, a reply under that reply.
const indent = (depth = 0) => (depth >= 2 ? "ml-12" : depth === 1 ? "ml-6" : "");

// A comment's Mark done takes its open replies along: `under` are their list rows, `also` the ids brain changed with it.
type Undo = { id: number; item: Item; row: Item | null; saved: Promise<Item | Failure>; problem?: Failure; undoing?: boolean; draft?: boolean; under?: Item[]; also?: Promise<string[]> };

// A comment and its open replies done in one change. `rows` are the open replies the list holds, in case brain can't list them.
async function doneWithReplies(i: Item, rows: Item[]): Promise<{ item: Item; also: string[] } | Failure> {
  const listed = await getReplyItems(i.id);
  // brain's bulk change takes 200 ids at most, the comment one of them.
  const open = [...new Set([...(isFailure(listed) || !Array.isArray(listed.items) ? [] : listed.items.filter((x) => x.state === "open").map((x) => x.id)), ...rows.map((x) => x.id)])].slice(0, 199);
  if (!open.length) {
    const item = await setItemState(i.id, "done");
    return isFailure(item) ? item : { item, also: [] };
  }
  const r = await bulkChange([i.id, ...open], { state: "done" }, false);
  if (isFailure(r)) return r;
  // A reply deleted on the way: nothing changed, so the comment is put back and can be marked again.
  if (isBulkRefusal(r)) return "not_found";
  return { item: { ...i, state: "done" }, also: r.results.filter((x) => x.changed && x.id !== i.id).map((x) => x.id) };
}

// One Marked done line in the notice stack. It goes after UNDO_MS, a failure stays until dismissed; a pointer or focus
// on it holds it, and it counts again from when that lets go.
function UndoNotice({ u, who, why, setUndos, onUndo }: { u: Undo; who: string; why: ReactNode; setUndos: Dispatch<SetStateAction<Undo[]>>; onUndo: () => void }) {
  const [held, setHeld] = useState(false);
  const { keys } = useShortcuts();
  const failed = !!u.problem;
  useEffect(() => {
    if (held || failed) return;
    const timer = setTimeout(() => setUndos((l) => l.filter((x) => x.id !== u.id)), UNDO_MS);
    return () => clearTimeout(timer);
  }, [held, failed, u.id, setUndos]);
  return (
    <Notice>
      <div role={failed ? "alert" : "status"} className={`${noticeClass} rounded-full`} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
        {failed ? (
          <span>
            {who} {u.undoing ? "couldn't be reopened, so it is still done." : "couldn't be marked done, so it is back in the list."} {why}
          </span>
        ) : (
          <span>
            Marked done. <span className="font-normal opacity-80">{who}</span>
            {!!u.under?.length && <span className="font-normal opacity-80">, with {u.under.length === 1 ? "1 reply" : `${u.under.length} replies`}</span>}
            {u.draft && <span className="font-normal opacity-80">. Your draft is kept.</span>}
          </span>
        )}
        <button
          type="button"
          className={noticeButton}
          aria-label={failed ? undefined : `Undo marking ${who} done`}
          aria-keyshortcuts={failed ? undefined : keys["inbox-undo"] === null ? "Meta+Z Control+Z" : `${shortcutKeyLabel(keys["inbox-undo"])} Meta+Z Control+Z`}
          onClick={() => (failed ? setUndos((l) => l.filter((x) => x.id !== u.id)) : onUndo())}
        >
          {failed ? "Dismiss" : "Undo"}
          {!failed && keys["inbox-undo"] !== null && <kbd aria-hidden="true" className="ml-1.5 hidden font-normal opacity-70 md:inline">{shortcutKeyLabel(keys["inbox-undo"])}</kbd>}
        </button>
      </div>
    </Notice>
  );
}
// A reply shown in the thread before brain answered: on its way, refused (`failed` says why), or `unsure`,
// when no clear answer came and it may have gone out. Kept by the Inbox per thread, so it survives opening another item.
// `pictures` are the ones attached (all uploaded: a reply with one still uploading or failed is never sent).
// `fresh`: the first send of a reply to a comment or mention, which counted as answered at once (the next one opened and the
// send went on behind it); `back` is the row it came from, to put back in the list if the reply did not go out.
type Pending = { id: number; thread: string; itemId: string; itemNo?: number; name: string; text: string; pictures?: Picture[]; suggestion?: PickedSuggestion; job?: string; failed?: ReactNode; unsure?: boolean; stale?: boolean; fresh?: boolean; back?: Item };
const settled = (p: Pending) => p.failed !== undefined || p.unsure === true;
let lastId = 0;
// No row ticked: one set for every empty selection, so it never reads as a change on render.
const EMPTY_PICKED: ReadonlySet<string> = new Set();

// A change to one item, laid over a list row or the open item of the same thread. A conversation's row is its
// latest DM, so a change made through an older DM moves only what the whole conversation shares.
// An address names an item by its number, or by its UUID in an old link.
const isItem = (i: Item, asked: string) => i.id === asked || String(i.number) === asked;

const patched = (x: Item, i: Item): Item =>
  x.id === i.id ? { ...i, conversation: x.conversation } : { ...x, state: i.state, assigned_to: i.assigned_to, contact_tags: i.contact_tags };

const chip = "badge tone gap-1 pr-1 text-ink";
const chipClear = "grid size-5 place-items-center rounded-full hover:bg-ink/10";

// A small menu in the filter bar: the filter's name with a native select as its value.
function FilterMenu<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="flex w-fit shrink-0 items-center gap-1 rounded-full py-1 pr-1 pl-2.5 text-sm font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink has-[:focus-visible]:bg-ink/5">
      {label}
      <select className="w-auto cursor-pointer [field-sizing:content] rounded-full border-0 bg-transparent py-0.5 pr-1 font-bold text-ink" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

// The account menu: All accounts, then each network with its own row and its accounts under it.
// A network narrows the list to its accounts; brain takes one account or one network per call.
// A native select keeps it keyboard reachable, closes on Escape and keeps focus on itself.
function AccountMenu({ value, groups, onChange }: { value: string; groups: AccountGroup[]; onChange: (v: string) => void }) {
  return (
    <label className="flex w-fit shrink-0 items-center gap-1 rounded-full py-1 pr-1 pl-2.5 text-sm font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink has-[:focus-visible]:bg-ink/5">
      Account
      <select className="w-auto max-w-52 cursor-pointer [field-sizing:content] truncate rounded-full border-0 bg-transparent py-0.5 pr-1 font-bold text-ink" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All accounts</option>
        {groups.map((g) => (
          <optgroup key={g.network} label={g.label}>
            <option value={`${NETWORK_PREFIX}${g.network}`}>All {g.label}</option>
            {g.accounts.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

const metaMessages: Partial<Record<Failure, ReactNode>> = {
  invalid_assignee: "That person is no longer in this team. Reload, then pick someone else.",
  invalid_contact: "That tag wasn't saved: a tag takes 1 to 30 characters and no commas, and a contact 20 tags.",
  not_found: "This is no longer there. Reload to see the latest.",
};
type Person = { id: string; name: string };

export function AuthorAvatar({ author, size = "size-10" }: { author: Author; size?: string }) {
  // Meta's signed CDN links expire (403): the initial then, as when there is no picture.
  const [broken, setBroken] = useState(false);
  const src = broken ? null : safeAvatar(author.avatar_url);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- a remote avatar, no Next image loader configured
    <img
      src={src}
      alt=""
      width={40}
      height={40}
      // A list can hold hundreds of authors: only the ones on screen are fetched.
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={`${size} shrink-0 rounded-full`}
    />
  ) : (
    // No picture: Facebook and Instagram give none for most commenters. The initial sits on a colour taken from the person, so
    // rows of different people are told apart at a glance and the same person always has the same one.
    <span aria-hidden="true" className={`grid ${size} shrink-0 place-items-center rounded-full font-bold text-white`} style={{ background: initialColour(author) }}>
      {authorName(author).replace(/^@/, "").charAt(0).toUpperCase()}
    </span>
  );
}

export function KindBadge({ kind }: { kind: Item["kind"] }) {
  return (
    <span className="badge tone" data-kind={kind}>
      {kindName[kind]}
    </span>
  );
}

// The post a comment or mention answers is `PostCard` in `components/post-card.tsx`: drawn like its network and
// above the thread, so the thread reads as the comments under it.

// `before` with the keys that are gone taken out and the new ones of `now` put in: each before the first kept key that
// follows it in `now`, or at the end.
export function keepOrder(before: readonly string[], now: readonly string[]): string[] {
  const live = new Set(now);
  const out = before.filter((k) => live.has(k));
  const known = new Set(out);
  now.forEach((k, at) => {
    if (known.has(k)) return;
    const next = now.slice(at + 1).find((n) => known.has(n));
    out.splice(next === undefined ? out.length : out.indexOf(next), 0, k);
    known.add(k);
  });
  return out;
}

export function Inbox({ inboxId, mode = "inbox" }: { inboxId?: string; mode?: "inbox" | "comments" }) {
  // Comments is this same page over the team's comments and mentions of every account, its filters in the address.
  const comments = mode === "comments";
  const { user } = useSession();
  const canManage = manages(user.current_team.role);
  const router = useRouter();
  const params = useSearchParams();
  // The address holds the item's number (?item=4821); an old one holds its UUID.
  // The item the address names. On a wide screen with none named, the reader shows the first one (below, `asked`).
  const urlItem = params.get("item");
  const state: ItemState = params.get("state") === "done" ? "done" : "open";
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const assigned = params.get("assigned") ?? "";
  const tag = params.get("tag") ?? "";
  // One account or one network of the inbox, from the account menu.
  const account = params.get("account") ?? "";
  const network = params.get("network") ?? "";
  const chosen = account || (network ? `${NETWORK_PREFIX}${network}` : "");
  // The kind is in the address too, so a reload and a shared link keep it (and a saved view can hold it).
  const rawKind = params.get("kind");
  const kind: ListKind | "all" = rawKind === "comment" || rawKind === "mention" || rawKind === "dm" || rawKind === "activity" ? rawKind : "all";
  const cf: CommentFilters = comments ? readFilters(params) : {};
  const [search, setSearch] = useState(q);
  // The keyword a navigation under way already carries (see useSearchInUrl).
  const carried = useRef<string | null>(null);
  const [members, setMembers] = useState<Person[]>([]);
  const [tagOptions, setTagOptions] = useState<string[]>([]);

  const [inboxes, setInboxes] = useState<InboxT[] | Failure | null>(null);
  const [accounts, setAccounts] = useState<Connection[] | Failure | null>(null);
  const [sets, setSets] = useState<SocialSet[] | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  // Loaded data remembers what it was loaded for, so a new inbox, tab or item shows loading, not stale rows.
  const [loaded, setLoaded] = useState<{ key: string; page: Page | Failure } | null>(null);
  const [more, setMore] = useState<Failure | "loading" | null>(null);
  const [shown, setShown] = useState<{ asked: string; item: Item | Failure } | null>(null);
  const [editing, setEditing] = useState<InboxT | "new" | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  // The Refresh button: reading the network now, and what it found, said for a few seconds.
  const [refreshing, setRefreshing] = useState<"busy" | string | null>(null);
  const [undos, setUndos] = useState<Undo[]>([]);
  // The last reply that went out after the next comment had opened: said for a few seconds, then gone.
  const [delivered, setDelivered] = useState<{ name: string; n: number } | null>(null);
  useEffect(() => {
    if (!delivered) return;
    const t = setTimeout(() => setDelivered(null), 4000);
    return () => clearTimeout(t);
  }, [delivered]);
  // The rows ticked for a bulk change, by `threadKey`, and the filters they were ticked under: a
  // new list starts with nothing ticked. `bulkSaid` is what the last change said.
  const [sel, setSel] = useState<{ key: string; keys: ReadonlySet<string> }>({ key: "", keys: EMPTY_PICKED });
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkSaid, setBulkSaid] = useState<ReactNode>(null);
  // The hide or show waiting on a yes: which comments, and what the page already knows it will do.
  const [bulkAsk, setBulkAsk] = useState<{ action: BulkModerationAction; ids: string[]; plan: ModerationPlan } | null>(null);
  // After a bulk change the bar goes with the ticks, so the line that says what happened takes
  // the focus rather than dropping it on the page body.
  useEffect(() => {
    if (bulkSaid) document.getElementById("bulk-said")?.focus();
  }, [bulkSaid]);
  const [outbox, setOutbox] = useState<Pending[]>([]);
  // Replies not yet confirmed keep their pictures' previews; they go when the Inbox does.
  const outboxRef = useRef(outbox);
  useEffect(() => {
    outboxRef.current = outbox;
  });
  useEffect(() => () => outboxRef.current.forEach((p) => p.pictures?.forEach((x) => URL.revokeObjectURL(x.preview))), []);
  // Threads with a state PATCH on its way: a second Mark done for one waits its turn by not happening.
  const patching = useRef(new Set<string>());
  // Threads answered on screen whose reply is still going out: brain keeps them open until it ends, so a page read meanwhile must not put them back.
  const answering = useRef(new Set<string>());
  // The reader's Assign to me and reply box, which live behind a tab or the Actions menu: a key reaches them.
  const assignMe = useRef<(() => void) | null>(null);
  const replyBox = useRef<(() => void) | null>(null);
  // The keyboard help is the app's own (top bar, ?): this page adds its keys to it.
  const shortcuts = useShortcuts();
  const { keys } = shortcuts;
  const hintParts: ReactNode[] = [];
  if (keys.next !== null || keys.previous !== null) {
    if (keys.next !== null && keys.previous !== null) hintParts.push(<><Key>{shortcutKeyLabel(keys.next)}</Key> and <Key>{shortcutKeyLabel(keys.previous)}</Key> move between items</>);
    else {
      const only = (keys.next ?? keys.previous)!;
      hintParts.push(<><Key>{shortcutKeyLabel(only)}</Key> moves between items</>);
    }
  }
  if (keys["inbox-done"] !== null) hintParts.push(<><Key>{shortcutKeyLabel(keys["inbox-done"])}</Key> marks one done</>);
  if (keys["inbox-reply"] !== null) hintParts.push(<><Key>{shortcutKeyLabel(keys["inbox-reply"])}</Key> replies</>);
  useShortcutGroups("inbox", shortcutGroups(comments, keys));
  // The item a key press just went to, until the address has it: J pressed twice fast moves two rows.
  const heading = useRef<string | null>(null);

  useEffect(() => {
    listInboxes().then(setInboxes);
    listConnections().then(setAccounts);
    getBilling().then((r) => !isFailure(r) && setBilling(r));
    listMembers().then((r) => Array.isArray(r) && setMembers(r));
    listContactTags().then((r) => Array.isArray(r) && setTagOptions(r.map((t) => t.tag)));
    // Failed sets narrow nothing rather than hold the list back.
    listSets().then((r) => setSets(Array.isArray(r) ? r : []));
  }, []);

  // The set picked in the header narrows this page as it narrows Posts, once the sets say it is a live one: until
  // they load, or while the header swaps a deleted set for the Default one, nothing is fetched.
  const [headerSet, setHeaderSet] = useCurrentSet();
  const setId = sets?.some((s) => s.id === headerSet) ? headerSet : undefined;
  const setWaits = sets === null || (!setId && sets.some((s) => s.is_default));
  // A link or saved view from before the set moved to the header holds its own `set`; it waits for the effect below.
  const legacySet = comments && Boolean(cf.set);
  const scoped: CommentFilters = setId ? { ...cf, set: setId } : cf;
  const list = Array.isArray(inboxes) ? inboxes : [];
  // Filter by inbox: a custom inbox picked on Comments lists through that inbox, so its accounts and filters hold.
  const fromInbox = comments && cf.inbox ? list.find((i) => !i.is_all && (i.id === cf.inbox || String(i.number) === cf.inbox)) : undefined;
  const goneInbox = Boolean(comments && cf.inbox && Array.isArray(inboxes) && !fromInbox);
  // The address holds the inbox's number; an old one holds its UUID, and a number waits for the list to say which inbox it is.
  const current = comments ? (fromInbox ?? (cf.inbox && !goneInbox ? undefined : list.find((i) => i.is_all))) : inboxId ? list.find((i) => i.id === inboxId || String(i.number) === inboxId || (inboxId === "all" && i.is_all)) : list[0];
  // A number the list does not know goes to brain as it is, which answers not found; only a list still loading waits.
  const currentId = current?.id ?? (inboxId && (isUuid(inboxId) || inboxes !== null) ? inboxId : undefined);
  const base = inboxId ? `/inbox/${current ? address(current) : encodeURIComponent(inboxId)}` : "/inbox";
  const href = (to: { item?: string | null; state?: ItemState; kind?: string; assigned?: string; tag?: string; account?: string; network?: string }) => {
    // Comments keeps its filters in the address, the typed keyword included.
    if (comments) return commentsHref({ ...cf, ...(search.trim() ? { q: search.trim() } : {}) }, { item: to.item, state: to.state ?? state, view: params.get("view") === "none" ? "none" : undefined });
    const s = new URLSearchParams();
    if ((to.state ?? state) === "done") s.set("state", "done");
    if (to.item) s.set("item", to.item);
    if (search.trim()) s.set("q", search.trim());
    const k = to.kind ?? kind;
    if (k !== "all" && k) s.set("kind", k);
    if (to.assigned ?? assigned) s.set("assigned", to.assigned ?? assigned);
    if (to.tag ?? tag) s.set("tag", to.tag ?? tag);
    if (to.account ?? account) s.set("account", to.account ?? account);
    if (to.network ?? network) s.set("network", to.network ?? network);
    // Clear leaves its mark, so the default view does not come back until the next visit.
    if (params.get("view") === "none") s.set("view", "none");
    return s.size ? `${base}?${s}` : base;
  };

  // Comments waits for the accounts, which its set, network and account picks turn into account ids.
  const spec = comments && accounts !== null && !setWaits && !legacySet ? listArguments(scoped, Array.isArray(accounts) ? accounts : []) : null;
  // The Inbox sends the set's accounts with every list and count call; it waits for the accounts to know them.
  const setIds = !comments && Array.isArray(accounts) && !setWaits ? setAccountIds(accounts, setId) : undefined;
  // "All inboxes" holds DMs only: comments and mentions are on the Comments page. A custom inbox holds what it was made to hold.
  const kindQ = comments ? (spec?.kind ?? null) : current?.is_all ? "dm" : kind === "all" ? null : kind;
  const key = JSON.stringify([currentId, state, kindQ, q, assigned, tag, account, network, comments ? cf : null, spec !== null, setId, setIds ?? null]);
  // Every list call, the poll and Load more included, carries the same filters.
  const fetchItems = (id: string, cursor?: string | null) =>
    spec ? listItems(id, state, cursor, spec.kind, spec.search, spec.more) : listItems(id, state, cursor, kindQ, q, { assigned, tag, account, network, accountIds: setIds, conversations: true });
  const ready = Boolean(currentId) && (comments ? spec !== null : accounts !== null && !setWaits);
  // The view is narrowed past the inbox's own open list (the Done tab, a kind, a search, an
  // assignee, a tag, an account or a network), so the badge of the inbox being viewed follows
  // the filters instead of resting on the open total.
  const narrowed = state === "done" || kindQ !== null || q !== "" || Boolean(assigned || tag || account || network || setIds);
  // Comments badges its list under every filter; a custom inbox badges itself when narrowed; "All" asks only when the
  // header's set narrows it, since its own total counts every account.
  const wantsCount = comments ? Boolean(current) : Boolean(current && (!current.is_all || setIds) && narrowed);
  // The current inbox's own count under the filters on screen, keyed like the loaded page so a
  // late answer for another view is ignored. Null until it comes back.
  const [counted, setCounted] = useState<Record<string, number>>({});
  const ownCount = counted[key] ?? null;
  const fetchCount = (id: string) =>
    countItems(id, state, kindQ, q, spec ? spec.more : { assigned, tag, account, network, accountIds: setIds }).then((r) => {
      // Kept by the view it answers, so a late answer for another view never takes this one's place.
      if (!isFailure(r)) setCounted((c) => ({ ...Object.fromEntries(Object.entries(c).slice(-7)), [key]: r.count }));
    });
  // The Comments chips' numbers, keyed like the list and read by one call: a failed or malformed
  // answer leaves the labels plain rather than showing a zero that is not true.
  const commentsKey = comments && spec ? JSON.stringify([state, spec.search, spec.more]) : "";
  const [chipCounts, setChipCounts] = useState<{ key: string; counts: CommentCounts } | null>(null);
  const chips = comments && chipCounts?.key === commentsKey ? chipCounts.counts : null;
  const fetchChipCounts = () =>
    // Through an inbox the chips count its accounts; its keywords and unanswered rule are brain's to apply in the list only.
    getCommentCounts(scoped, Array.isArray(accounts) ? accounts.filter((a) => !fromInbox || fromInbox.account_ids.includes(a.id)) : [], state, spec?.search ?? "").then((r) => {
      if (!isFailure(r) && Number.isFinite(r.all) && r.by_network && typeof r.by_network === "object") setChipCounts({ key: commentsKey, counts: r });
    });
  const page = loaded?.key === key ? loaded.page : null;
  const setPage = (f: (p: Page | Failure | null) => Page | Failure | null) =>
    // A late answer for another inbox or tab leaves the newer page alone.
    setLoaded((l) => {
      if (l?.key !== key) return l;
      const next = f(l.page);
      return next ? { key, page: next } : l;
    });
  const items = page && !isFailure(page) ? page.items : [];
  // Group by post: on unless this person turned it off (kept per person on this device). Activity is never grouped.
  const groupPref = `comments-by-post:${user.id}`;
  const groupOff = useStored(groupPref) === "0";
  const byPost = comments && cf.show !== "activity" && !groupOff;
  const sorted = byPost ? groupByPost(items, page && !isFailure(page) ? page.counts : undefined) : [];
  // The groups keep the order they were first drawn in while the person works: a reply or Mark done takes a row out and
  // would otherwise sink its post under the others, so the list would jump away from the comment that opens next. The
  // order is taken again on a filter or tab change and on a reload of the page. A post not seen yet takes the place its
  // own order gives it: before the first known post that follows it, so more loaded goes to the end.
  const [pinned, setPinned] = useState<{ key: string; order: readonly string[] }>({ key: "", order: [] });
  const groupOrder = keepOrder(
    pinned.key === key ? pinned.order : [],
    sorted.map((g) => g.key),
  );
  if (pinned.key !== key || pinned.order.join("\n") !== groupOrder.join("\n")) setPinned({ key, order: groupOrder });
  const postGroups = groupOrder.map((k) => sorted.find((g) => g.key === k)!);
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  // J and K walk the rows in the order they are drawn, skipping folded groups.
  const ordered = byPost ? postGroups.flatMap((g) => (folded.has(g.key) ? [] : g.rows.map((r) => r.item))) : items;
  // A wide screen opens the first item rather than an empty reader: on Comments the comment its post card opens, else
  // the top row. The address is left alone, so filters, views and Back behave as before; a click or J names one.
  const wide = useWide();
  const firstUp = byPost ? postGroups[0]?.rows[0]?.item : ordered[0];
  // What opened by itself stays open while its row is in the list: a newer item on top must not take a reply being typed away.
  const [auto, setAuto] = useState<{ key: string; thread: string; id: string } | null>(null);
  const holds = !urlItem && wide && auto?.key === key && items.some((i) => threadKey(i) === auto.thread);
  const opens = holds ? auto : !urlItem && wide && firstUp ? { key, thread: threadKey(firstUp), id: firstUp.id } : null;
  // By value: a new object for the same row must not render again and again.
  if (opens?.key !== auto?.key || opens?.thread !== auto?.thread || opens?.id !== auto?.id) setAuto(opens);
  const asked = urlItem ?? opens?.id ?? null;
  // Until the item itself answers, its list row stands in, so a row opens at once.
  const detail = !asked ? null : shown && (shown.asked === asked || (!isFailure(shown.item) && isItem(shown.item, asked))) ? shown.item : (items.find((i) => isItem(i, asked)) ?? null);
  // The rest of this page goes by the item's id.
  const itemId = detail && !isFailure(detail) ? detail.id : asked && isUuid(asked) ? asked : null;
  // What is open, as the list knows it: a conversation matches its row whichever of its DMs the address names.
  const openKey = detail && !isFailure(detail) ? threadKey(detail) : itemId;
  // Read by the poll: the thread open here, and the state the reader has for it, so another tab's Mark done lands.
  const openRef = useRef<{ asked: string | null; thread: string | null; state: ItemState | null }>({ asked: null, thread: null, state: null });
  useLayoutEffect(() => {
    openRef.current = { asked, thread: openKey ?? null, state: detail && !isFailure(detail) ? detail.state : null };
  });
  // Another set is another list: the item named in the address may not be in it, and the reader would stay on it while the
  // list changed. The address drops it, so the reader follows the new list's first item. Only a move from one set to another
  // counts: the header learning its set when the page opens must keep an item the address names.
  const lastSet = useRef(setId);
  useEffect(() => {
    const before = lastSet.current;
    lastSet.current = setId;
    if (!before || !setId || before === setId || !urlItem) return;
    const path = comments ? "/comments" : base;
    const next = new URLSearchParams(params);
    next.delete("item");
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of the set
  }, [setId]);
  // Comments only: a new list (another tab, filter, set or search, or the page loaded again) opens its own first item. The item the address
  // names stays only while it is in that list; a link that opens the page keeps what it names, even a done comment beside
  // the open list, and a list with more pages may hold it further down.
  const listed = useRef<string | null>(null);
  const reloaded = useRef(typeof performance !== "undefined" && (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload");
  useEffect(() => {
    if (!comments || !page || isFailure(page)) return;
    const was = listed.current;
    listed.current = key;
    // Only the first list soon after the browser reloaded the page counts as a reload, not a later visit to the page.
    // eslint-disable-next-line react-hooks/purity -- read once, in an effect
    const byReload = was === null && reloaded.current && performance.now() < 20_000;
    if (was === key || (was === null && !byReload) || !urlItem) return;
    if (page.next || page.items.some((i) => isItem(i, urlItem))) return;
    const next = new URLSearchParams(params);
    next.delete("item");
    router.replace(next.size ? `${comments ? "/comments" : base}?${next}` : comments ? "/comments" : base, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a list that has just loaded
  }, [page, key]);
  // A move of the filters (a tick, a view, Clear) keeps the open item, and the keyword box follows the
  // address. Comments also keeps its Done tab: its views never hold the tab, while an Inbox view does.
  const goFilters = (to: string) => {
    const next = new URLSearchParams(to.split("?")[1] ?? "");
    if (comments && state === "done" && !next.has("state")) next.set("state", "done");
    if (urlItem && !next.has("item")) next.set("item", urlItem);
    carried.current = (next.get("q") ?? "").trim();
    setSearch(next.get("q") ?? "");
    const path = to.split("?")[0] || base;
    router.replace(next.size ? `${path}?${next}` : path, { scroll: false });
  };
  // The header takes an old address's set (the first live one), and the address drops it, so the list waits only a moment.
  useEffect(() => {
    if (!legacySet || sets === null) return;
    const live = listOf(cf.set).find((id) => sets.some((s) => s.id === id));
    if (live) setHeaderSet(live);
    const next = new URLSearchParams(params);
    next.delete("set");
    router.replace(next.size ? `/comments?${next}` : "/comments", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per old address, when the sets are in
  }, [legacySet, sets]);
  const views = useViews(
    comments ? "comments" : "inbox",
    params,
    goFilters,
    comments
      ? {
          href: (f, extra) => commentsHref(f as CommentFilters, { view: extra?.none ? "none" : undefined }),
          bare: (p) => [...p.keys()].every((k) => k === "state"),
        }
      : {
          href: (f, extra) => inboxFiltersHref(base, f, { view: extra?.none ? "none" : undefined }),
          bare: (p) => p.size === 0,
        },
  );
  // The Inbox's filters as the address has them, the keyword box included, and the view they match.
  const inboxShown = comments ? {} : inboxFilters({ kind, state, q: search.trim(), assigned, tag, account, network });
  const currentView = comments ? undefined : views.list.find((v) => sameInboxFilters(inboxShown, v.filters));
  const filtersOn = Object.keys(inboxShown).length > 0;
  // The posts of ours the comments hang off, for the line under a comment and the By post cards.
  const posts = usePosts(comments ? [...items.map((i) => i.post_id), cf.post] : []);
  // An inbox that only listens to comments lives on the Comments page: its address here says so,
  // then moves with the inbox's own filter. A DM inbox, or one with no kind ticked, stays.
  const commentsTo = !comments && current ? inboxCommentsHref(current) : null;
  useEffect(() => {
    if (!commentsTo) return;
    const timer = setTimeout(() => router.replace(commentsTo, { scroll: false }), 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the address of the inbox being opened is the rule
  }, [commentsTo]);
  // An old link keeps working across the split: a comment or mention opened in "All inboxes" moves to Comments, and a DM opened in Comments to the Inbox.
  useEffect(() => {
    if (!detail || isFailure(detail)) return;
    const at = address(detail);
    if (!comments && current?.is_all && detail.kind !== "dm") router.replace(commentsHref(isActivity(detail.kind) ? { show: "activity" } : {}, { item: at, state: detail.state === "done" ? "done" : "open" }), { scroll: false });
    else if (comments && detail.kind === "dm") router.replace(`/inbox?item=${at}${detail.state === "done" ? "&state=done" : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per item opened
  }, [detail && !isFailure(detail) ? detail.id : null, current?.id]);
  // When the counts were last asked for by the refresh below; kept across filter changes, which restart that effect.
  const countsAt = useRef(0);
  // The open totals move when an item is marked done or reopened; so does the narrowed count.
  const refreshCounts = () => {
    listInboxes().then((l) => Array.isArray(l) && setInboxes(l));
    if (current && wantsCount) fetchCount(current.id);
    if (comments && commentsKey) fetchChipCounts();
  };
  async function refreshNow() {
    if (refreshing === "busy") return;
    setRefreshing("busy");
    const r = await refreshInbox();
    if (isFailure(r)) setRefreshing(r === "rate_limited" ? "Too many refreshes. Try again in a minute." : "Could not check the networks. Try again.");
    else setRefreshing(refreshedWords(r));
    // Whatever it found is read in: the same filters again, and every count with them.
    setReloads((n) => n + 1);
    refreshCounts();
    refreshAttention();
    setTimeout(() => setRefreshing((s) => (s === "busy" ? s : null)), 6000);
  }
  const go = (item: { id: string; number?: number } | null, how: "push" | "replace" = "replace", reader = true) => {
    // The reader takes the focus on opening, unless the caller puts it on the row.
    if (item && reader) setOpened(item.id);
    heading.current = item?.id ?? null;
    router[how](href({ item: item && address(item) }), { scroll: false });
  };
  // The reply text written for each thread and not yet sent, so what a person typed outlives Mark done, J and K.
  const [drafts] = useState(() => new Map<string, string>());
  const [unsentText] = useState(() => () => [...drafts.values()].some((t) => t.trim()));
  useUnsavedWarning(true, unsentText);
  // The row that took the place of one that left: it holds the focus.
  const [landed, setLanded] = useState<{ id: string } | null>(null);
  // A reply just sent moved the list on: the next comment's reply box takes the focus, so the next answer can be typed at once.
  const afterReply = useRef(false);
  // The open row left the list (done, reopened, ticked and changed in bulk): the next one in the order drawn opens, or the
  // one before it when it was the last. It is the highlighted row, in view and in focus, and the reader shows it; with
  // nothing left the reader closes. `leaving` holds the other threads going with it.
  const advance = (from: number, leaving: ReadonlySet<string> = new Set()) => {
    const stays = (x: Item) => !leaving.has(threadKey(x));
    const next = ordered.slice(from + 1).find(stays) ?? ordered.slice(0, from).findLast(stays) ?? null;
    go(next, "replace", false);
    setLanded(next && { id: next.id });
  };
  useEffect(() => {
    if (!landed) return;
    const link = document.querySelector<HTMLElement>(`#row-${CSS.escape(landed.id)} a`);
    // On a phone the list is behind the reader: the reader takes the focus then.
    if (link?.offsetParent) {
      link.scrollIntoView({ block: "nearest" });
      link.focus({ preventScroll: true });
    } else queueMicrotask(() => setOpened(landed.id));
    if (!afterReply.current) return;
    afterReply.current = false;
    // The reader of the next comment takes a moment to draw: tried for a few frames, and never over a focus the person moved.
    // The box of the comment just answered is still there until the next one's reader replaces it.
    const old = document.getElementById("reply-text");
    let frames = 0;
    let frame = 0;
    const tryFocus = () => {
      const now = document.activeElement;
      // Not over a field the person went to meanwhile (the search box, another reply box).
      if (now instanceof HTMLElement && now.id !== "reply-text" && (now.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(now.tagName))) return;
      const box = document.getElementById("reply-text");
      if (replyBox.current && box && box !== old) return replyBox.current();
      if (++frames < 30) frame = requestAnimationFrame(tryFocus);
    };
    frame = requestAnimationFrame(tryFocus);
    return () => cancelAnimationFrame(frame);
  }, [landed]);
  // The open row stays in view when the list under it changes (rows that left, a poll's new ones).
  const openRow = landed?.id;
  const drawn = ordered.map((i) => i.id).join(" ");
  useEffect(() => {
    if (openRow) document.getElementById(`row-${openRow}`)?.scrollIntoView({ block: "nearest" });
  }, [openRow, drawn]);
  // Clear every filter that can hide items: the account or network, kind, assignee and tag. The
  // tab and the search stay.
  function clearFilters() {
    router.replace(href({ kind: "", assigned: "", tag: "", account: "", network: "", item: urlItem }), { scroll: false });
    // The button goes with the filter; the search box is the next useful stop.
    document.getElementById("inbox-search")?.focus();
  }
  // An empty search names what it looked for and offers this: the box empties at once, the rest of the filters stay.
  function clearSearch() {
    carried.current = "";
    setSearch("");
    const q = new URLSearchParams(window.location.search);
    q.delete("q");
    router.replace(`${window.location.pathname}${q.size ? `?${q}` : ""}`, { scroll: false });
    document.getElementById("inbox-search")?.focus();
  }

  // `ready` is a dependency because `key` can stay the same when it turns true: the accounts arriving after the header's
  // set (the Default set holds every account, so `setIds` is undefined before and after) changes nothing in the key, and
  // without it the list would stay on "Loading items" with nothing left to ask for it.
  useEffect(() => {
    if (!ready || !currentId) return;
    let live = true;
    fetchItems(currentId).then(
      (r) =>
        live &&
        setLoaded({
          key,
          // The counts come with the page: without them the header falls back to the loaded rows
          // until the next poll, which is exactly the number this change is about.
          page: isFailure(r) ? r : { items: r.items, next: r.next_cursor, ...(r.post_counts ? { counts: r.post_counts } : {}) },
        }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds every filter fetchItems reads
  }, [currentId, key, reloads, ready]);

  // The narrowed count of the inbox being viewed, asked with the list and after a reload. The
  // poll below and the item changes above keep it fresh; this covers a filter change.
  useEffect(() => {
    if (!ready || !currentId || !wantsCount) return;
    fetchCount(currentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds every filter fetchCount reads
  }, [currentId, key, reloads, current?.is_all, ready]);

  // The Comments chips' numbers, asked with the list and after a reload; the poll and an item's
  // change refresh them, so a number never outlives the list it labels.
  useEffect(() => {
    if (!comments || !commentsKey) return;
    fetchChipCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `commentsKey` holds every filter it reads
  }, [commentsKey, reloads]);

  useSearchInUrl(search, q, carried);

  // While the tab shows, fold the newest page into the list (and now and then refresh the open counts); a failed check waits for the next.
  useEffect(() => {
    if (!ready || !currentId) return;
    let live = true;
    if (countsAt.current === 0) countsAt.current = Date.now();
    const check = async (counts = false) => {
      if (document.visibilityState !== "visible") return;
      if (counts || Date.now() - countsAt.current >= COUNTS_AFTER_MS - 1000) {
        countsAt.current = Date.now();
        listInboxes().then((l) => live && Array.isArray(l) && setInboxes(l));
      }
      // The narrowed count rides the same path as the list, so the badge keeps up with the poll.
      if (current && wantsCount) fetchCount(current.id);
      if (comments && commentsKey) fetchChipCounts();
      const r = await fetchItems(currentId);
      if (!live || isFailure(r)) return;
      // A row whose Mark done or reply is still on its way is not put back by a page read before it landed.
      const fresh = { ...r, items: r.items.filter((x) => !patching.current.has(threadKey(x)) && !answering.current.has(threadKey(x))) };
      setLoaded((l) => (l?.key === key && !isFailure(l.page) ? { key, page: mergeFresh(l.page, fresh) } : l));
      // Another tab (or an automation) may have changed the open item: Mark done, reopen, a new DM. When the
      // fresh page no longer holds its thread, the reader reads the item again, so a second tab never acts on
      // a state that moved.
      const open = openRef.current;
      if (!open.asked || !open.thread || r.items.some((x) => threadKey(x) === open.thread)) return;
      const again = await getItem(open.asked);
      if (!live || isFailure(again)) return;
      const moved = again.state !== open.state;
      setShown((s) => (s && !isFailure(s.item) && threadKey(s.item) === open.thread ? { asked: s.asked, item: patched(s.item, again) } : s));
      if (moved) {
        // The tab that changed it moved the counts too; the poll's own check keeps them right here.
        listInboxes().then((l) => live && Array.isArray(l) && setInboxes(l));
        if (current && wantsCount) fetchCount(current.id);
        if (comments && commentsKey) fetchChipCounts();
      }
    };
    const timer = setInterval(() => check(), REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && check(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds every filter fetchItems reads
  }, [currentId, key, ready]);

  useEffect(() => {
    heading.current = null;
    if (!asked) return;
    // The address moved from the UUID to the number of the item already shown: nothing to read again.
    if (shown && !isFailure(shown.item) && isItem(shown.item, asked)) return;
    let live = true;
    getItem(asked).then((r) => {
      if (!live) return;
      if (!isFailure(r)) moveParam("item", asked, r);
      setShown({ asked, item: r });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shown` is read only to skip a second read of the item on show
  }, [asked]);

  // An old address with the inbox's UUID moves to its number.
  useEffect(() => {
    if (inboxId && current) moveToNumber(inboxId, current);
  }, [inboxId, current]);

  async function loadMore() {
    if (!currentId || isFailure(page) || !page?.next) return;
    setMore("loading");
    const r = await fetchItems(currentId, page.next);
    if (isFailure(r)) return setMore(r);
    setMore(null);
    // A refresh that replaced the list meanwhile has its own cursor; this page no longer follows it.
    const cursor = page.next;
    setPage((p) => (p && !isFailure(p) && p.next === cursor ? { items: [...p.items, ...r.items], next: r.next_cursor, counts: { ...p.counts, ...r.post_counts } } : p));
  }

  // A changed item: the detail shows it, the list keeps its row only while it fits the tab.
  // `refetch` is false while a reply is still being sent: brain would answer with the numbers from before it, so the counts
  // are moved on screen by `answeredNow` and read again when the send is over.
  function changed(i: Item, refetch = true) {
    const k = threadKey(i);
    setShown((s) => (s && !isFailure(s.item) && threadKey(s.item) === k ? { asked: s.asked, item: patched(s.item, i) } : s));
    // Done or reopened: the open counts moved.
    if (refetch) refreshCounts();
    setPage((p) =>
      p && !isFailure(p) ? { ...p, items: i.state === state ? p.items.map((x) => (threadKey(x) === k ? patched(x, i) : x)) : p.items.filter((x) => threadKey(x) !== k) } : p,
    );
  }

  // A reply to a comment or mention went out, which makes it done: like Mark done, the next one in the list opens.
  // A DM stays open after a reply, as a chat does, and so does anything that still fits the tab.
  function replied(i: Item, refetch = true) {
    const at = ordered.findIndex((x) => threadKey(x) === threadKey(i));
    changed(i, refetch);
    if (i.state !== state && at >= 0 && threadKey(i) === openKey) advance(at);
  }

  // A reply to a comment or mention was just written: it counts as answered at once and the next one opens, so the work
  // never waits on the network. The send goes on behind it; `unsent` puts the comment back if it did not go out.
  const answeredNow = (i: Item) => {
    afterReply.current = true;
    answering.current.add(threadKey(i));
    // The numbers move with it, at once: the list's badge, and the header's and sidebar's count of comments waiting.
    // Brain still counts it until the send is over, so nothing is asked of it now; the send's end reads them again.
    const was = ordered.find((x) => threadKey(x) === threadKey(i));
    if (was && was.state === "open") {
      setCounted((c) => (key in c ? { ...c, [key]: Math.max(0, c[key]! - 1) } : c));
      if (!was.replied_at) nudgeAttention({ comments: -1 });
    }
    replied(i, false);
  };
  // It went out after the reader had moved on: what brain holds is laid over the list; a comment brain left open comes back.
  function wentOutLater(name: string, r: Item) {
    answering.current.delete(threadKey(r));
    changed(r);
    if (r.state === state) putBack({ row: r, under: [] });
    setDelivered((d) => ({ name, n: (d?.n ?? 0) + 1 }));
  }
  function unsent(row: Item) {
    answering.current.delete(threadKey(row));
    // The reader may still show it as answered (no next item opened): it is open again there too, and the counts move back.
    changed(row);
    refreshAttention();
    putBack({ row, under: [] });
  }

  // Back in its place, unless the list already holds its thread: a poll may have brought a newer row of the conversation.
  const putBack = (u: Pick<Undo, "row" | "under">) =>
    setPage((p) => {
      if (!u.row || !p || isFailure(p)) return p;
      let items = p.items;
      // The comment and the replies that left with it.
      for (const row of [u.row, ...(u.under ?? [])]) {
        if (items.some((x) => threadKey(x) === threadKey(row))) continue;
        // By its time, as the list is ordered: an index from before would be off once other rows came or went.
        const older = items.findIndex((x) => x.received_at < row.received_at);
        const at = older < 0 ? items.length : older;
        items = [...items.slice(0, at), row, ...items.slice(at)];
      }
      return { ...p, items };
    });
  const failUndo = (u: Undo, problem: Failure, undoing = false) => setUndos((l) => [...l.filter((x) => x.id !== u.id), { ...u, problem, undoing }]);

  // Mark done: the row goes and the next item opens at once, the PATCH follows. A whole conversation for a DM.
  function markDone(i: Item) {
    const k = threadKey(i);
    if (patching.current.has(k)) return;
    patching.current.add(k);
    const at = ordered.findIndex((x) => threadKey(x) === k);
    const row = state === "open" && at >= 0 ? ordered[at]! : null;
    // A comment takes its open replies along, in one change; a reply goes alone.
    const top = isTopComment(i);
    const under = top && state === "open" ? repliesUnder(i, items).filter((x) => x.state === "open") : [];
    const done = top ? doneWithReplies(i, under) : setItemState(i.id, "done", i.kind === "dm").then((item) => (isFailure(item) ? item : { item, also: [] as string[] }));
    const saved = done.then((r) => (isFailure(r) ? r : r.item));
    const also = done.then((r) => (isFailure(r) ? [] : r.also));
    // Bluesky is told the conversation was read, as its own app would; best effort.
    if (i.kind === "dm" && i.platform === "bluesky") void runAction(i.id, { action: "mark_read" });
    const u: Undo = { id: ++lastId, item: i, row, saved, draft: drafts.has(k), under, also };
    setUndos((l) => [...l, u]);
    if (row) {
      const gone = new Set([row.id, ...under.map((x) => x.id)]);
      setPage((p) => (p && !isFailure(p) ? { ...p, items: p.items.filter((x) => !gone.has(x.id)) } : p));
      // The numbers follow the rows at once; the PATCH's end reads them again (and a refusal puts them back).
      setCounted((c) => (key in c ? { ...c, [key]: Math.max(0, c[key]! - gone.size) } : c));
      const waiting = [row, ...under].filter((x) => x.kind !== "dm" && !x.replied_at).length;
      if (waiting) nudgeAttention({ comments: -waiting });
      advance(at, new Set(under.map(threadKey)));
    }
    saved.then((r) => {
      patching.current.delete(k);
      if (isFailure(r)) {
        putBack(u);
        failUndo(u, r);
        refreshCounts();
        refreshAttention();
      } else if (row) refreshCounts();
      else changed(r);
    });
  }

  async function undoDone(u: Undo) {
    const k = threadKey(u.item);
    setUndos((l) => l.filter((x) => x.id !== u.id));
    // The done PATCH lands first, so the two can't cross.
    await u.saved;
    const also = (await u.also) ?? [];
    patching.current.add(k);
    // The same replies the Mark done closed come back with the comment, in one change.
    const r = also.length
      ? await bulkChange([u.item.id, ...also], { state: "open" }, false).then((b) => (isFailure(b) ? b : isBulkRefusal(b) ? ("not_found" as const) : { ...u.item, state: "open" as const }))
      : await setItemState(u.item.id, "open", u.item.kind === "dm");
    patching.current.delete(k);
    if (isFailure(r)) return failUndo(u, r, true);
    putBack(u);
    if (u.row) {
      refreshCounts();
      go(u.item);
    } else changed(r);
  }

  // The rows as drawn, so a folded group's comments are not ticked off screen, and only while the
  // filters are the ones the ticks were made under. Select all ticks the page's rows; a tick is a
  // thread, so for a DM it stands for the whole conversation.
  const picked = sel.key === key ? sel.keys : EMPTY_PICKED;
  const pageKeys = ordered.map(threadKey);
  const pickedRows = ordered.filter((i) => picked.has(threadKey(i)));
  const allPicked = pageKeys.length > 0 && pageKeys.every((k) => picked.has(k));
  const somePicked = pageKeys.some((k) => picked.has(k));
  const pick = (next: (p: ReadonlySet<string>) => ReadonlySet<string>) =>
    setSel((s) => ({ key, keys: next(s.key === key ? s.keys : EMPTY_PICKED) }));
  const togglePicked = (k: string) =>
    pick((p) => {
      const out = new Set(p);
      if (out.has(k)) out.delete(k);
      else out.add(k);
      return out;
    });
  const toggleAll = () => pick((p) => (allPicked ? new Set([...p].filter((k) => !pageKeys.includes(k))) : new Set([...p, ...pageKeys])));
  const clearPicked = () => {
    setSel({ key, keys: EMPTY_PICKED });
    setBulkSaid(null);
  };

  // Mark done, reopen or assign every ticked row, 200 in a request that either changes all of them
  // or none. The filters stay as they are; the list and the counts are read again.
  // Rows a later request did not get to: they stay ticked, and this says so.
  const leftKeys = (r: BulkLeft) => new Set(pickedRows.filter((i) => r.left?.ids.includes(i.id)).map(threadKey));
  const leftWords = (r: BulkLeft) =>
    r.left ? ` ${r.left.ids.length} ${r.left.ids.length === 1 ? "item was" : "items were"} not changed. ${problemText(r.left.problem, { ...inboxMessages, not_found: "One of them is no longer in this inbox." })}` : "";
  async function bulkRows(what: "done" | "open" | "assign", userId?: string) {
    if (bulkBusy) return;
    const rows = pickedRows;
    if (!rows.length) return;
    const who = members.find((m) => m.id === userId)?.name;
    setBulkBusy(true);
    setBulkSaid(null);
    const r = await bulkChange(rows.map((i) => i.id), what === "assign" ? { assigned_to: userId ?? null } : { state: what });
    setBulkBusy(false);
    if (typeof r === "string") {
      setBulkSaid(`Nothing changed. ${problemText(r, inboxMessages)}`);
      return;
    }
    if (isBulkRefusal(r)) {
      const named = r.ids.map((id) => {
        const row = items.find((i) => i.id === id);
        return row ? authorName(row.author) : "an item";
      });
      setBulkSaid(`Nothing changed: ${named.join(", ")} ${named.length === 1 ? "is" : "are"} no longer in this inbox.`);
      return;
    }
    // The open comment is one of the ticked ones and leaves this tab: the reader moves to one that stays.
    const open = ordered.findIndex((x) => threadKey(x) === openKey);
    const left = leftKeys(r);
    const done = new Set([...picked].filter((k) => !left.has(k)));
    if (what !== "assign" && what !== state && open >= 0 && done.has(openKey!)) advance(open, done);
    setSel({ key, keys: left });
    setBulkSaid(bulkWords(what, r, who) + leftWords(r));
    // The same filters, read again, and every count with them.
    setReloads((n) => n + 1);
    refreshCounts();
  }

  // Hiding or showing the ticked comments: asked first, because it changes what a page's readers
  // see. Only rows whose moderation offers the action are sent; a network that cannot hide a
  // comment is named in the question and left as it is.
  function askModerate(action: BulkModerationAction) {
    const plan = moderatePlan(pickedRows, action);
    if (!plan.ready) return;
    // Every ticked row is sent: brain skips the ones it cannot touch and names them, so the
    // summary comes from the answer rather than from a guess made when the row was ticked.
    setBulkAsk({ action, ids: pickedRows.map((i) => i.id), plan });
  }

  async function moderateRows() {
    const ask = bulkAsk;
    if (!ask || bulkBusy) return;
    setBulkAsk(null);
    setBulkBusy(true);
    setBulkSaid(null);
    const r = await bulkModerate(ask.ids, ask.action);
    setBulkBusy(false);
    if (typeof r === "string") {
      // A member's delete is refused by brain whatever the page shows; say what it means here.
      setBulkSaid(
        r === "forbidden"
          ? `Nothing changed. Only team owners and admins can ${ask.action === "delete" ? "delete comments" : "do that"}.`
          : `Nothing changed. ${problemText(r, inboxMessages)}`,
      );
      return;
    }
    if (isBulkRefusal(r)) {
      const named = r.ids.map((id) => {
        const row = items.find((i) => i.id === id);
        return row ? authorName(row.author) : "a comment";
      });
      // Nothing changed, so the ticks go too rather than being sent again and refused again.
      setSel({ key, keys: EMPTY_PICKED });
      setBulkSaid(`Nothing changed: ${named.join(", ")} ${named.length === 1 ? "is" : "are"} no longer in this inbox.`);
      return;
    }
    // The network behind each skipped id, for the line that says why it stayed.
    const networks: Record<string, string> = {};
    for (const row of r.results) {
      const found = items.find((i) => i.id === row.id);
      if (found) networks[row.id] = platformName(found.platform);
    }
    setSel({ key, keys: leftKeys(r) });
    setBulkSaid(bulkModerationWords(r, networks) + leftWords(r));
    setReloads((n) => n + 1);
    refreshCounts();
  }

  // One-key shortcuts. Done, assign and reply act through the reader's own controls, so they do what a click does.
  // A layout effect, so the handler of a render is in place when it commits: a key right after a move would otherwise meet the one of the render before.
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Space ticks the row in focus, as a list of checkboxes does. A box already in focus keeps
      // its own space, and typing keeps it too.
      if (e.key === " " && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const el = e.target as HTMLElement | null;
        if (el?.isContentEditable || el?.closest?.("input, textarea, select, [contenteditable], [role=menu]")) return;
        const row = el?.closest?.("[data-row-id]") as HTMLElement | null;
        if (!row?.dataset.rowId || document.querySelector("dialog[open]")) return;
        e.preventDefault();
        togglePicked(row.dataset.rowId);
        return;
      }
      const s = shortcutFor(e, keys);
      if (!s || document.querySelector("dialog[open]")) return;
      // Esc belongs to an open menu first, then drops the ticks, then the filters.
      if (e.key === "Escape" && (e.defaultPrevented || document.querySelector('[role="menu"], [role="listbox"], details[data-menu][open], [popover]:popover-open'))) return;
      if (e.key === "Escape" && pickedRows.length > 0) {
        e.preventDefault();
        clearPicked();
        return;
      }
      // Undo (Z, Cmd+Z, Ctrl+Z) takes the key only when there is something to undo: otherwise the browser keeps it.
      const last = s === "undo" ? [...undos].reverse().find((x) => !x.problem) : undefined;
      if (s === "undo" && !last) return;
      e.preventDefault();
      if (s === "next" || s === "previous") {
        const from = heading.current;
        const at = ordered.findIndex((x) => (from ? x.id === from : threadKey(x) === openKey || x.id === itemId));
        const n = at < 0 ? 0 : at + (s === "next" ? 1 : -1);
        if (!ordered[n]) return;
        go(ordered[n], "push");
        document.getElementById(`row-${ordered[n]!.id}`)?.scrollIntoView({ block: "nearest" });
      } else if (s === "done") {
        // A held key marks one item, not the whole list.
        if (!e.repeat) document.getElementById("mark-done")?.click();
      }
      else if (s === "undo") undoDone(last!);
      else if (s === "assign") assignMe.current?.();
      else if (s === "reply") (replyBox.current ?? (() => document.getElementById("reply-text")?.focus()))();
      else if (s === "search") document.getElementById("inbox-search")?.focus();
      else if (s === "nextInbox" || s === "previousInbox") {
        const next = comments ? null : stepInbox(list, current?.id, s === "nextInbox" ? 1 : -1);
        if (next) router.push(inboxCommentsHref(next) ?? `/inbox/${address(next)}`);
      } else if (s === "help") shortcuts.show();
      else if (s === "clear") views.clear();
      else {
        const v = views.byKey(s.slice(4));
        if (v) views.apply(v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const loadMoreButton = page && !isFailure(page) && page.next && (
    <>
      <button type="button" className="btn btn-secondary btn-sm mt-3" disabled={more === "loading"} onClick={loadMore}>
        {more === "loading" ? "Loading..." : "Load more"}
      </button>
      {isFailure(more) && (
        <p role="alert" className="waitlist-error mt-2">
          More items couldn&apos;t be loaded. {problemText(more)}
        </p>
      )}
    </>
  );
  // Replies that did not clearly go out, one line per thread, for the threads not on screen.
  const stuck = outbox.filter((p, n) => settled(p) && p.thread !== openKey && outbox.findIndex((x) => settled(x) && x.thread === p.thread) === n);
  // Replies still on their way for threads not on screen: the work went on, this says it is not lost.
  const flying = outbox.filter((p) => !settled(p) && p.thread !== openKey).length;
  const noAccounts = Array.isArray(accounts) && accounts.length === 0;
  const accountList = Array.isArray(accounts) ? accounts : [];
  const accountById = new Map(accountList.map((a) => [a.id, a]));
  // The accounts this inbox holds ("All inboxes" holds every inbox-capable one), and the account
  // menu built from them, grouped by network.
  // The header's set narrows them too: the menu offers only the set's accounts.
  const inTheSet = new Set(inSet(accountList, setId).map((a) => a.id));
  const heldAccounts = (current?.is_all ? inboxCapable(accountList) : accountList.filter((a) => current?.account_ids.includes(a.id))).filter((a) => inTheSet.has(a.id));
  // The accounts this page lists that cannot reply until they are connected again: one banner, not a notice per comment. Comments reads the header's set.
  const reconnecting = (comments ? commentCapable(inSet(accountList, setId)) : heldAccounts).filter(needsReconnectToReply);
  const reconnect = (c: Connection) => reconnectInPopup(connectOf(c), () => listConnections().then((r) => Array.isArray(r) && setAccounts(r)), true);
  const groups = accountGroups(heldAccounts.map((a) => a.id), accountList);
  const accountLabels = new Map(groups.flatMap((g) => g.accounts.map((a) => [a.value, a.label] as const)));
  // A filter on an account or network the new inbox does not hold goes as the inbox changes.
  useEffect(() => {
    // Both lists must be in: until the accounts load, no inbox holds any.
    if (comments || !current || !Array.isArray(accounts)) return;
    // One choice at a time: a crafted address with both keeps the account.
    if (account && network) return router.replace(href({ network: "" }), { scroll: false });
    if (account && !heldAccounts.some((a) => a.id === account)) router.replace(href({ account: "", network: "" }), { scroll: false });
    else if (network && !heldAccounts.some((a) => a.provider === network)) router.replace(href({ network: "", account: "" }), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the inbox and the chosen filter are the rule; heldAccounts follows both
  }, [currentId, current?.is_all, account, network, accounts]);
  const custom = list.filter((i) => !i.is_all);
  const left = Array.isArray(inboxes) && Array.isArray(accounts) ? unboxed(accountList, list).filter((a) => inTheSet.has(a.id)) : [];
  // The plan's inbox count is reached ("All inboxes" never counts); existing ones stay.
  const max = billing?.enabled ? billing.limits.inboxes : null;
  const atLimit = max != null && custom.length >= max;
  const nameOf = new Map(list.map((i) => [i.id, i.name]));
  // On small screens one pane shows at a time: inboxes, then items, then the item.
  const show = (pane: "inboxes" | "items" | "detail") =>
    (pane === "detail" ? asked : !asked) ? "block" : "hidden";
  // What the badge of the inbox being viewed counts: the view's own items, said plainly. Open
  // work on the Open tab, done work on the Done tab, and for activity (stored done, counted
  // whatever the tab) no word at all.
  const ownWord = state === "done" ? "done" : kindQ === "activity" ? "" : "open";
  const own = current && (!current.is_all || setIds) && ownCount !== null ? { n: ownCount, word: ownWord } : null;

  const emptyComments =
    state === "done"
      ? "Nothing marked done yet."
      : cf.show === "activity"
        ? "No follows, likes or reposts yet."
        : narrows(cf) || search.trim()
          ? search.trim()
            ? `No comments match "${search.trim()}".`
            : "No comments match these filters."
          : commentCapable(accountList).length > 0 && commentCapable(inSet(accountList, setId)).length === 0
            ? "No account in this set has comments to read. Pick another set at the top, or add accounts to this set on the Sets page."
            : commentCapable(accountList).length === 0
            ? "None of your accounts has comments to read yet. Connect Bluesky, Facebook, Instagram, Mastodon, Threads, X or YouTube under Accounts."
            : "No comments yet. New comments and mentions show up here within a minute.";
  // What a comment is on: the text of our post, else the caption brain read from the network, or
  // the video's title on YouTube.
  const postLine = (i: Item) =>
    excerpt(i.post?.text) ||
    excerpt(i.post_id ? posts.get(i.post_id)?.text : undefined) ||
    i.video?.title ||
    "";
  const rowKeys = (e: React.KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const links = [...e.currentTarget.querySelectorAll("a")];
    const next = links[links.indexOf(document.activeElement as HTMLAnchorElement) + step];
    if (!next) return;
    e.preventDefault();
    next.focus();
  };
  // One row of the list; Comments adds the network, the account and the post the comment is on.
  // Group by post: a quiet switch in the search row.
  const groupToggle = (
    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
      <input type="checkbox" className="size-4" checked={!groupOff} onChange={(e) => store(groupPref, e.target.checked ? "1" : "0")} />
      Group by post
    </label>
  );

  // `edge` is a row's place in its thread card when grouped by post: a top comment and its replies are one card.
  const renderRow = (i: Item, depth: 0 | 1 = 0, edge?: { first: boolean; last: boolean }) => {
    const selected = i.id === itemId || threadKey(i) === openKey;
    // A conversation row: its latest DM, with the count and whether anything in it is still open.
    const c = i.conversation;
    const dot = c ? (c.open_count > 0 ? "Unread" : null) : i.replied_at ? null : "Unanswered";
    const lastReply = i.replied_at ? i.replies.findLast((r) => r.kind === "public")?.text : undefined;
    return (
      <li
        key={i.id}
        id={`row-${i.id}`}
        data-row-id={threadKey(i)}
        className={`group/row relative flex items-start ${edge ? `border-x border-ink/10 bg-paper ${edge.first ? "mt-2 rounded-t-2xl border-t first:mt-0" : "border-t"} ${edge.last ? "rounded-b-2xl border-b" : ""}` : ""} ${depth ? "ml-6 border-l-2 border-ink/10" : ""} ${selected ? "bg-signal/[0.07] shadow-[inset_3px_0_0_var(--color-signal)]" : "hover:bg-ink/[0.03]"}`}
      >
        <input
          type="checkbox"
          // With a mouse the tick takes the avatar's place on hover or focus, or on every row once one is ticked, so
          // the row needs no gutter for it; touch keeps the tick beside the row.
          className={`mt-3 ml-2 size-6 shrink-0 accent-[var(--color-signal-deep)] pointer-fine:absolute pointer-fine:top-4 pointer-fine:left-[1.125rem] pointer-fine:z-10 pointer-fine:m-0 ${somePicked ? "" : "pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:focus-visible:opacity-100"}`}
          checked={picked.has(threadKey(i))}
          onChange={() => togglePicked(threadKey(i))}
          aria-label={`Select the ${kindName[i.kind]} from ${authorName(i.author)}`}
        />
        <Link
          href={href({ item: address(i) })}
          scroll={false}
          onClick={() => setOpened(i.id)}
          aria-current={selected ? "true" : undefined}
          className="flex min-w-0 flex-1 gap-2.5 px-3 py-2.5 focus-visible:outline-offset-[-3px]"
        >
          <span className={`shrink-0 ${somePicked ? "pointer-fine:opacity-0" : "pointer-fine:group-hover/row:opacity-0 pointer-fine:group-has-[input:focus-visible]/row:opacity-0"}`}>
            <AuthorAvatar author={i.author} size="size-9" />
          </span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              {dot && (
                <>
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-signal" title={dot} />
                  <span className="sr-only">{dot}:</span>
                </>
              )}
              <strong className="min-w-0 truncate">{authorName(i.author)}</strong>
              {/* The handle gives way first when the row is narrow. */}
              {i.author.handle && i.author.name && <span className="min-w-0 shrink-[4] truncate text-sm text-ink-soft">@{i.author.handle}</span>}
              <time dateTime={c?.last_at ?? i.received_at} className="ml-auto shrink-0 text-xs text-ink-soft">
                {relativeTime(c?.last_at ?? i.received_at)}
              </time>
            </span>
            <span className="line-clamp-2 text-sm text-ink-soft">{itemSummary(i)}</span>
            {/* A comment already answered stays in its place, marked, with what was said under it. */}
            {comments && !c && lastReply && (
              <span className="flex min-w-0 items-baseline gap-1 text-xs text-ink-soft">
                <span className="shrink-0 font-bold">Replied:</span>
                <span className="line-clamp-1 min-w-0">{lastReply}</span>
              </span>
            )}
            {/* A reply whose comment is not drawn above it says which comment it answers, and what was done to that one. */}
            {comments && !c && i.reply_to && !(byPost && depth === 1) && <ReplyLine parent={i.reply_to} />}
            {comments && !byPost && postLine(i) && <span className="truncate text-xs text-ink-soft">On: {postLine(i)}</span>}
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
              {/* Each page's own kind goes without saying: comments on Comments, DMs in the Inbox. */}
              {i.kind !== (comments ? "comment" : "dm") && <KindBadge kind={i.kind} />}
              {comments && !byPost && (
                <span className="badge max-w-48 truncate">
                  {platformName(i.platform)}
                  {accountById.get(i.social_account_id) ? `: ${accountName(accountById.get(i.social_account_id)!)}` : ""}
                </span>
              )}
              {comments && i.moderation?.liked && (
                <span className="badge inline-flex items-center gap-1" title="You liked this comment">
                  <Icon name="heart" className="size-3 fill-current" />
                  Liked
                </span>
              )}
              {c && <span className="text-xs text-ink-soft">{messageCount(c.count)}</span>}
              {/* With one custom inbox every row would carry the same chip. */}
              {current?.is_all &&
                custom.length > 1 &&
                i.inbox_ids?.flatMap((id) => {
                  const n = nameOf.get(id);
                  return n ? [<span key={id} className="badge max-w-32 truncate">{n}</span>] : [];
                })}
              {i.assigned_to && (
                <span className="ml-auto grid size-5 place-items-center rounded-full bg-ink text-[0.65rem] font-bold text-paper" title={`Assigned to ${i.assigned_to.name}`}>
                  <span aria-hidden="true">{i.assigned_to.name.charAt(0).toUpperCase()}</span>
                  <span className="sr-only">Assigned to {i.assigned_to.name}</span>
                </span>
              )}
            </span>
          </span>
        </Link>
      </li>
    );
  };

  const renderGroup = (g: PostGroup) => {
    const shut = folded.has(g.key);
    const acct = accountById.get(g.accountId);
    const first = g.rows[0]?.item;
    if (!first) return null;
    const title = g.elsewhere ? "Mentions elsewhere" : g.post?.text || (g.post?.ours ? "A post of yours" : `A ${platformName(g.platform)} post`);
    // The post's own count when brain sent one: the page may hold only some of its comments.
    const n = g.total;
    const noun = g.elsewhere ? "mention" : "comment";
    const at = g.post?.at ?? first.received_at;
    const look = postCardStyle[familyOf(g.platform)];
    const glyph = platformOf(g.platform);
    // The post is the group's anchor: it opens the comment a person most likely came to answer, the earliest
    // unanswered one, else the first drawn. The list calls the same address a click on that comment does.
    const target = firstToAnswer(g);
    // Whose post it is: the account that received it, or for a mention elsewhere, the person who wrote it.
    const who =
      g.elsewhere || !acct
        ? { name: authorName(first.author), handle: first.author.handle, avatar: first.author.avatar_url }
        : { name: accountName(acct), handle: acct.handle, avatar: acct.avatar_url };
    return (
      <section key={g.key} aria-label={`Comments on ${excerpt(title) || title}`} className="grid gap-1.5">
        {/* The post, drawn in its network's own shape: its own surface and edge, the basic line always there,
            the full words folding open. A click anywhere on it opens the comment the group starts at. */}
        <article className={`relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-3 text-sm ${look.card}`}>
          <div className="flex items-start gap-2.5">
            <PostFace url={who.avatar} name={who.name} size="size-9" />
            <div className="min-w-0 flex-1">
              <Link
                href={href({ item: address(target) })}
                scroll={false}
                onClick={() => setOpened(target.id)}
                className="block min-w-0 after:absolute after:inset-0 after:content-[''] focus-visible:outline-offset-4"
              >
                <span className={`block truncate ${look.name}`}>{who.name}</span>
                <span className="sr-only">, open the first comment</span>
              </Link>
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-soft">
                {who.handle && <span className="min-w-0 truncate">{atHandle(who.handle)}</span>}
                {who.handle && <span aria-hidden="true">·</span>}
                <time dateTime={at}>{new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</time>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {glyph && <PlatformIcon platform={glyph} className="size-3.5 opacity-60" />}
                  {platformName(g.platform)}
                </span>
              </p>
            </div>
            {g.post?.media && <Thumb src={g.post.media} className="size-10 rounded-md" />}
            <button
              type="button"
              aria-expanded={!shut}
              aria-label={`${shut ? "Show" : "Hide"} the comments on ${excerpt(title) || title}`}
              className="relative z-10 grid size-8 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink"
              onClick={() => setFolded((f) => (f.has(g.key) ? new Set([...f].filter((k) => k !== g.key)) : new Set([...f, g.key])))}
            >
              <Icon name="down" className={`size-4 transition-transform ${shut ? "-rotate-90" : ""}`} />
            </button>
          </div>
          <Caption text={title} />
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
            {/* Two numbers, not a sentence: how many, and how many still wait. The words are the tooltip. */}
            <span className="inline-flex items-center gap-2.5" title={`${n} ${n === 1 ? noun : `${noun}s`}${g.unanswered > 0 ? `, ${g.unanswered} unanswered` : ""}`}>
              <span className="sr-only">
                {n} {n === 1 ? noun : `${noun}s`}
                {g.unanswered > 0 ? `, ${g.unanswered} unanswered` : ""}
              </span>
              <span aria-hidden="true" className="inline-flex items-center gap-1 tabular-nums">
                <Icon name="comment" className="size-3.5" />
                {n}
              </span>
              {g.unanswered > 0 && (
                <span aria-hidden="true" className="inline-flex items-center gap-1 tabular-nums">
                  <span className="size-2 rounded-full bg-signal" />
                  {g.unanswered}
                </span>
              )}
            </span>
            {g.post?.url && (
              <a href={g.post.url} target="_blank" rel="noreferrer" className="relative z-10 inline-flex items-center gap-1 hover:text-ink" title={`Open on ${platformName(g.platform)}`}>
                <Icon name="external" className="size-3.5" />
                <span className="sr-only">Open on {platformName(g.platform)} (opens a new tab)</span>
              </a>
            )}
            {g.post?.ours && cf.post !== g.post.ours.id && g.rows.length > 1 && (
              // A chip, not another link: the post chip under the filters is the one place it narrows the list.
              <button
                type="button"
                className="relative z-10 hover:text-ink hover:underline"
                onClick={() => router.replace(commentsHref({ ...cf, post: g.post!.ours!.id }), { scroll: false })}
              >
                Only this post
              </button>
            )}
          </p>
        </article>
        {/* The comments under it, as one thread: a rail, replies indented further, newest first like the groups. */}
        {!shut && (
          <ul aria-label="Comments" className="ml-2.5 border-l-2 border-ink/10 pl-1.5">
            {g.rows.flatMap((r, n) => {
              const next = g.rows[n + 1];
              const row = renderRow(r.item, r.depth, { first: r.depth === 0, last: next ? next.depth === 0 || Boolean(next.parent) : true });
              return r.parent ? [<ReplyParent key={`parent-${r.item.id}`} parent={r.parent} />, row] : [row];
            })}
          </ul>
        )}
      </section>
    );
  };

  // Nothing to read and nothing narrowing the list: no reader to pick from, no shortcuts to learn, nothing to group.
  const nothingYet =
    page !== null && !isFailure(page) && items.length === 0 && !asked &&
    (comments ? !narrows(cf) && !search.trim() : !(q || account || network || kind !== "all" || assigned || tag));

  return (
    // From lg up the inbox fills the window under the top bar (3rem) and main's padding (2rem twice); each pane scrolls on its own.
    // Comments: the filter bar across the top, then the list and the reader side by side.
    <div className={`grid grid-cols-[minmax(0,1fr)] gap-6 lg:h-[calc(100dvh-7rem)] lg:gap-4 xl:gap-6 ${nothingYet ? "lg:grid-cols-[minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"} ${reconnecting.length > 0 ? "lg:grid-rows-[auto_auto_minmax(0,1fr)]" : "lg:grid-rows-[auto_minmax(0,1fr)]"}`}>
      {/* A notice about the accounts, not a row of the list: it leads the page, above the filters, at full width. */}
      {reconnecting.length > 0 && (
        <div className={`${asked ? "hidden" : "block"} lg:col-span-2 lg:block`}>
          <ReconnectBanner accounts={reconnecting} canManage={canManage} onReconnect={reconnect} />
        </div>
      )}
      {comments ? (
        <aside aria-label="Views and filters" className={`${asked ? "hidden" : "block"} lg:col-span-2 lg:block`}>
          <CommentsPanel
            filters={cf}
            accounts={inSet(accountList, setId)}
            setId={setId}
            members={members}
            tags={tagOptions}
            views={views}
            canManage={canManage}
            search={search}
            go={views.move}
            posts={posts}
            counts={chips}
            inboxes={list}
          />
        </aside>
      ) : (
      <aside aria-label="Views and filters" className={`${asked ? "hidden" : "block"} lg:col-span-2 lg:block`}>
        {/* The same bar as Comments: saved filters, the inboxes as tabs, then the filters. It wraps on a phone. */}
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterGroup title={currentView ? `Saved filters: ${currentView.name}` : "Saved filters"} wide>
            <SavedViews
              id="inbox-views-heading"
              scope="inbox"
              noun="the Inbox"
              example="For example: Instagram, unassigned"
              filters={inboxShown}
              active={filtersOn}
              current={currentView}
              views={views}
              showActive
              confirmDelete
            />
          </FilterGroup>
          <nav aria-labelledby="inboxes-heading" className="flex min-w-0 flex-wrap items-center gap-1">
            <h2 id="inboxes-heading" className="sr-only">
              Inboxes
            </h2>
            {inboxes === null ? (
              <span role="status" className="h-7 w-40 rounded-full bg-ink/5 motion-safe:animate-pulse">
                <span className="sr-only">Loading inboxes...</span>
              </span>
            ) : isFailure(inboxes) ? (
              <p role="alert" className="waitlist-error">
                Inboxes couldn&apos;t be loaded. {problemText(inboxes)}
              </p>
            ) : (
              <ul className="flex flex-wrap items-center gap-1">
                {inboxes.filter((i) => i.is_all || i.id === current?.id || !setIds || i.account_ids.some((id) => inTheSet.has(id))).map((i) => {
                  const active = i.id === current?.id;
                  // A number counts the whole team's open items: with a set picked only the inbox on screen has a count for that set.
                  const badge = setIds && !active ? { n: 0, word: "" } : inboxBadge(i, current?.id, own);
                  // A comments-only inbox opens on Comments; what it listens to is in its name for a screen reader and on hover.
                  const toComments = inboxCommentsHref(i);
                  const listens = `${i.is_all && setIds ? "DMs from every account in this set" : listeningSummary({ kinds: i.filters.kinds, accountIds: i.account_ids, accounts: accountList, all: i.is_all, follows: i.filters.follows })}${toComments ? " Opens Comments." : ""}`;
                  return (
                    <li key={i.id} className="flex items-center">
                      <Link
                        href={toComments ?? `/inbox/${address(i)}`}
                        aria-current={active ? "page" : undefined}
                        title={listens}
                        className={`flex max-w-56 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold focus-visible:outline-offset-2 ${
                          active ? "bg-ink text-paper" : "text-ink-soft hover:bg-ink/5 hover:text-ink"
                        }`}
                      >
                        <span className="truncate">{inboxName(i)}</span>
                        <span className="sr-only">{listens}</span>
                        {Boolean(badge.n) && (
                          <span className={`badge tabular-nums ${active ? "bg-paper/15 text-paper" : "tone"}`} data-kind="dm">
                            {badge.n}
                            <span className="sr-only">
                              {" "}
                              {badge.word}
                              {badge.word ? " " : ""}in {inboxName(i)}
                            </span>
                          </span>
                        )}
                      </Link>
                      {canManage && !i.is_all && active && (
                        <button
                          type="button"
                          className="grid size-7 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink"
                          aria-label={`Edit ${i.name}`}
                          title={`Edit ${i.name}`}
                          onClick={() => setEditing(i)}
                        >
                          <Icon name="edit" className="size-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {canManage &&
              (atLimit ? (
                <span className="text-xs text-ink-soft">{planLimit("inboxes")}</span>
              ) : (
                <button type="button" className="flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink" onClick={() => setEditing("new")}>
                  <Icon name="plus" className="size-4" />
                  New inbox
                </button>
              ))}
          </nav>
          {!current?.is_all && <FilterMenu label="Kind" value={kind} options={kindOptions} onChange={(v) => router.replace(href({ kind: v, item: urlItem }), { scroll: false })} />}
          <AccountMenu
            value={chosen}
            groups={groups}
            onChange={(v) =>
              router.replace(
                v.startsWith(NETWORK_PREFIX)
                  ? href({ network: v.slice(NETWORK_PREFIX.length), account: "", item: urlItem })
                  : href({ account: v, network: "", item: urlItem }),
                { scroll: false },
              )
            }
          />
          <FilterMenu label="Assigned" value={assigned} options={assignedOptions} onChange={(v) => router.replace(href({ assigned: v, item: urlItem }), { scroll: false })} />
        </div>
        {Array.isArray(inboxes) && custom.length === 0 && (
          <p className="mt-2 text-sm text-ink-soft">
            <strong className="text-ink">No inboxes yet.</strong> Group accounts into an inbox, for example one per brand.
          </p>
        )}
        {left.length > 0 && custom.length > 0 && (
          <details className="mt-1 text-xs text-ink-soft">
            <summary className="w-fit cursor-pointer hover:text-ink">{left.length === 1 ? "1 account is" : `${left.length} accounts are`} in no inbox</summary>
            <p className="mt-1 max-w-prose">
              {left.length === 1 ? "1 account is" : `${left.length} accounts are`} in no inbox: {left.map((a) => `${accountLabel(a)} on ${platformName(a.provider)}`).join(", ")}.{" "}
              {left.length === 1 ? "Its" : "Their"} DMs show only in All inboxes, and comments are on the Comments page.
            </p>
          </details>
        )}
      </aside>
      )}

      <section aria-labelledby="items-heading" className={`${show("items")} grid content-start gap-3 lg:flex lg:flex-col lg:gap-0`}>
        <h2 id="items-heading" className={`flex items-center gap-2 font-display text-lg font-extrabold tracking-tight ${(!comments && current) || (comments && fromInbox) ? "lg:mb-0.5" : "lg:mb-3"}`}>
          {comments ? "Comments" : current ? inboxName(current) : "Inbox"}
          {comments && ownCount !== null && (
            <span className="badge tone tabular-nums" data-testid="comments-count">
              {ownCount.toLocaleString()}
              <span className="sr-only"> {kindQ === "activity" ? "activity items" : state === "done" ? "done" : "open"} under these filters</span>
            </span>
          )}
        </h2>
        {!comments && current && (
          // What the open inbox listens to, the same one line as the switcher.
          <p className="-mt-2 text-sm text-ink-soft lg:mb-3" data-testid="inbox-summary">
            {listeningSummary({ kinds: current.filters.kinds, accountIds: current.account_ids, accounts: accountList, all: current.is_all, follows: current.filters.follows })}
          </p>
        )}
        {comments && fromInbox && (
          // The inbox the list is filtered by keeps its name and its line here.
          <p className="-mt-2 text-sm text-ink-soft lg:mb-3" data-testid="inbox-summary">
            In the inbox &quot;{inboxName(fromInbox)}&quot;: {listeningSummary({ kinds: fromInbox.filters.kinds, accountIds: fromInbox.account_ids, accounts: accountList, follows: fromInbox.filters.follows })}
          </p>
        )}
        {goneInbox && (
          <p role="status" className="card p-3 text-sm">
            The inbox in this filter was deleted, so every comment is listed.
          </p>
        )}
        {commentsTo && (
          <p role="status" className="card p-3 text-sm">
            This inbox listens to comments, so it opens on the Comments page with its filter.
          </p>
        )}
        <div className="grid gap-2 lg:mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative block min-w-0 flex-1 basis-48">
              <span className="sr-only">Search {comments ? "comments" : current ? inboxName(current) : "this inbox"}</span>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft" />
              <input id="inbox-search" type="search" maxLength={100} className="field w-full py-1.5 pl-9" placeholder={comments ? "Search comments" : "Search text or author"} value={search}
                onChange={(e) => {
                  carried.current = null;
                  setSearch(e.target.value);
                }}
              />
            </label>
            <nav aria-label="State" className="flex shrink-0 gap-0.5 rounded-full bg-ink/5 p-1">
              {(["open", "done"] as const).map((s) => (
                <Link
                  key={s}
                  aria-current={state === s ? "true" : undefined}
                  href={href({ state: s, item: urlItem })}
                  className={`rounded-full px-3 py-1 text-center text-sm font-bold ${state === s ? "bg-paper text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
                >
                  {s === "open" ? "Open" : "Done"}
                </Link>
              ))}
            </nav>
            <button type="button" className="icon-btn" aria-label="Refresh" title="Read Facebook and Instagram now" aria-busy={refreshing === "busy"} disabled={refreshing === "busy"} onClick={refreshNow}>
              <Icon name="repeat" className={refreshing === "busy" ? "animate-spin" : ""} />
            </button>
            {comments && cf.show !== "activity" && !nothingYet && groupToggle}
          </div>
          <p role="status" className="hint">
            {refreshing === "busy" ? "Reading Facebook and Instagram…" : refreshing}
          </p>
          {!comments && (kind !== "all" || assigned || tag || account || network) && (
            <ul aria-label="Active filters" className="flex flex-wrap items-center gap-1.5">
              {account && (
                <li className={chip}>
                  Account: {accountLabels.get(account) ?? "one account"}
                  <Link href={href({ account: "", item: urlItem })} scroll={false} aria-label="Clear the account filter" className={chipClear}>
                    <Icon name="close" className="size-3" />
                  </Link>
                </li>
              )}
              {network && (
                <li className={chip}>
                  Network: {platformName(network)}
                  <Link href={href({ network: "", item: urlItem })} scroll={false} aria-label={`Clear the ${platformName(network)} filter`} className={chipClear}>
                    <Icon name="close" className="size-3" />
                  </Link>
                </li>
              )}
              {kind !== "all" && (
                <li className={chip}>
                  {kindOptions.find((o) => o.value === kind)?.label}
                  <Link href={href({ kind: "", item: urlItem })} scroll={false} aria-label="Clear the kind filter" className={chipClear}>
                    <Icon name="close" className="size-3" />
                  </Link>
                </li>
              )}
              {assigned && (
                <li className={chip}>
                  Assigned: {assignedOptions.find((o) => o.value === assigned)?.label ?? "one person"}
                  <Link href={href({ assigned: "", item: urlItem })} scroll={false} aria-label="Clear the assigned filter" className={chipClear}>
                    <Icon name="close" className="size-3" />
                  </Link>
                </li>
              )}
              {tag && (
                <li className={chip}>
                  Tag: {tag}
                  <Link href={href({ tag: "", item: urlItem })} scroll={false} aria-label={`Clear the tag filter ${tag}`} className={chipClear}>
                    <Icon name="close" className="size-3" />
                  </Link>
                </li>
              )}
            </ul>
          )}
        </div>
        {(flying > 0 || delivered) && (
          <p role="status" className="card p-2 text-sm lg:mb-3" data-testid="reply-status">
            {flying > 0 ? `Sending ${flying === 1 ? "a reply" : `${flying} replies`}...` : `Reply to ${delivered?.name} sent.`}
          </p>
        )}
        {stuck.map((p) => (
          <p key={p.thread} role="alert" className="waitlist-error lg:mb-3">
            <button type="button" className={linkButton} onClick={() => go({ id: p.itemId, number: p.itemNo }, "push")}>
              A reply to {p.name} {p.unsure ? "may not have been sent" : "was not sent"}
            </button>
          </p>
        ))}
        {pickedRows.length > 0 && (
          // The bulk bar, once a row is ticked: Select all and what to do with the ticked rows.
          <div className="flex flex-wrap items-center gap-2 lg:mb-3">
            <label className="flex items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-signal-deep)]"
                checked={allPicked}
                onChange={toggleAll}
                ref={(el) => {
                  if (el) el.indeterminate = somePicked && !allPicked;
                }}
                aria-label="Select all on this page"
              />
              Select all
            </label>
            {pickedRows.length > 0 && (
              <div role="group" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold tabular-nums" data-testid="picked-count">
                  {pickedRows.length} selected
                </span>
                <button type="button" className="btn btn-secondary btn-sm" disabled={bulkBusy} onClick={() => bulkRows("done")}>
                  Mark done
                </button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={bulkBusy} onClick={() => bulkRows("open")}>
                  Reopen
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkBusy || moderatePlan(pickedRows, "hide").ready === 0}
                  onClick={() => askModerate("hide")}
                  title="Hide the selected Facebook and Instagram comments"
                >
                  Hide
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkBusy || moderatePlan(pickedRows, "unhide").ready === 0}
                  onClick={() => askModerate("unhide")}
                  title="Show the selected Facebook and Instagram comments again"
                >
                  Show
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkBusy || moderatePlan(pickedRows, "hold").ready === 0}
                  onClick={() => askModerate("hold")}
                  title="Hold the selected YouTube comments for review"
                >
                  Hold
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={bulkBusy || moderatePlan(pickedRows, "publish").ready === 0}
                  onClick={() => askModerate("publish")}
                  title="Publish the selected YouTube comments again"
                >
                  Publish
                </button>
                {canManage && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={bulkBusy || moderatePlan(pickedRows, "delete").ready === 0}
                    onClick={() => askModerate("delete")}
                    title="Delete the selected Facebook and Instagram comments for good"
                  >
                    Delete
                  </button>
                )}
                <label className="flex items-center gap-1 rounded-full border border-ink/15 py-1 pr-1 pl-3 text-sm text-ink-soft">
                  Assign to
                  <select
                    className="max-w-40 cursor-pointer truncate rounded-full bg-transparent py-0.5 pr-1 font-bold text-ink"
                    value=""
                    disabled={bulkBusy}
                    onChange={(e) => e.target.value && bulkRows("assign", e.target.value)}
                    aria-label="Assign the selected items to"
                  >
                    <option value="">Pick a member</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="btn btn-quiet btn-sm" disabled={bulkBusy} onClick={clearPicked}>
                  Clear
                </button>
              </div>
            )}
          </div>
        )}
        {bulkSaid && (
          <p role="status" tabIndex={-1} id="bulk-said" className="card p-2 text-sm lg:mb-3" data-testid="bulk-said">
            {bulkSaid}
          </p>
        )}
        {/* p-px keeps the card's 1px ring inside the scroller. */}
        <div className="grid content-start gap-3 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:p-px">
          {noAccounts ? (
            <div className="card grid gap-3 p-5">
              <p>
                <strong className="block">No accounts connected</strong>
                <span className="text-ink-soft">
                  {comments
                    ? "Connect a Bluesky, Facebook, Instagram, Mastodon, Threads, X or YouTube account and the comments and mentions on it land here. LinkedIn comments need LinkedIn's approval."
                    : "Connect a Bluesky, Facebook, Instagram, Mastodon or X account and its DMs land here. Comments and mentions are on the Comments page."}
                </span>
              </p>
              <Link href="/connections" className="btn btn-primary justify-self-start">
                Connect an account
              </Link>
            </div>
          ) : page === null ? (
            <div role="status" className="h-64 rounded-2xl bg-ink/5 motion-safe:animate-pulse">
              <span className="sr-only">Loading items...</span>
            </div>
          ) : isFailure(page) ? (
            <p role="alert" className="waitlist-error">
              Items couldn&apos;t be loaded. {problemText(page)}
            </p>
          ) : items.length === 0 ? (
            <>
            <p className="card p-5 text-ink-soft">
              {comments ? (
                emptyComments
              ) : account
                ? `Nothing from ${accountLabels.get(account) ?? "this account"} here.`
                : network
                ? `Nothing from ${platformName(network)} here.`
                : q
                ? `Nothing matches "${q}".`
                : assigned || tag
                ? "Nothing matches these filters."
                : state === "done"
                ? "Nothing marked done yet."
                : kind !== "all"
                  ? "No items of this kind here."
                  : current && !current.is_all && current.account_ids.length === 0
                  ? "This inbox has no accounts. Edit it to add some."
                  : current?.is_all
                  ? "No DMs yet. New DMs show up here within a minute. Comments and mentions are on the Comments page."
                  : "Nothing here yet. New comments, mentions and DMs show up here within a minute."}
            </p>
            {comments && (narrows(cf) || search.trim()) && (
              <button type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={views.clear}>
                Clear filters
              </button>
            )}
            {!comments && q && (
              <button type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={clearSearch}>
                Clear search
              </button>
            )}
            {!comments && (account || network || kind !== "all" || assigned || tag) && (
              <button type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={clearFilters}>
                Clear filters
              </button>
            )}
            {loadMoreButton}
            </>
          ) : byPost ? (
            <>
              {/* A card per post, the comments of every account under it. Up and Down move between rows, across cards. */}
              <div className="grid gap-3" onKeyDown={rowKeys}>
                {postGroups.map(renderGroup)}
              </div>
              {page?.next && <p className="text-xs text-ink-soft">Counts are of the comments loaded so far: Load more for the rest.</p>}
              {loadMoreButton}
            </>
          ) : (
            <>
              <ul aria-label="Items" className="card divide-y divide-ink/10 overflow-hidden" onKeyDown={rowKeys}>
                {items.map((i) => renderRow(i))}
              </ul>
              {loadMoreButton}
            </>
          )}
        </div>
      </section>

      {!nothingYet && <section aria-label="Item" className={`${show("detail")} lg:block lg:overflow-y-auto lg:overscroll-contain lg:p-px`}>
        <Link href={href({ item: null })} scroll={false} className="mb-3 flex items-center gap-1 text-sm font-bold text-ink-soft hover:text-ink lg:hidden">
          <Icon name="left" className="size-4" />
          Back to {comments ? "Comments" : current ? inboxName(current) : "the inbox"}
        </Link>
        {!asked ? (
          <div className="hidden h-full place-content-center justify-items-center gap-3 p-8 text-center text-sm text-ink-soft lg:grid">
            <p>Pick an item to read it and reply.</p>
            {hintParts.length > 0 && (
              <p>
                {hintParts.map((part, n) => (
                  <Fragment key={n}>
                    {n > 0 && ", "}
                    {part}
                  </Fragment>
                ))}
                .
              </p>
            )}
            <button type="button" className="btn btn-quiet btn-sm" onClick={shortcuts.show}>
              All shortcuts{keys.help !== null && <> <Key>{shortcutKeyLabel(keys.help)}</Key></>}
            </button>
          </div>
        ) : detail === null ? (
          <div role="status" className="h-80 rounded-2xl bg-ink/5 motion-safe:animate-pulse">
            <span className="sr-only">Loading the item...</span>
          </div>
        ) : isFailure(detail) ? (
          <p role="alert" className="waitlist-error">
            This item couldn&apos;t be loaded. {problemText(detail, replyMessages)}
          </p>
        ) : (
          <Detail
            key={detail.id}
            item={detail}
            row={items.find((x) => threadKey(x) === openKey)}
            focus={opened === detail.id}
            account={accountList.find((a) => a.id === detail.social_account_id)}
            accountsLoaded={Array.isArray(accounts)}
            me={user}
            canManage={canManage}
            members={members}
            tagOptions={tagOptions}
            pending={outbox.filter((p) => p.thread === openKey)}
            setPending={setOutbox}
            onChange={changed}
            onReplied={replied}
            onAnsweredNow={answeredNow}
            onDelivered={wentOutLater}
            onUnsent={unsent}
            onDone={markDone}
            onReconnect={() => {
              const c = accountList.find((a) => a.id === detail.social_account_id);
              if (c) reconnect(c);
            }}
            drafts={drafts}
            onRegisterAssign={(run) => (assignMe.current = run)}
            onRegisterReply={(run) => (replyBox.current = run)}
          />
        )}
      </section>}

      {undos.map((u) => (
        <UndoNotice key={u.id} u={u} who={authorName(u.item.author)} why={u.problem ? problemText(u.problem, inboxMessages) : null} setUndos={setUndos} onUndo={() => undoDone(u)} />
      ))}
      {bulkAsk && (
        <Dialog
          title={askCopy[bulkAsk.action].title}
          onClose={() => setBulkAsk(null)}
        >
          <p className="text-sm">
            {askCopy[bulkAsk.action].about}{" "}
            {bulkAsk.plan.ready} {bulkAsk.plan.ready === 1 ? "comment" : "comments"} will be{" "}
            {askCopy[bulkAsk.action].done}, up to 60 a minute.
            {bulkAsk.plan.already > 0 && (
              <> {bulkAsk.plan.already} {bulkAsk.plan.already === 1 ? "is" : "are"} already {askCopy[bulkAsk.action].was} and will be left alone.</>
            )}
            {bulkAsk.plan.cannot.length > 0 && (
              <>
                {" "}
                {bulkAsk.plan.cannot.join(", ")} {bulkAsk.plan.cannot.length === 1 ? "has" : "have"} no such moderation here, so those are left as they are.
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setBulkAsk(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${bulkAsk.action === "delete" ? "btn-danger" : "btn-primary"}`}
              onClick={moderateRows}
              data-testid="bulk-moderate-confirm"
            >
              {askCopy[bulkAsk.action].yes} {bulkAsk.plan.ready} {bulkAsk.plan.ready === 1 ? "comment" : "comments"}
            </button>
          </div>
        </Dialog>
      )}

      {editing && (
        <InboxEditor
          inbox={editing === "new" ? null : editing}
          accounts={accountList}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setInboxes((l) => (Array.isArray(l) ? (l.some((x) => x.id === saved.id) ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved]) : l));
            // The saved inbox comes without its count, and new filters change it.
            listInboxes().then((l) => Array.isArray(l) && setInboxes(l));
            if (editing === "new") getBilling().then((r) => !isFailure(r) && setBilling(r));
            // Its filters changed, so its items did too.
            if (saved.id === currentId) setReloads((n) => n + 1);
          }}
          onDeleted={(id) => {
            setInboxes((l) => (Array.isArray(l) ? l.filter((x) => x.id !== id) : l));
            if (id === current?.id) router.replace("/inbox");
          }}
        />
      )}
    </div>
  );
}

const stills: Attachment["kind"][] = ["image", "sticker", "gif"];

// A thumbnail linking to the file. Meta's links expire: a still that no longer loads falls back to the kind's label.
// no-referrer: the platform learns nothing beyond the link it gave out.
function AttachmentLink({ a }: { a: Attachment }) {
  const [broken, setBroken] = useState(false);
  const name = attachmentName[a.kind];
  const still = a.preview_url ?? (stills.includes(a.kind) ? a.url : undefined);
  return (
    <a href={a.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="group relative block rounded-xl hover:opacity-90">
      {still && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- a platform link that expires, not ours to optimize
        <img src={proxiedImage(still)} alt={name} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-28 rounded-xl border border-ink/10 bg-canvas object-cover" />
      ) : (
        <span className="badge tone gap-1">
          {name}
          <Icon name="external" className="size-3.5" />
        </span>
      )}
      <span className="sr-only"> (view the original, opens in a new tab)</span>
    </a>
  );
}

function Attachments({ items }: { items?: Attachment[] }) {
  if (!items?.length) return null;
  return (
    <ul aria-label="Attachments" className="flex max-w-[90%] flex-wrap gap-2">
      {items.map((a, n) => (
        <li key={n}>
          <AttachmentLink a={a} />
        </li>
      ))}
    </ul>
  );
}

// The reactions people put on a message, one short chip each, under it. A person's name is shown
// when brain knows it; the chip says the whole sentence to a screen reader.
function Reactions({ items }: { items?: Reaction[] }) {
  if (!items?.length) return null;
  return (
    <ul aria-label="Reactions" className="flex max-w-[90%] flex-wrap items-center gap-1 text-xs text-ink-soft">
      {items.map((r, n) => {
        const who = r.name ?? r.handle;
        return (
          <li key={`${r.reacted_at}-${n}`} className="flex items-center gap-1 rounded-full bg-ink/5 px-2 py-0.5">
            <span aria-hidden>{r.emoji}</span>
            {who && (
              <span aria-hidden className="max-w-40 truncate">
                {who}
              </span>
            )}
            <span className="sr-only">{who ? `${who} reacted with ${r.emoji}` : `Reacted with ${r.emoji}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

const Key = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded-md border border-ink/20 bg-paper px-1.5 py-0.5 font-mono text-xs font-bold text-ink">{children}</kbd>
);

// The reply box grows with its text up to this height, then scrolls.
const REPLY_MAX_PX = 192;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Detail({
  item,
  row,
  account,
  accountsLoaded,
  focus,
  me,
  canManage,
  members,
  tagOptions,
  pending,
  setPending,
  onChange,
  onReplied,
  onAnsweredNow,
  onUnsent,
  onDelivered,
  onDone,
  onReconnect,
  drafts,
  onRegisterAssign,
  onRegisterReply,
}: {
  item: Item;
  // The list row of this item or, for a DM, of its conversation.
  row?: Item;
  account?: Connection;
  // Whether the accounts have loaded: until they do, a missing one is not a removed one.
  accountsLoaded: boolean;
  focus: boolean;
  me: Person;
  // Owners and admins block, hide, report and delete replies.
  canManage: boolean;
  members: Person[];
  tagOptions: string[];
  // This thread's replies not yet confirmed, and the Inbox's setter over all of them.
  pending: Pending[];
  setPending: (f: (l: Pending[]) => Pending[]) => void;
  onChange: (i: Item) => void;
  // A sent reply to a comment or mention: the list moves on to the next one.
  onReplied: (i: Item) => void;
  // A reply to a comment or mention is on its way: answered at once, the next one opens. `onUnsent` puts the row back.
  onAnsweredNow: (i: Item) => void;
  onUnsent: (row: Item) => void;
  // A reply that counted as answered at once has now gone out.
  onDelivered: (name: string, r: Item) => void;
  onDone: (i: Item) => void;
  onReconnect: () => void;
  // The reply text written for each thread and not sent, kept by the Inbox so Mark done, J and K never lose it.
  drafts: Map<string, string>;
  // Handed the reader's Assign to me, so the A key reaches it while the Details tab is closed.
  onRegisterAssign?: (run: (() => void) | null) => void;
  // Handed the reply box, so the R key opens the Reply tab before it focuses the box.
  onRegisterReply?: (run: (() => void) | null) => void;
}) {
  const dm = item.kind === "dm";
  // The comment or the reply under it that the box answers: the opened item unless a row's Reply picked another.
  const [picked, setPicked] = useState<Item | null>(null);
  const target = replyTarget(item, picked ?? item);
  // A draft per target, so switching between the comment and a reply never mixes two answers.
  const draftOf = (t: Item | null) => (t && t.id !== item.id ? `${threadKey(item)}>${t.id}` : threadKey(item));
  const draftKey = draftOf(picked);
  const [text, setText] = useState(() => drafts.get(draftKey) ?? "");
  useEffect(() => {
    if (text) drafts.set(draftKey, text);
    else drafts.delete(draftKey);
  }, [text, draftKey, drafts]);
  // The pictures on the reply being written (a public Bluesky reply, a Facebook or Instagram DM, a Facebook comment reply).
  const attached = useReplyPictures();
  // The reader's three tabs: replying, everything about the item that is not replying, and what the rules did.
  // The last one a person picked is remembered on this device, per person.
  const tabKey = `reader-tab:${me.id}`;
  const remembered = useStored(tabKey);
  // The post card starts folded so the comment is on screen; this remembers a person's choice.
  const postOpenPref = `comment-post-open:${me.id}`;
  const postFoldId = `post-fold-${item.id}`;
  const [postOpen, setPostOpen] = useState(useStored(postOpenPref) === "1");
  const [tab, setTab] = useState<ReaderTab>(() => (remembered === "details" || remembered === "automations" ? remembered : "reply"));
  const tabsId = useId();
  const pickTab = (next: ReaderTab) => {
    setTab(next);
    store(tabKey, next);
  };
  // A real tablist: Left and Right go round, Home and End go to the ends, and the panel follows the focus.
  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const at = READER_TABS.findIndex((t) => t.key === tab);
    const to = e.key === "ArrowRight" ? (at + 1) % READER_TABS.length : e.key === "ArrowLeft" ? (at + READER_TABS.length - 1) % READER_TABS.length : e.key === "Home" ? 0 : e.key === "End" ? READER_TABS.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    const next = READER_TABS[to]!.key;
    pickTab(next);
    document.getElementById(`${tabsId}-tab-${next}`)?.focus();
  };
  // A generated reply on its way: the box waits, since a second send would answer the same person twice.
  const [generating, setGenerating] = useState(false);
  // A DM opens as its whole conversation: null while it loads.
  const [convo, setConvo] = useState<ConversationPage | null>(null);
  const [convoProblem, setConvoProblem] = useState<Failure | null>(null);
  const [earlier, setEarlier] = useState<Failure | "loading" | null>(null);
  // The unsure reply whose Send again waits for a yes.
  const [confirming, setConfirming] = useState<number | null>(null);
  const [reloads, setReloads] = useState(0);
  // The posts above an item, read from Bluesky as the account sees them.
  const [read, setRead] = useState<{ id: string; context: ThreadContext | Failure } | null>(null);
  const [sent, setSent] = useState<{ text: string; n: number } | null>(null);
  // Saving the typed text as a saved reply: null, or the name being typed.
  const [naming, setNaming] = useState<string | null>(null);
  const [kept, setKept] = useState<Problem | "saved" | null>(null);
  const action = useAction();
  const meta = useAction();
  const who = item.assigned_to ?? null;
  // The team's members, with me and whoever has the item even when the list did not load or they left.
  const people = [...members, me, ...(who ? [who] : [])].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const threadRef = useRef<HTMLOListElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const pickTarget = (t: Item | null) => {
    const next = t?.id === item.id ? null : t;
    setPicked(next);
    setText(drafts.get(draftOf(next)) ?? "");
    boxRef.current?.focus();
  };
  // What the team's automations did here: the count in the metadata line, the reasons behind Why? under the thread.
  const automations = useItemAutomations(item.id);
  // The reply box's own suggestions: the button in its toolbar, the panel under it.
  const suggests = useReplySuggestions(item.id);

  // The newest page of the conversation, again whenever the list shows a newer DM in it.
  const newest = row?.id;
  useEffect(() => {
    if (!dm) return;
    let live = true;
    getConversation(item.id).then((r) => {
      if (!live) return;
      setConvoProblem(isFailure(r) ? r : null);
      if (!isFailure(r)) setConvo((c) => mergeConversation(c, r));
    });
    return () => {
      live = false;
    };
    // Read again too when a reply of this thread settles: it may have gone out while another item was open.
  }, [dm, item.id, newest, reloads, pending.length]);

  const acts = useItemActions(item);
  const aboveId = hasThread(item) ? item.id : null;
  // null while they load.
  const loaded = read?.id === aboveId ? read.context : null;
  // The post card above already shows the post, so the thread lists only what sits under it.
  const above = loaded && !isFailure(loaded) && hasPostCard(item) ? { ...loaded, posts: belowPost(loaded.posts, item.post) } : loaded;
  useEffect(() => {
    if (!aboveId) return;
    let live = true;
    getThread(aboveId).then((context) => live && setRead({ id: aboveId, context }));
    return () => {
      live = false;
    };
  }, [aboveId]);

  // A comment's replies that are items of their own, nested under it; read again when a reply of this thread settles.
  const [under, setUnder] = useState<{ id: string; items: Item[] } | null>(null);
  const withReplies = item.kind === "comment" || item.kind === "mention";
  useEffect(() => {
    if (!withReplies) return;
    let live = true;
    // A reply list brain could not read is no replies, not a broken reader.
    getReplyItems(item.id).then((r) => live && !isFailure(r) && setUnder({ id: item.id, items: Array.isArray(r.items) ? r.items : [] }));
    return () => {
      live = false;
    };
  }, [withReplies, item.id, reloads, pending.length]);
  const tree = replyTree(item, under?.id === item.id ? under.items : []);
  const depthOf = new Map(tree.map((n) => [n.item.id, n.depth]));
  const thread = dm ? (convo?.items ?? []) : tree.map((n) => n.item);
  // A reply goes to the latest message of a conversation, or to the comment or reply picked.
  const latest = dm ? (thread.at(-1) ?? item) : target.to;
  // A comment's thread in its tree order, each reply under the one it answers, our replies under theirs.
  const rows = dm ? chatRows(thread) : tree.flatMap((n) => chatRows([n.item]).filter((r) => r.type !== "day"));
  // A Meta DM says under our last reply when the person read it; nothing when Meta never said, or for a comment.
  const lastUs = rows.findLast((r) => r.type === "us");
  const seen = dm ? readByThem(rows, item.read_by_them_at) : null;
  const isOpen = item.state === "open" || (dm && ((row?.conversation?.open_count ?? 0) > 0 || thread.some((i) => i.state === "open")));
  const provider = account?.provider ?? item.platform;
  const max = maxFor(item.kind, provider, account);
  const platform = platformName(account?.provider ?? "bluesky");
  const count = replyLength(provider, text, dm);
  const sending = generating || pending.some((p) => !settled(p));
  // A Facebook or Instagram comment that is no longer there: asked of brain once for each comment opened, in the background.
  // When it is gone the person is told, and OK keeps it as deleted and done and opens the next one.
  const [goneId, setGoneId] = useState<string | null>(null);
  const [goneBusy, setGoneBusy] = useState(false);
  const [goneProblem, setGoneProblem] = useState<string | null>(null);
  const checkable = !dm && item.kind === "comment" && (item.platform === "facebook" || item.platform === "instagram") && !item.replied_at && item.moderation?.deleted !== true;
  useEffect(() => {
    if (!checkable || checkedGone.has(item.id)) return;
    checkedGone.add(item.id);
    let live = true;
    checkItem(item.id).then((r) => {
      if (live && !isFailure(r) && r.exists === false) setGoneId(item.id);
    });
    return () => {
      // Not answered before the person moved on: asked again when it is opened next.
      if (live) checkedGone.delete(item.id);
      live = false;
    };
  }, [checkable, item.id]);
  async function closeGone() {
    setGoneBusy(true);
    setGoneProblem(null);
    const r = await settleGone(item.id);
    setGoneBusy(false);
    if (isFailure(r)) return setGoneProblem("That did not work: Facebook or Instagram may still show this comment. Try again in a moment.");
    setGoneId(null);
    setGoneProblem(null);
    onReplied(r);
  }
  // Pictures on a reply, where `replyImageSupport` says the network takes them. A picture still uploading or failed holds the reply back, so
  // it never goes out as text alone.
  const imagesOn = replyImageSupport(item.platform, dm).supported;
  const block = imagesOn ? picturesBlock(attached.pictures) : null;
  // Meta: how long a DM can still be answered (never for Bluesky), and a deleted comment takes no reply.
  const win = dm ? (latest.reply_window ?? item.reply_window) : null;
  // The note counts down while the item stays open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!win) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [win]);
  const note = win ? windowNote(win, now) : null;
  const deleted = item.moderation?.deleted === true;
  // The account this came from is gone (not merely still loading), or its sign-in expired. Both leave the item
  // readable and answerable only through a note, never a dead end.
  const gone = accountsLoaded && !account;

  const assign = (id: string | null) =>
    meta.run("assign", () => assignItem(item.id, id, dm), (r) => {
      onChange(r);
      return r.assigned_to ? `Assigned to ${r.assigned_to.name}.` : "Unassigned.";
    });
  // Assign to me stays reachable by its key while the Details tab is closed.
  useLayoutEffect(() => {
    onRegisterAssign?.(() => assign(me.id));
    return () => onRegisterAssign?.(null);
  });
  // R opens the Reply tab and puts the focus in the box, even while another tab shows.
  useLayoutEffect(() => {
    onRegisterReply?.(() => {
      flushSync(() => pickTab("reply"));
      boxRef.current?.focus();
    });
    return () => onRegisterReply?.(null);
  });
  const dropDraft = () =>
    meta.run("draft", () => discardDraft(item.id), (r) => {
      onChange(r);
      return "Draft thrown away.";
    });
  const saveTags = (tags: string[]) =>
    meta.run("tags", () => updateContact(item.contact_id!, { tags }), (c) => {
      onChange({ ...item, contact_tags: c.tags });
      return "Tags saved.";
    });
  async function keep() {
    const name = naming?.trim();
    if (!name) return;
    const r = await createSnippet({ kind: "reply", name, body: text });
    setKept(isProblem(r) ? r : "saved");
    if (!isProblem(r)) setNaming(null);
  }

  // Opened from the list: focus moves here (on a phone the list is gone). A shared link leaves focus alone.
  useEffect(() => {
    if (focus) headingRef.current?.focus();
  }, [focus]);

  // A conversation opens at its newest message and follows each new one.
  const lastKey = `${rows.at(-1)?.key}:${pending.length}`;
  useEffect(() => {
    const el = threadRef.current;
    if (dm && el) el.scrollTop = el.scrollHeight;
  }, [dm, lastKey]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    // A hidden panel measures nothing, so sizing it there would leave a 2px box; the tab is read again
    // when it is shown, and a hidden one keeps its natural height.
    if (el.offsetParent === null) return;
    // 2px for the borders, which scrollHeight leaves out.
    el.style.height = `${Math.min(el.scrollHeight + 2, REPLY_MAX_PX)}px`;
  }, [text, tab]);

  async function loadEarlier() {
    const first = convo?.items[0];
    if (!first) return;
    setEarlier("loading");
    const r = await getConversation(item.id, first.id);
    if (isFailure(r)) return setEarlier(r);
    const el = threadRef.current;
    const fromEnd = el ? el.scrollHeight - el.scrollTop : 0;
    flushSync(() => {
      setEarlier(null);
      setConvo((c) => c && { items: [...r.items.filter((i) => !c.items.some((x) => x.id === i.id)), ...c.items], has_more: r.has_more });
    });
    // The messages on screen stay where they were.
    if (el) el.scrollTop = el.scrollHeight - fromEnd;
  }

  const change = (id: number, to: Partial<Pending>) => setPending((l) => l.map((x) => (x.id === id ? { ...x, ...to } : x)));
  const drop = (id: number) => setPending((l) => l.filter((x) => x.id !== id));
  // A reply that went out: the thread shows it, and for a DM it closed every open DM of the conversation.
  // `announce` is false for a generated reply, whose own row says it was sent, so the box does not repeat it.
  function settle(r: Item, announce = true) {
    if (dm) setConvo((c) => c && { ...c, items: c.items.map((i) => (i.id === r.id ? r : i.state === "open" ? { ...i, state: "done" } : i)) });
    else if (announce) setSent((d) => ({ text: "Reply sent.", n: (d?.n ?? 0) + 1 }));
    if (dm) onChange(r);
    else onReplied(r);
  }
  function wentOut(p: Pending, r: Item, quiet = false) {
    p.pictures?.forEach((x) => URL.revokeObjectURL(x.preview));
    drop(p.id);
    // Already answered on screen and the reader has moved on: only what brain holds is laid over the list.
    if (quiet) {
      onDelivered(p.name, r);
    } else settle(r);
  }
  // The reply did not clearly go out after it counted as answered: the comment comes back open, in its place.
  const cameBack = (p: Pending, quiet: boolean) => {
    if (quiet && p.back) onUnsent(p.back);
  };

  // The reply is in the thread before brain answers. A refusal marks it Not sent with Retry. No clear answer
  // is not a refusal: brain may have sent it, so the thread is read again and only a confirmed Send again resends.
  async function send(p: Pending) {
    setSent(null);
    setConfirming(null);
    // Only the first send of a reply to a comment counted as answered at once; a Retry waits for the answer like a DM does.
    const quiet = p.fresh === true && !dm;
    setPending((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? { ...x, failed: undefined, unsure: false, fresh: false } : x)) : [...l, { ...p, fresh: false }]));
    // A retry goes where the reply was first meant to go, whatever the box points at now.
    // A job picked up from the item after a reload is waited for, never queued a second time.
    const r = p.job
      ? await waitForReply(p.job, dm ? latest.id : p.itemId)
      : await replyToItem(dm ? latest.id : p.itemId, p.text, dm, replyImages(p.pictures ?? []), p.suggestion, (queued) =>
          change(p.id, { job: queued.id }),
        );
    if (!isFailure(r) && "id" in r) return wentOut(p, r, quiet);
    if (isFailure(r)) {
      cameBack(p, quiet);
      return change(p.id, { failed: problemText(r, replyMessages), job: undefined });
    }
    // An upload brain no longer holds: a plain Retry would send the same dead link, so Edit puts the pictures back to upload again.
    if ("code" in r) {
      cameBack(p, quiet);
      // Meta says the comment is gone: asked again, and when it is, the person is told what to do with it.
      if (r.code === "not_found" && checkable) checkItem(item.id).then((c) => !isFailure(c) && c.exists === false && setGoneId(item.id));
      return change(p.id, { failed: sendMessages[r.code] ?? r.message, stale: r.code === "image_gone", job: undefined });
    }
    const again = dm ? await getConversation(item.id) : await getItem(p.itemId);
    const got = isFailure(again) ? [] : "items" in again ? again.items : [again];
    const there = sentAlready(got, p.text);
    if (!there) {
      cameBack(p, quiet);
      return change(p.id, { unsure: true, job: undefined });
    }
    if (!isFailure(again) && "items" in again) setConvo((c) => mergeConversation(c, again));
    wentOut(p, there, quiet);
  }

  // A reply still queued or sending when the page reloaded: pick it up from the item (or the DM
  // conversation) and wait for the same job, so Sending... stays instead of being forgotten.
  const onWay = item.pending_reply ?? (dm ? convo?.items.find((x) => x.pending_reply)?.pending_reply : undefined);
  const resumed = useRef(new Set<string>());
  useEffect(() => {
    if (!onWay || resumed.current.has(onWay.id)) return;
    const job = onWay;
    // A turn of the event loop keeps this effect out of the render that brought the item in.
    const timer = setTimeout(() => {
      if (resumed.current.has(job.id)) return;
      resumed.current.add(job.id);
      // A local send already waiting for this job keeps its own row and poll.
      if (pending.some((x) => x.job === job.id)) return;
      const pictures = job.input.images?.length
        ? job.input.images.map((img, n) => ({
            key: -(n + 1),
            name: "image",
            preview: img.url,
            state: "ready" as const,
            url: img.url,
            alt: img.alt ?? "",
          }))
        : undefined;
      void send({
        id: ++lastId,
        thread: threadKey(item),
        itemId: item.id,
        itemNo: item.number,
        name: authorName(item.author),
        text: job.input.text,
        pictures,
        suggestion: job.input.suggestion,
        job: job.id,
      });
    }, 0);
    return () => clearTimeout(timer);
    // `send` reads the current reader; the job id is what makes this pick up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onWay?.id]);

  // A generated reply sent from its row: the same path and the same rule as the box, with no blind retry.
  // The suggestion Use put in the box, until the reply goes out; another item's reader starts without one.
  const used = useRef<{ item: string; picked: PickedSuggestion } | null>(null);
  async function replyWithSuggestion(text: string, picked: PickedSuggestion): Promise<Suggested> {
    if (!dm) {
      sendNow({ id: ++lastId, thread: threadKey(item), itemId: latest.id, itemNo: latest.number, name: authorName(latest.author), text, suggestion: picked });
      return { state: "sent" };
    }
    setSent(null);
    setGenerating(true);
    try {
      const r = await replyToItem(latest.id, text, dm, [], picked);
      if (!isFailure(r) && "id" in r) {
        settle(r, false);
        return { state: "sent" };
      }
      if (isFailure(r)) return { state: "failed", line: problemText(r, replyMessages) };
      if ("code" in r)
        return {
          state: "failed",
          line: sendMessages[r.code] ? `${sendMessages[r.code]} (${r.code})` : r.message,
        };
      const again = dm ? await getConversation(item.id) : await getItem(latest.id);
      const got = isFailure(again) ? [] : "items" in again ? again.items : [again];
      const there = sentAlready(got, text);
      if (!there) return { state: "unsure" };
      if (!isFailure(again) && "items" in again) setConvo((c) => mergeConversation(c, again));
      settle(there, false);
      return { state: "sent" };
    } finally {
      setGenerating(false);
    }
  }

  function onReply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Ctrl+Enter submits even while the button is disabled.
    if (sending || !text.trim() || count > max || note?.blocked || block) return;
    const p: Pending = {
      id: ++lastId,
      thread: threadKey(item),
      itemId: dm ? item.id : latest.id,
      itemNo: dm ? item.number : latest.number,
      name: authorName(dm ? item.author : latest.author),
      text,
      pictures: imagesOn && attached.pictures.length ? attached.pictures : undefined,
      suggestion: used.current?.item === item.id ? used.current.picked : undefined,
    };
    used.current = null;
    // The last open item closes this reader before its effect can forget the draft, and the sent text would be back in
    // the box when the item is opened again.
    drafts.delete(draftKey);
    setText("");
    attached.clear();
    sendNow(p);
  }

  // A DM goes out and is waited for, as a chat does. A comment or mention is answered on screen now and the next one opens;
  // the send follows and brings it back if it fails. Its pictures stay with the reply, kept in the outbox, where a failed one
  // is shown with Retry.
  function sendNow(p: Pending) {
    // A reply under a comment closes that reply alone, not the comment: it is waited for, and nothing advances.
    if (dm || latest.id !== item.id) return void send(p);
    const at = new Date().toISOString();
    void send({ ...p, fresh: true, back: row ?? item });
    onAnsweredNow({
      ...item,
      state: "done",
      replied_at: at,
      replies: [...(item.replies ?? []), { id: `sending-${p.id}`, kind: "public", text: p.text, remote_id: null, remote_url: null, sent_by: me.id, automation_id: null, created_at: at }],
    });
  }

  const reopen = () =>
    action.run("state", () => setItemState(item.id, "open", dm), (r) => {
      if (dm) setConvo((c) => c && { ...c, items: c.items.map((i) => ({ ...i, state: "open" })) });
      onChange(r);
      return "Reopened.";
    });

  const messages = row?.conversation?.count;
  // The post a comment or mention answers leads the reader, small; the conversation follows it.
  const showsPost = hasPostCard(item);
  // The thread draws this very comment as one of its rows, so the row carries the person and the menu.
  const inline = !dm && rows.some((r) => r.type === "them" && r.item.id === item.id);
  // The rule builder, started from this item's account: the AI draft template for a comment, the plain one otherwise.
  const ruleHref =
    item.kind === "comment" || item.kind === "mention"
      ? `/automations/new?template=comment-ai-draft&accounts=${item.social_account_id}`
      : "/automations/new";
  return (
    // From lg up the card is at least as tall as the reader, which is the one thing that scrolls; the footer sticks to its bottom.
    <article
      className={`card grid grid-cols-[minmax(0,1fr)] gap-5 p-5 lg:min-h-full lg:gap-3 ${
        showsPost ? "lg:grid-rows-[auto_auto_minmax(10rem,1fr)_auto]" : "lg:grid-rows-[auto_minmax(10rem,1fr)_auto]"
      }`}
    >
      {/* The post first, as its network published it but small: who posted, where and when, the first lines and
          the picture as a thumbnail. Show the whole post draws it at full size; the choice is remembered. Nothing
          sits between it and the conversation under it. */}
      {showsPost && (
        <div id={postFoldId}>
          {postOpen ? <PostCard item={item} account={account} /> : <PostPreview item={item} account={account} />}
          <button
            type="button"
            aria-expanded={postOpen}
            aria-controls={postFoldId}
            className="mt-1.5 text-xs font-bold text-ink-soft hover:text-ink"
            onClick={() => setPostOpen((o) => { store(postOpenPref, o ? "0" : "1"); return !o; })}
          >
            {postOpen ? "Show less of the post" : "Show the whole post"}
          </button>
        </div>
      )}

      {/* A comment or mention names its person on the comment itself, in the thread, with the menu beside it: no
          large header parts the post from the conversation. The heading stays for screen readers and for the focus
          a newly opened item takes. A DM and activity keep the header: no row of theirs stands for the whole item. */}
      {inline ? (
        <header className="grid grid-cols-[minmax(0,1fr)] gap-3 empty:hidden">
          <h2 ref={headingRef} tabIndex={-1} className="sr-only">
            {authorName(item.author)}
          </h2>
          <Status problem={meta.problem} done={meta.done} overrides={metaMessages} />
        </header>
      ) : (
      <header className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex items-start gap-2">
        <AuthorAvatar author={item.author} size="size-12" />
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} tabIndex={-1} className="truncate font-display text-lg font-extrabold tracking-tight focus:outline-none">
            {authorName(item.author)}
          </h2>
          <p className="text-sm text-ink-soft">
            {item.author.handle && item.author.name ? `@${item.author.handle}, ` : ""}
            {dm ? "DMs with" : isActivity(item.kind) ? "Activity on" : `${kindName[item.kind]} to`} {account ? accountName(account) : gone ? "an account no longer connected" : "your account"}
            {messages ? `, ${messageCount(messages)}` : ""}
            {automations?.some((v) => v.outcome === "ran") ? `, ${automationLine(automations)}` : ""}
          </p>
        </div>
        <ReaderMenu item={item} acts={acts} canManage={canManage} onChange={onChange} />
        </div>
        <Status problem={meta.problem} done={meta.done} overrides={metaMessages} />
        {acts.wanted && dm && <DmTools itemId={item.id} canManage={canManage} state={acts.actions} reload={acts.reload} />}
      </header>
      )}

      <div className="grid grid-rows-[minmax(10rem,1fr)]">
      {/* Reply: the thread and the one reply box, the reader's main path. */}
      <div role="tabpanel" id={`${tabsId}-reply`} aria-labelledby={`${tabsId}-tab-reply`} tabIndex={0} hidden={tab !== "reply"} className="flex min-h-0 flex-col gap-4">
      {/* A DM conversation scrolls in its own box on every screen, so it can open at the newest message. A comment's
          thread does not: the reader is one column with one scrollbar, the post, the comment, its replies and the box. */}
      <ol
        ref={threadRef}
        aria-label={dm ? "Conversation" : "Thread"}
        className={`grid grid-cols-[minmax(0,1fr)] content-start gap-3 ${dm ? "max-lg:max-h-[55dvh] max-lg:overflow-y-auto lg:-m-1 lg:min-h-24 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:p-1" : ""}`}
      >
        {dm && !convo && !convoProblem && (
          <li className="h-24 rounded-2xl bg-ink/5 motion-safe:animate-pulse">
            <span role="status" className="sr-only">Loading the conversation...</span>
          </li>
        )}
        {dm && convoProblem && (
          <li className="grid justify-items-start gap-1">
            <p role="alert" className="waitlist-error">
              {convo ? "The conversation couldn't be read again." : "The conversation couldn't be loaded."} {problemText(convoProblem)}
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setConvoProblem(null);
                setReloads((n) => n + 1);
              }}
            >
              Retry
            </button>
          </li>
        )}
        {item.platform === "youtube" && <YouTubeContext item={item} />}
        {item.platform !== "youtube" && !hasThread(item) && item.reply_to && <ReplyContext parent={item.reply_to} />}
        {aboveId && above === null && (
          // The status sits inside the row: a row that is itself a status is no list item, which a list may not hold.
          <li className="h-16 rounded-2xl bg-ink/5 motion-safe:animate-pulse">
            <span role="status" className="sr-only">Loading the posts above...</span>
          </li>
        )}
        {aboveId && above && isFailure(above) && (
          <li className="text-xs text-ink-soft">The posts above this one couldn&apos;t be loaded. {problemText(above)}</li>
        )}
        {aboveId && above && !isFailure(above) && (
          <>
            {above.truncated && <li className="text-xs text-ink-soft">Earlier posts are deleted or hidden from this account.</li>}
            {above.posts.map((p, n) => (
              <li key={p.uri} data-row="context" className="grid gap-1 rounded-2xl border border-ink/10 bg-ink/[0.03] px-4 py-3 text-sm">
                <p className="flex items-center gap-2">
                  {n === 0 && <span className="sr-only">Earlier in this thread: </span>}
                  <AuthorAvatar author={p.author} size="size-6" />
                  <strong className="min-w-0 truncate">{authorName(p.author)}</strong>
                  {p.created_at && (
                    <time dateTime={p.created_at} className="ml-auto shrink-0 text-xs text-ink-soft">
                      {relativeTime(p.created_at)}
                    </time>
                  )}
                </p>
                {p.text && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{p.text}</p>}
                <Attachments items={p.attachments} />
                {p.url && (
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs font-bold text-ink-soft hover:text-ink">
                    View on {platformName(item.platform)}
                    <Icon name="external" className="size-3.5" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                )}
              </li>
            ))}
          </>
        )}
        {dm && convo?.has_more && (
          <li className="grid justify-items-center gap-1">
            <button type="button" className="btn btn-secondary btn-sm" disabled={earlier === "loading"} onClick={loadEarlier}>
              {earlier === "loading" ? "Loading..." : "Load earlier"}
            </button>
            {isFailure(earlier) && (
              <p role="alert" className="waitlist-error">
                Earlier messages couldn&apos;t be loaded. {problemText(earlier)}
              </p>
            )}
          </li>
        )}
        {rows.map((r) =>
          r.type === "day" ? (
            <li key={r.key} data-row="day" className="flex items-center gap-3 text-xs font-bold text-ink-soft before:h-px before:flex-1 before:bg-ink/10 after:h-px after:flex-1 after:bg-ink/10">
              {r.label}
            </li>
          ) : r.type === "them" ? (
            <li key={r.key} data-row="them" className={`group/msg grid justify-items-start gap-1 ${indent(depthOf.get(r.item.id))}`}>
              {!dm && (
                <p className="flex min-w-0 items-center gap-2 justify-self-stretch text-sm">
                  <AuthorAvatar author={r.item.author} size="size-7" />
                  <strong className="min-w-0 truncate">{authorName(r.item.author)}</strong>
                  {r.item.author.handle && r.item.author.name && <span className="min-w-0 shrink-[4] truncate text-xs text-ink-soft">@{r.item.author.handle}</span>}
                  {inline && r.item.id === item.id && (
                    <span className="ml-auto shrink-0">
                      <ReaderMenu item={item} acts={acts} canManage={canManage} onChange={onChange} />
                    </span>
                  )}
                </p>
              )}
              {/* What the large header used to say, small, on the comment the reader is open at. */}
              {inline && r.item.id === item.id && (
                <p className="justify-self-stretch text-xs text-ink-soft">
                  {kindName[item.kind]} to {account ? accountName(account) : gone ? "an account no longer connected" : "your account"}
                  {automations?.some((v) => v.outcome === "ran") ? `, ${automationLine(automations)}` : ""}
                </p>
              )}
              {(r.text || !r.item.attachments?.length) && <p className="max-w-[90%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-tl-md bg-canvas px-4 py-3">{r.text || missingContent(r.item) || itemSummary(r.item)}</p>}
              <Attachments items={r.item.attachments} />
              <Reactions items={r.item.reactions} />
              {/* Quiet until the pointer is on the message or the keyboard is in it; a touch screen has no hover, so it keeps them. */}
              {(dm || (r.item.platform === "telegram" && r.item.id === item.id)) && (r.item.can_react || r.item.platform === "bluesky") && (
                <div className="grid justify-items-start gap-1 focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/msg:opacity-100">
                  {r.item.platform === "bluesky" && <MessageTools itemId={r.item.id} canManage={canManage} />}
                  <MessageReaction item={r.item} onChange={(i) => (dm ? setConvo((c) => c && { ...c, items: c.items.map((x) => (x.id === i.id ? i : x)) }) : onChange(i))} />
                </div>
              )}
              {dm && reactNote(r.item) && <p className="text-xs text-ink-soft focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/msg:opacity-100">{reactNote(r.item)}</p>}
              <p className="flex flex-wrap items-center gap-x-3 text-xs text-ink-soft">
                <time dateTime={r.at}>{when(r.at)}</time>
                {r.item.remote_url && (
                  <a href={r.item.remote_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-bold hover:text-ink">
                    View on {platform}
                    <Icon name="external" className="size-3.5" />
                  </a>
                )}
                {!dm && r.item.id === item.id && <LikeButton item={item} onChange={onChange} />}
                {/* Threads gives apps no like call, so liking is one tap away on Threads itself. */}
                {r.item.platform === "threads" && (r.item.kind === "comment" || r.item.kind === "mention") && r.item.remote_url && (
                  <a href={r.item.remote_url} target="_blank" rel="noopener noreferrer" title="Threads does not let apps like a post, so this opens it on Threads" className="flex items-center gap-1 font-bold hover:text-ink">
                    <Icon name="heart" className="size-3.5" />
                    Like on Threads
                    <span className="sr-only">(opens in a new tab: Threads does not let apps like a post)</span>
                  </a>
                )}
                {!dm && r.item.id === item.id && <BlueskyLike item={item} state={acts.actions} reload={acts.reload} />}
                {tree.length > 1 && (
                  <button
                    type="button"
                    aria-pressed={(picked ?? item).id === r.item.id}
                    className="font-bold hover:text-ink aria-pressed:text-ink aria-pressed:underline"
                    onClick={() => pickTarget(r.item)}
                  >
                    Reply<span className="sr-only"> to {authorName(r.item.author)}</span>
                  </button>
                )}
              </p>
            </li>
          ) : (
            <li key={r.key} data-row="us" className={`grid justify-items-end gap-1 ${indent(depthOf.get(thread.find((t) => t.replies.includes(r.reply))?.id ?? ""))}`}>
              <p className="max-w-[90%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-tr-md bg-ink px-4 py-3 text-paper">{r.text}</p>
              <Reactions items={r.reply.reactions} />
              {seen && lastUs?.key === r.key && <p className="text-xs text-ink-soft">Read at {when(seen)}</p>}
              <p className="flex flex-wrap items-center justify-end gap-x-3 text-xs text-ink-soft">
                <span>
                  {r.reply.elsewhere ? `Answered on ${platformName(item.platform)}` : r.reply.automation_id ? "Automation" : "Team"}, {r.reply.kind === "dm" ? "DM" : "public reply"}
                </span>
                <time dateTime={r.at}>{when(r.at)}</time>
                {r.reply.remote_url && (
                  <a href={r.reply.remote_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-bold hover:text-ink">
                    View
                    <Icon name="external" className="size-3.5" />
                    <span className="sr-only">reply on {platform}</span>
                  </a>
                )}
                {canManage && r.reply.kind === "public" && r.reply.remote_url && item.platform === "bluesky" && (
                  <DeleteReply itemId={item.id} replyId={r.reply.id} state={acts.actions} reload={acts.reload} />
                )}
                {canManage && r.reply.kind === "public" && item.platform === "youtube" && <YouTubeDeleteReply itemId={item.id} replyId={r.reply.id} onChange={onChange} />}
              </p>
            </li>
          ),
        )}
        {pending.map((p) => (
          <li key={p.id} data-row="us" className="grid justify-items-end gap-1">
            <p className={`max-w-[90%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-tr-md px-4 py-3 ${settled(p) ? "bg-ink/10 text-ink" : "bg-ink/60 text-paper"}`}>
              {p.text}
              {!!p.pictures?.length && <span className="mt-1 block text-xs opacity-80">{p.pictures.length === 1 ? "1 image attached" : `${p.pictures.length} images attached`}</span>}
            </p>
            {settled(p) ? (
              <div className="grid max-w-[90%] justify-items-end gap-1 text-right text-xs">
                <p role="alert" className="font-bold text-signal-deep">
                  {p.unsure ? "This may have been sent. Check the conversation before sending again." : <>Not sent. {p.failed}{p.stale && " Choose Edit: each image is marked to upload again, and Send stays off until they have."}</>}
                </p>
                {confirming === p.id ? (
                  <p className="flex flex-wrap items-center justify-end gap-3">
                    <span id={`again-${p.id}`}>It may have been sent already. Send again?</span>
                    <button type="button" className={linkButton} aria-describedby={`again-${p.id}`} autoFocus disabled={sending} onClick={() => send(p)}>
                      Yes, send again
                    </button>
                    <button type="button" className="font-bold text-ink-soft hover:text-ink" onClick={() => setConfirming(null)}>
                      Cancel
                    </button>
                  </p>
                ) : (
                  <p className="flex gap-3">
                    {/* Only a refusal gets a plain Retry. */}
                    {!p.stale && (
                      <button type="button" className={linkButton} disabled={sending} onClick={() => (p.unsure ? setConfirming(p.id) : send(p))}>
                        {p.unsure ? "Send again" : "Retry"}
                      </button>
                    )}
                    {/* Back into the box, pictures and all, to change what a refusal named. */}
                    {!!p.pictures?.length && !text.trim() && attached.pictures.length === 0 && (
                      <button
                        type="button"
                        className="font-bold text-ink-soft hover:text-ink"
                        onClick={() => {
                          setText(p.text);
                          attached.restore(p.pictures ?? [], p.stale);
                          drop(p.id);
                          boxRef.current?.focus();
                        }}
                      >
                        Edit
                      </button>
                    )}
                    <button type="button" className="font-bold text-ink-soft hover:text-ink" onClick={() => { p.pictures?.forEach((x) => URL.revokeObjectURL(x.preview)); drop(p.id); }}>
                      Discard
                    </button>
                  </p>
                )}
              </div>
            ) : (
              <p role="status" className="text-xs text-ink-soft">
                {/* A Threads reply waits about 30 seconds before it can go up: said, so the wait is not taken for a stall. */}
                {item.platform === "threads" ? "Sending... Threads takes about half a minute for a reply." : "Sending..."}
              </p>
            )}
          </li>
        ))}
      </ol>

      <ReaderNotices item={item} account={account} canManage={canManage} accountsLoaded={accountsLoaded} onReconnect={onReconnect} />

      {goneId === item.id && (
        <Dialog title="This comment is gone" sticky onClose={() => setGoneId(null)}>
          <p className="text-sm">{authorName(item.author)}&apos;s comment is no longer on {platform}: it was deleted, or the person removed it. OK keeps it as deleted and opens the next one.</p>
          {goneProblem && (
            <p role="alert" className="text-sm font-bold text-signal-deep">
              {goneProblem}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-quiet" disabled={goneBusy} onClick={closeDialog}>
              Not now
            </button>
            <button type="button" className="btn btn-primary" disabled={goneBusy} onClick={closeGone}>
              {goneBusy ? "Saving..." : "OK"}
            </button>
          </div>
        </Dialog>
      )}

      {deleted && <p className="text-sm text-ink-soft">This comment was {item.platform === "youtube" ? "rejected" : "deleted"} on {platform}, so it takes no reply.</p>}
      {/* A follow, like or repost has nothing to reply to, nor does a deleted comment. */}
      <form onSubmit={onReply} hidden={isActivity(item.kind) || deleted || gone} className="grid shrink-0 gap-2 border-t border-ink/10 pt-4 [&[hidden]]:hidden">
        {item.ai_draft && !dm && (
          <div className="grid gap-2 rounded-lg bg-ink/5 p-3 text-sm">
            <p>
              <strong>AI draft, not sent.</strong> An automation wrote this reply for you to review.
            </p>
            <p className="whitespace-pre-wrap break-words">{item.ai_draft}</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setText(item.ai_draft ?? ""); boxRef.current?.focus(); }}>
                Use this draft
              </button>
              <button type="button" className="btn btn-quiet btn-sm" disabled={meta.busy !== null} onClick={dropDraft}>
                Throw it away
              </button>
            </div>
          </div>
        )}
        {!dm && (picked || target.note) && (
          <p id="reply-target" className="flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
            {picked && (
              <>
                <span>
                  Replying to <strong className="text-ink">{authorName(picked.author)}</strong>
                </span>
                <button type="button" className="font-bold underline hover:text-ink" onClick={() => pickTarget(null)}>
                  Reply to {authorName(item.author)} instead
                </button>
              </>
            )}
            {target.note && <span>{target.note}</span>}
          </p>
        )}
        <label htmlFor="reply-text" className="sr-only">
          {dm ? "Send DM" : "Reply publicly"}
        </label>
        {/* The box and, in its corner, the one control that adds a picture. */}
        <div className="relative grid">
        <textarea
          id="reply-text"
          ref={boxRef}
          rows={2}
          className={`field resize-none ${replyImageSupport(item.platform, dm).supported ? "pr-12" : ""}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
            // Esc leaves the box, draft kept, so E, A and the other one-key shortcuts work again without the mouse.
            if (e.key === "Escape") headingRef.current?.focus();
          }}
          aria-describedby={note ? "reply-count window-note" : "reply-count"}
          aria-invalid={count > max || undefined}
          placeholder={dm ? `Message ${authorName(item.author)}` : `Reply to ${authorName(target.to.author)} on ${platform}`}
        />
          <ReplyImageButton pictures={attached} platform={item.platform} dm={dm} describedBy="reply-count" className="absolute right-1.5 bottom-1.5" />
        </div>
        {note && (
          <p id="window-note" className={`text-sm ${note.blocked ? "font-bold text-signal-deep" : "text-ink-soft"}`}>
            {note.text}
          </p>
        )}
        {alsoReads(item, text).length > 0 && (
          <p role="status" className="text-sm font-bold">
            {alsoReads(item, text).join(", ")} can read this message too.
          </p>
        )}
        <ReplyImages pictures={attached} platform={item.platform} dm={dm} />
        {/* The reply box's one toolbar: Generate, the count, Saved reply (just before the button it feeds) and Reply. */}
        <div className="flex flex-wrap items-center gap-2">
          {suggests.on && item.platform !== "linkedin" && suggests.list.length === 0 && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={suggests.busy} onClick={() => suggests.ask()}>
              <Icon name="sparkle" className="size-4" />
              {suggests.busy ? "Writing..." : <>Generate<span className="sr-only"> replies</span></>}
            </button>
          )}
          <p id="reply-count" title={limitNote(provider, dm, account)} className={`hint ml-auto cursor-help ${count > max ? "font-bold text-signal-deep" : ""}`}>
            <span aria-hidden="true">
              {count.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
            </span>
            <span className="sr-only">
              {count} of {max} {provider === "instagram" && dm ? "bytes" : "characters"}. {limitNote(provider, dm, account)}
            </span>
          </p>
          <SnippetMenu
            target="reply-text"
            label="the reply"
            value={text}
            onChange={setText}
            replies
            onSave={() => {
              setKept(null);
              flushSync(() => setNaming(""));
              document.getElementById("saved-reply-name")?.focus();
            }}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !text.trim() || count > max || note?.blocked || !!block} aria-describedby={block ? "reply-block" : undefined}>
            <Icon name="send" className="size-4" />
            {/* A comment's reply says "Reply"; the full name stays for screen readers, which also read the box's own label. */}
            {dm ? "Send DM" : "Reply"}
          </button>
        </div>
        {block && (
          <p id="reply-block" className="text-sm text-ink-soft">
            {block}
          </p>
        )}
        <ReplySuggestions
          suggestions={suggests}
          onReply={replyWithSuggestion}
          onUse={(t, picked) => {
            // The reply that follows says which suggestion it started from, edited or not.
            used.current = { item: item.id, picked };
            setText(t);
            boxRef.current?.focus();
          }}
        />
        {naming !== null && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="saved-reply-name"
              aria-label="Saved reply name"
              placeholder="Name it, like Opening hours"
              maxLength={60}
              className="field min-w-40 flex-1 py-1.5"
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              // Enter saves the saved reply, not the form around it, which would send the reply.
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                keep();
              }}
            />
            <button type="button" className="btn btn-secondary btn-sm" disabled={!naming.trim() || !text.trim()} onClick={keep}>
              Save saved reply
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setNaming(null)}>
              Cancel
            </button>
          </div>
        )}
        {kept === "saved" ? (
          <p role="status" className="waitlist-done">
            Saved. Find it under Saved reply and in the Library.
          </p>
        ) : (
          kept && (
            <p role="alert" className="waitlist-error">
              {libraryText(kept) ?? problemText(kept.code)}
            </p>
          )
        )}
        <Status problem={null} done={sent} />
      </form>
      </div>

      {/* Details: who has it, its tags and contact, reusing it as a testimonial, and a task from it. None of
          this is part of replying, so it is not in the way of the box. */}
      <div role="tabpanel" id={`${tabsId}-details`} aria-labelledby={`${tabsId}-tab-details`} tabIndex={0} hidden={tab !== "details"} className="grid content-start gap-4">
        <label className="grid gap-1">
          <span className="label">Assign to</span>
          <select className="field w-auto py-1 text-sm" value={who?.id ?? ""} disabled={meta.busy !== null} onChange={(e) => assign(e.target.value || null)}>
            <option value="">Unassigned</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {who?.id !== me.id && (
          <button id="assign-me" type="button" className="btn btn-quiet btn-sm justify-self-start" disabled={meta.busy !== null} onClick={() => assign(me.id)}>
            Assign to me
          </button>
        )}
        {item.contact_id && (
          <div className="grid gap-1">
            <span className="label">Tags</span>
            <TagEditor id="item-tags" tags={item.contact_tags ?? []} suggestions={tagOptions} disabled={meta.busy !== null} onChange={saveTags} />
            <Link href={`/contacts?contact=${addressOf(item.contact_id, item.contact_number)}`} className="justify-self-start font-bold underline decoration-signal decoration-2 underline-offset-4">
              Open contact
            </Link>
          </div>
        )}
        {/* LinkedIn lets nobody copy a member's comment, into a testimonial or a task. */}
        {(item.kind === "comment" || item.kind === "mention") && item.platform !== "linkedin" && (
          <div className="grid gap-2 border-t border-ink/10 pt-4">
            <h3 className="label">Reuse it</h3>
            <p className="text-sm text-ink-soft">A quote is reused only when its person said yes. Its permission is on its card in Testimonials.</p>
            <div className="flex flex-wrap items-center gap-2">
              <AddAsTestimonial itemId={item.id} kind={item.kind} permission />
              <CreateTask itemId={item.id} summary={taskTitle(itemSummary(item))} />
            </div>
          </div>
        )}
      </div>

      {/* Automations: the rules that had a say in this item, what ran, and for each that did not, why. It used
          to fold under the thread; the rule builder is one link away. */}
      <div role="tabpanel" id={`${tabsId}-automations`} aria-labelledby={`${tabsId}-tab-automations`} tabIndex={0} hidden={tab !== "automations"} className="grid content-start gap-3">
        {automations ? (
          <ItemAutomations list={automations} />
        ) : (
          <p className="text-sm text-ink-soft">No automation had a say in this one: none was on when it came, or it is older than 14 days.</p>
        )}
        <p className="text-sm text-ink-soft">
          {dm ? "A rule can answer a message as it arrives." : "A rule can answer a comment as it arrives."}{" "}
          <Link href={ruleHref} className="font-bold underline decoration-signal decoration-2 underline-offset-4">
            Open the rule builder
          </Link>
          .
        </p>
      </div>
      </div>

      {/* Sticky, so Mark done stays in reach under a tall reply box, its suggestions or a long thread. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap items-center gap-3 rounded-b-[inherit] border-t border-ink/10 bg-paper px-5 pt-4 pb-5">
        {isOpen ? (
          <button id="mark-done" type="button" className="btn btn-secondary btn-sm" onClick={() => onDone(dm ? latest : item)}>
            Mark done
          </button>
        ) : (
          <button type="button" className="btn btn-secondary btn-sm" disabled={action.busy !== null} onClick={reopen}>
            {action.busy ? "Saving..." : "Reopen"}
          </button>
        )}
        <span className="text-sm text-ink-soft">{!isOpen ? "Done." : latest.replied_at ? `Answered ${relativeTime(latest.replied_at)}.` : "Not answered yet."}</span>
        {/* The sections sit at the foot, so nothing parts the post from the conversation: replying is the main
            path, the item's details and its rules a click away. */}
        <div role="tablist" aria-label="Sections" className="ml-auto flex flex-wrap gap-1" onKeyDown={onTabKey}>
          {READER_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`${tabsId}-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls={`${tabsId}-${t.key}`}
              tabIndex={tab === t.key ? 0 : -1}
              onClick={() => pickTab(t.key)}
              className={`flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
                tab === t.key ? "bg-ink/10 text-ink" : "text-ink-soft hover:text-ink"
              }`}
            >
              {t.label}
              {/* A tab with activity carries the count it holds, or a dot when it wants a look. */}
              {t.key === "automations" && automations && (
                <span className="badge tone ml-1.5 tabular-nums">
                  {automations.length}
                  <span className="sr-only"> automations involved</span>
                </span>
              )}
              {t.key === "details" && !item.assigned_to && (
                <>
                  <span aria-hidden="true" className="ml-1.5 inline-block size-2 rounded-full bg-signal align-middle" />
                  <span className="sr-only"> unassigned</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <Status problem={action.problem} done={action.done} overrides={inboxMessages} />
    </article>
  );
}

// The network's own actions on an item, in one menu beside the author: what its platform allows (hide, like,
// report, block, and on X its own row). Everything about the item that is not the platform lives in the Details
// tab. It stays open while it is used, so a confirmation or the line it says is read where it was made; Escape,
// a click elsewhere or a link closes it.
function ReaderMenu({
  item,
  acts,
  canManage,
  onChange,
}: {
  item: Item;
  acts: ReturnType<typeof useItemActions>;
  canManage: boolean;
  onChange: (i: Item) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  // Escape closes it before the page's own Esc (clear the filters) can hear it, and hands the focus back.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      const at = e.target as Node;
      if (!box.current?.contains(at) && !trigger.current?.contains(at)) setOpen(false);
    };
    document.addEventListener("keydown", away, true);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", away, true);
      document.removeEventListener("mousedown", away);
    };
  }, [open]);
  const label = `Actions for ${authorName(item.author)}`;
  // A menu with nothing in it is no menu: no platform has an action here and moderation holds nothing.
  const shown =
    acts.wanted ||
    Boolean(item.moderation) ||
    (item.platform === "threads" && item.kind === "comment") ||
    (item.platform === "x" && (item.kind === "comment" || item.kind === "mention"));
  if (!shown) return null;
  return (
    <div className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={label}
        className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink focus-visible:outline-offset-2"
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" className="size-5" />
      </button>
      {open && (
      <div
        ref={box}
        id={menuId}
        role="group"
        aria-label={label}
        // Its keys stay its own: a letter typed here is not the page's shortcut.
        onKeyDown={(e) => e.stopPropagation()}
        className="z-30 grid grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-x-hidden overflow-y-auto rounded-xl bg-paper p-3 text-sm shadow-[0_0_0_1px_var(--line),0_10px_30px_rgb(0_0_0/0.12)] max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 max-sm:max-h-[75dvh] sm:absolute sm:right-0 sm:mt-1 sm:max-h-[70vh] sm:w-80">
        {acts.wanted && <ItemActionsMenu item={item} canManage={canManage} state={acts.actions} loading={acts.loading} failed={acts.failed} reload={acts.reload} />}
        <ThreadsActions item={item} canManage={canManage} />
        <XActions item={item} />
        {item.kind !== "dm" && <ModerationBar key={item.id} item={item} canDelete={canManage} onChange={onChange} />}
      </div>
      )}
    </div>
  );
}

// A post's text in its group's anchor: the first line, and the rest behind Show more.
function Caption({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 90 || text.includes("\n");
  return (
    <span className="grid gap-0.5">
      <strong className={`min-w-0 whitespace-pre-line break-words ${open ? "" : "line-clamp-1"}`}>{text}</strong>
      {long && (
        <button type="button" aria-expanded={open} className="relative z-10 justify-self-start text-xs font-bold text-ink-soft underline underline-offset-4 hover:text-ink" onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </span>
  );
}

// Whether the screen is wide enough for the list and the reader side by side (Tailwind's lg). False on the server.
const WIDE = "(min-width: 64rem)";
function useWide() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
