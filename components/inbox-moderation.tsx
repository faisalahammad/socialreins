"use client";

import { useState, type ReactNode } from "react";
import { TeamLink as Link } from "@/components/team-link";
import { isFailure, problemText } from "@/components/team-ui";
import { Icon } from "@/components/ui";
import { platformName } from "@/components/platform-icons";
import { moderateItem, reactionsFor, reactToItem, type Item, type ModerationAction } from "@/lib/inbox";

const done: Record<ModerationAction, string> = {
  hide: "Hidden.",
  unhide: "Shown again.",
  delete: "Deleted.",
  like: "Liked as your Page.", // on Instagram: see `likedAs`
  unlike: "Like removed.",
  hold: "Held for review. It is hidden on YouTube until you publish it.",
  publish: "Published again.",
  reject: "Rejected. YouTube hides it for good.",
  ban: "Rejected, and the author is banned from the channel's comments.",
};

// What to do about a refusal, by brain's code; anything else shows Meta's own words.
const advice: Record<string, ReactNode> = {
  meta_reconnect_required: (
    <>
      Meta refused this account&apos;s sign-in.{" "}
      <Link href="/connections" className="underline decoration-2 underline-offset-4">
        Reconnect it under Accounts
      </Link>
      .
    </>
  ),
  telegram_reconnect_required: (
    <>
      Telegram no longer accepts the bot&apos;s token, or the bot was removed from the chat.{" "}
      <Link href="/connections" className="underline decoration-2 underline-offset-4">
        Connect the chat again under Accounts
      </Link>
      .
    </>
  ),
  linkedin_reconnect_required: (
    <>
      LinkedIn refused this Page&apos;s sign-in or a permission is missing.{" "}
      <Link href="/connections" className="underline decoration-2 underline-offset-4">
        Reconnect it under Accounts
      </Link>
      .
    </>
  ),
  linkedin_call_budget: "This Page used up the calls LinkedIn allows it today. Try again tomorrow.",
  not_supported: "The platform does not allow that here.",
  invalid_emoji: "Meta takes one emoji as a reaction.",
  youtube_reconnect_required: (
    <>
      YouTube refused this channel&apos;s sign-in or a permission is missing.{" "}
      <Link href="/connections" className="underline decoration-2 underline-offset-4">
        Reconnect it under Accounts
      </Link>
      .
    </>
  ),
};

// Like, right on the comment: a heart beside its time, where the network lets the account like a comment (Facebook,
// Instagram and a LinkedIn Page; `moderation.can` says so). The networks' APIs take a like and nothing else, so there is no Love or Haha to
// offer. Pressed means the account likes it; a refusal says why beside it.
export function LikeButton({ item, onChange }: { item: Item; onChange: (i: Item) => void }) {
  const m = item.moderation;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const action = m?.can.includes("unlike") ? "unlike" : m?.can.includes("like") ? "like" : null;
  if (!m || !action || m.deleted) return null;
  // The heart changes the moment it is pressed; Meta's answer follows. A refusal puts it back and says why.
  async function run(what: "like" | "unlike") {
    if (busy || !m) return;
    setBusy(true);
    setProblem(null);
    const liking = what === "like";
    onChange({
      ...item,
      moderation: { ...m, liked: liking, can: [...m.can.filter((a) => a !== "like" && a !== "unlike"), liking ? "unlike" : "like"] },
    });
    const r = await moderateItem(item.id, what);
    setBusy(false);
    if (isFailure(r)) {
      onChange(item);
      return setProblem(problemText(r));
    }
    if ("code" in r) {
      onChange(item);
      return setProblem(advice[r.code] ?? r.message);
    }
    onChange(r);
  }
  return (
    <>
      <button
        type="button"
        aria-pressed={action === "unlike"}
        aria-busy={busy}
        className="flex items-center gap-1 font-bold hover:text-ink aria-pressed:text-signal-deep"
        onClick={() => run(action)}
      >
        <Icon name="heart" className={`size-3.5 ${action === "unlike" ? "fill-current" : ""}`} />
        {action === "unlike" ? "Liked" : "Like"}
      </button>
      {problem && <span role="alert">{problem}</span>}
    </>
  );
}

// React to a person's Messenger or Instagram message with an emoji, right under it. Pressed is the one the account
// put there; pressing it again takes it back, and another one replaces it. A refusal says why beside the row.
export function MessageReaction({ item, onChange }: { item: Item; onChange: (i: Item) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  if (!item.can_react) return null;
  // The emoji shows as chosen at once; Meta's answer follows. A refusal puts the old one back and says why.
  async function pick(emoji: string) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const next = item.my_reaction === emoji ? null : emoji;
    onChange({ ...item, my_reaction: next });
    const r = await reactToItem(item.id, next);
    setBusy(false);
    if (isFailure(r)) {
      onChange(item);
      return setProblem(problemText(r));
    }
    if ("code" in r) {
      onChange(item);
      return setProblem(advice[r.code] ?? r.message);
    }
    onChange(r);
  }
  return (
    <span role="group" aria-label="React to this message" className="flex flex-wrap items-center gap-0.5 text-xs">
      {reactionsFor(item.platform).map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={item.my_reaction === emoji ? `Remove your ${emoji} reaction` : `React ${emoji}`}
          aria-pressed={item.my_reaction === emoji}
          aria-busy={busy}
          className="rounded-full px-1.5 py-0.5 hover:bg-ink/10 aria-pressed:bg-signal/20"
          onClick={() => pick(emoji)}
        >
          {emoji}
        </button>
      ))}
      {problem && <span role="alert">{problem}</span>}
    </span>
  );
}

