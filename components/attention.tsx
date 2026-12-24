"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { TeamLink as Link } from "@/components/team-link";
import { Icon } from "@/components/ui";
import {
  attentionName,
  commentsWaiting,
  commentsWaitingHref,
  messagesWaiting,
  messagesWaitingHref,
  NOTHING_WAITING,
  readAttention,
  tasksDue,
  tasksDueHref,
  type Attention,
} from "@/lib/attention";
import { onNudgeAttention, onRefreshAttention } from "@/lib/attention-signal";

// How often the shell asks what is waiting while the tab is visible.
const REFRESH_MS = 60_000;

// The header's count, read once by the shell and shared by the badge and the account menu, so the
// two never ask twice. `undefined` until the first answer, null when either call failed (nothing
// shows rather than a wrong number).
const AttentionContext = createContext<Attention | null | undefined>(undefined);

// One read for the whole shell: once when the team is known, then every minute while the tab shows,
// at once when the tab comes back, and a moment after something that moves the number changed.
export function AttentionProvider({ team, setId, children }: { team: string | null; setId?: string; children: ReactNode }) {
  // The answer carries the team it was read for, so a switch hides the old team's number until the
  // new one arrives, and a team with no answer yet shows nothing.
  const [read, setRead] = useState<{ team: string; value: Attention | null } | null>(null);
  useEffect(() => {
    if (!team) return;
    let live = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      readAttention(setId).then((a) => live && setRead({ team, value: a }));
    };
    ask();
    const timer = setInterval(ask, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && ask();
    document.addEventListener("visibilitychange", onVisible);
    // Something that moves the number just changed: asked again at once. Changes that come together (a bulk action, a reply
    // that sends and settles) are one read, a moment later.
    let soon: ReturnType<typeof setTimeout> | undefined;
    const off = onRefreshAttention(() => {
      clearTimeout(soon);
      soon = setTimeout(ask, 250);
    });
    // The change is shown before brain has it; the read the same change asks for puts the true number back.
    const offNudge = onNudgeAttention((by) =>
      setRead((r) => {
        if (!r || r.team !== team || !r.value) return r;
        const comments = Math.max(0, r.value.comments + (by.comments ?? 0));
        const messages = Math.max(0, r.value.messages + (by.messages ?? 0));
        return { team, value: { ...r.value, comments, messages, total: comments + messages + r.value.tasks } };
      }),
    );
    return () => {
      live = false;
      clearTimeout(soon);
      off();
      offNudge();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [team, setId]);
  const value = read?.team === team ? read.value : undefined;
  return <AttentionContext.Provider value={value}>{children}</AttentionContext.Provider>;
}

export const useAttention = () => useContext(AttentionContext);

const item = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-ink/[0.045]";

// The two lines, shared by the badge's menu and the phone's account menu: what is waiting where,
// and the quiet line when nothing is. Nothing at all while the read is on its way or failed.
export function AttentionLines({ menu = false, className = "", linkClassName = item, onPick }: { menu?: boolean; className?: string; linkClassName?: string; onPick?: () => void }) {
  const attention = useAttention();
  if (!attention) return null;
  if (attention.total === 0) return <p className={`px-2 py-1.5 text-xs text-ink-soft ${className}`}>{NOTHING_WAITING}</p>;
  const lines = [
    { href: commentsWaitingHref, text: commentsWaiting(attention.comments), icon: "comment" as const, n: attention.comments },
    { href: messagesWaitingHref, text: messagesWaiting(attention.messages), icon: "inbox" as const, n: attention.messages },
    { href: tasksDueHref, text: tasksDue(attention.tasks), icon: "check" as const, n: attention.tasks },
  ];
  // Only what has something waiting: a line saying "0 messages waiting" is noise.
  const links = lines.filter((l) => l.n > 0).map(({ href, text, icon }) => (
    <Link key={href} href={href} role={menu ? "menuitem" : undefined} tabIndex={menu ? -1 : undefined} className={linkClassName} onClick={onPick}>
      <Icon name={icon} className="size-4 shrink-0 text-[var(--faint)]" />
      <span className="min-w-0 flex-1">{text}</span>
    </Link>
  ));
  // A menu holds its items directly; the phone's account menu keeps its own list shape.
  return menu ? <>{links}</> : <ul className={`grid ${className}`}>{links.map((l) => <li key={l.key}>{l}</li>)}</ul>;
}

// Next to Search, at sm and up: how many comments and tasks are waiting, and the two lines of it.
// A phone has no room for it, so the account menu says the same there. Hidden at zero, and when
// either call failed there is nothing to show rather than a wrong number.
export function AttentionBadge() {
  const attention = useAttention();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  if (!attention || attention.total === 0) return null;
  const name = attentionName(attention);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      e.preventDefault();
      items[(i + items.length) % items.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      panel.current?.hidePopover();
      button.current?.focus();
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        data-attention
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={name}
        title={name}
        className="hidden h-8 items-center rounded-md px-1.5 hover:bg-ink/[0.045] sm:flex"
      >
        <span aria-hidden="true" className="grid h-5 min-w-5 place-items-center rounded-full bg-signal-deep px-1 text-xs font-bold text-paper">
          {attention.total > 99 ? "99+" : attention.total}
        </span>
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="menu"
        aria-label="Waiting for you"
        onKeyDown={onKey}
        onToggle={(e) => {
          const opening = (e.nativeEvent as ToggleEvent).newState === "open";
          setOpen(opening);
          // Closed from inside (Escape): the focus goes back to the button that opened it.
          if (!opening) return void (panel.current!.contains(document.activeElement) && button.current?.focus());
          const r = button.current!.getBoundingClientRect();
          panel.current!.style.top = `${r.bottom + 4}px`;
          panel.current!.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 232))}px`;
          panel.current!.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
        }}
        className="app-root fixed m-0 w-56 max-w-[calc(100vw-1rem)] rounded-lg bg-paper p-1.5 text-sm shadow-[0_0_0_1px_var(--line),0_10px_30px_rgb(0_0_0/0.12)] [inset:auto]"
      >
        <AttentionLines menu onPick={() => panel.current?.hidePopover()} />
      </div>
    </>
  );
}