// Hide, like and delete a comment on the platform (LinkedIn takes a like only). What is offered is what brain says
// can be done now (`moderation.can`). Delete is for owners and admins.
export function ModerationBar({ item, canDelete, onChange }: { item: Item; canDelete: boolean; onChange: (i: Item) => void }) {
  const m = item.moderation;
  const [busy, setBusy] = useState<ModerationAction | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: ReactNode } | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (!m) return null;
  const youtube = item.platform === "youtube";
  const on = platformName(item.platform);

  async function run(action: ModerationAction) {
    setBusy(action);
    setSaid(null);
    setConfirming(false);
    const r = await moderateItem(item.id, action);
    setBusy(null);
    if (isFailure(r)) return setSaid({ ok: false, text: problemText(r) });
    if ("code" in r) return setSaid({ ok: false, text: advice[r.code] ?? r.message });
    onChange(r);
    setSaid({ ok: true, text: action === "like" && item.platform === "instagram" ? "Liked as your account." : done[action] });
  }

  const can = new Set(m.can);
  const flip = (a: ModerationAction, b: ModerationAction) => (can.has(a) ? a : can.has(b) ? b : null);
  const hide = youtube ? flip("hold", "publish") : flip("hide", "unhide");
  const like = flip("like", "unlike");
  const label: Record<ModerationAction, string> = { hide: "Hide", unhide: "Show again", delete: "Delete", like: "Like", unlike: "Remove like", hold: "Hold for review", publish: "Publish again", reject: "Reject", ban: "Reject and ban author" };
  // On YouTube the destructive actions are reject and ban (for good), for owners and admins.
  const destructive: ModerationAction[] = youtube ? ["reject", "ban"] : ["delete"];
  const verb = youtube ? "Reject" : "Delete";
  const button = (a: ModerationAction | null, extra = "") =>
    a && (
      <button key={a} type="button" className={`btn btn-secondary btn-sm ${extra}`} disabled={busy !== null} onClick={() => run(a)}>
        {busy === a ? "Working..." : label[a]}
      </button>
    );

  return (
    <section aria-label="Moderate" className="grid gap-2 border-t border-ink/10 pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">On {on}:</span>
        {m.deleted && <span className="badge tone">{youtube ? "Rejected" : "Deleted"}</span>}
        {m.hidden && !m.deleted && <span className="badge tone">{youtube ? "Held for review" : "Hidden"}</span>}
        {m.liked && !m.deleted && <span className="badge tone">Liked</span>}
        {button(hide)}
        {button(like)}
        {item.platform === "instagram" && !m.deleted && !like && (
          <span className="text-ink-soft" title="Instagram only lets an app like a comment once the account is connected with the like permission">
            Like: not available on Instagram
          </span>
        )}
        {youtube && !m.deleted && (
          <span className="text-ink-soft" title="YouTube's API has no like or heart for comments">
            Like: not available on YouTube
          </span>
        )}
        {destructive.some((a) => can.has(a)) &&
          canDelete &&
          (confirming ? (
            <span className="flex flex-wrap items-center gap-2">
              <span id="delete-warning">{youtube ? "Hide it on YouTube for good? A rejected comment cannot be published again. \"Reject and ban author\" also bans its author from this channel's comments, which only YouTube Studio can undo." : `Delete it on ${on} for good?`}</span>
              {destructive.map((a) => (
                <button key={a} type="button" className="btn btn-secondary btn-sm" aria-describedby="delete-warning" disabled={busy !== null} onClick={() => run(a)}>
                  {busy === a ? "Working..." : `Yes, ${label[a].toLowerCase()}`}
                </button>
              ))}
              <button type="button" className="font-bold text-ink-soft hover:text-ink" autoFocus onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={() => setConfirming(true)}>
              {verb}
            </button>
          ))}
        {destructive.some((a) => can.has(a)) && !canDelete && <span className="text-ink-soft">{youtube ? "Rejecting" : "Deleting"} is for owners and admins.</span>}
      </div>
      {said && (
        <p role={said.ok ? "status" : "alert"} className={said.ok ? "waitlist-done" : "waitlist-error"}>
          {said.text}
        </p>
      )}
    </section>
  );
}
