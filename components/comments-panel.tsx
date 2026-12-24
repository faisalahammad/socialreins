"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { TeamLink as Link } from "@/components/team-link";
import type { Failure } from "@/lib/auth";
import { accountName } from "@/components/connections";
import { platformName } from "@/components/platform-icons";
import { isFailure, planLimit, problemText } from "@/components/team-ui";
import { CommentRules } from "@/components/automations";
import { SavedViews, useViews } from "@/components/saved-views";
import { Icon, type IconName } from "@/components/ui";
import type { Connection } from "@/lib/connections";
import { automationHref, commentCapable, commentsHref, inboxFromFilters, listOf, narrows, notInInbox, notInRule, pickedAccounts, sameFilters, type CommentCounts, type FilterKey, type Filters } from "@/lib/comments";
import { createInbox, inboxCapable, inboxName, type Inbox } from "@/lib/inbox";
import { useDismiss } from "@/components/menu";
import { getPost } from "@/lib/posts";
import { address } from "@/lib/ref";

const inboxMessages: Partial<Record<Failure, ReactNode>> = {
  plan_limit_inboxes: planLimit("inboxes"),
  too_many_inboxes: "This team already has 50 inboxes, the most allowed. Delete one first.",
  invalid_accounts: "Pick at least one account that has an inbox. LinkedIn comments are not read yet.",
  forbidden: "Only team owners and admins can make an inbox.",
};

// The first words of a post, for a chip or a card.
export const excerpt = (text?: string, n = 60) => (text ? (text.length > n ? `${text.slice(0, n).trimEnd()}...` : text) : "");

const pill =
  "flex cursor-pointer list-none items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold hover:bg-ink/5 hover:text-ink group-open/f:bg-ink/5 group-open/f:text-ink focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden";

// Our posts the comments hang off, by id: their text and number, read once each. A post that is gone or unreadable is left out.
const postCache = new Map<string, { text: string; number: number }>();
export function usePosts(ids: (string | null | undefined)[]) {
  const wanted = [...new Set(ids.filter((x): x is string => Boolean(x)))].slice(0, 60);
  const [, bump] = useState(0);
  const key = wanted.join(",");
  useEffect(() => {
    const missing = wanted.filter((id) => !postCache.has(id));
    if (!missing.length) return;
    let live = true;
    Promise.all(
      missing.map((id) =>
        getPost(id).then((r) => {
          if (!isFailure(r)) postCache.set(id, { text: r.body, number: r.number });
        }),
      ),
    ).then(() => live && bump((n) => n + 1));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the ids
  }, [key]);
  return new Map(wanted.flatMap((id) => (postCache.has(id) ? [[id, postCache.get(id)!] as const] : [])));
}

// A menu button closes its menu: the <details> it sits in.

// One filter of the bar: a pill that opens its controls under it, or as a sheet at the foot of a phone's screen.
// Escape or a click elsewhere closes it; Escape inside it never reaches the page's own Esc (clear the filters).
// `icon`: the pill shows only that icon (the title stays its name); `end`: it sits at the right end of the bar.
export function Group({ title, count, wide, icon, end, children }: { title: ReactNode; count?: number; wide?: boolean; icon?: IconName; end?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useDismiss(ref);
  return (
    <details
      ref={ref}
      className={`group/f sm:relative ${end ? "sm:ml-auto" : ""}`}
      onKeyDown={(e) => {
        // A menu inside (a saved filter's) closes first.
        if (e.key !== "Escape" || e.defaultPrevented || !ref.current?.open) return;
        e.preventDefault();
        e.nativeEvent.stopImmediatePropagation();
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }}
    >
      <summary className={`${pill} ${count || icon ? "text-ink" : "text-ink-soft"} ${count ? "bg-ink/5" : ""}`} title={icon && typeof title === "string" ? title : undefined}>
        {icon && <Icon name={icon} className="size-4" />}
        <span className={icon ? "sr-only" : "max-w-48 truncate"}>{title}</span>
        {Boolean(count) && <span className="badge tone tabular-nums">{count}</span>}
        {!icon && <Icon name="down" className="size-3.5 text-ink-soft transition-transform group-open/f:rotate-180" />}
      </summary>
      <div
        className={`z-30 grid grid-cols-[minmax(0,1fr)] content-start gap-1 overflow-x-hidden overflow-y-auto rounded-xl bg-paper p-2 shadow-[0_0_0_1px_var(--line),0_10px_30px_rgb(0_0_0/0.12)] max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 max-sm:max-h-[75dvh] sm:absolute sm:mt-1 sm:max-h-[70vh] ${end ? "sm:right-0" : "sm:left-0"} ${wide ? "sm:w-96" : "sm:w-72"}`}
      >
        {children}
      </div>
    </details>
  );
}

// One of the three sections inside More filters. A heading, not a second disclosure, so the pill is the one thing to open.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-[var(--line)] pt-2 first:border-0 first:pt-0">
      <h3 className="px-1 text-xs font-semibold tracking-wide text-ink-soft">{title}</h3>
      {children}
    </div>
  );
}

const chip = "badge tone gap-1 pr-1 text-ink";
const chipClear = "grid size-5 place-items-center rounded-full hover:bg-ink/10";

function Check({ label, checked, onChange, hint, count }: { label: ReactNode; checked: boolean; onChange: (on: boolean) => void; hint?: string; count?: number }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 text-sm hover:bg-ink/[0.04]">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 flex-1 break-words">
        <span className="flex items-baseline justify-between gap-2">
          <span>{label}</span>
          {count !== undefined && <span className="shrink-0 text-xs font-normal tabular-nums text-ink-soft">{count}</span>}
        </span>
        {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
      </span>
    </label>
  );
}

// What a network without readable comments says it needs, so a missing network is explained, not just absent.
const networkNote: Record<string, string> = {
  linkedin: "LinkedIn comments need LinkedIn's approval, so none arrive yet.",
  x: "X reads cost credits. Turn the X inbox on under Accounts.",
  youtube: "YouTube comments are read when you turn the YouTube inbox on for a channel, under Accounts.",
};

export function CommentsPanel({
  filters,
  accounts,
  setId,
  members,
  tags,
  views,
  canManage,
  search,
  go,
  posts,
  counts,
  inboxes,
}: {
  filters: Filters;
  // The accounts of the set picked in the header, which every filter here sits inside.
  accounts: Connection[];
  setId?: string;
  members: { id: string; name: string }[];
  // The team's contact tags.
  tags: string[];
  views: ReturnType<typeof useViews>;
  canManage: boolean;
  // What is typed in the list's search box, which is the keyword filter.
  search: string;
  go: (href: string) => void;
  // The post filter's text, when it has loaded.
  posts: Map<string, { text: string; number: number }>;
  // The numbers beside the chips, from brain's one call; null while it loads or if it failed.
  counts: CommentCounts | null;
  // The team's custom inboxes, for Filter by inbox.
  inboxes: Inbox[];
}) {
  const capable = commentCapable(accounts);
  const networks = [...new Set(capable.map((a) => a.provider))];
  const shown: Filters = {
    ...filters,
    ...(search.trim() ? { q: search.trim() } : {}),
  };
  const change = (patch: Partial<Record<FilterKey, string>>) => {
    const next: Filters = { ...shown };
    for (const [k, v] of Object.entries(patch) as [FilterKey, string][]) {
      if (v) next[k] = v;
      else delete next[k];
    }
    go(commentsHref(next));
  };
  const toggle = (key: "network" | "account", value: string, on: boolean) => {
    const now = listOf(filters[key]);
    change({
      [key]: (on ? [...now, value] : now.filter((x) => x !== value)).join(","),
    });
  };
  const active = narrows(shown);
  const current = views.list.find((v) => sameFilters(shown, v.filters));
  // The filters behind More filters, each counted once, so its pill says how many of them are on.
  const moreCount = (filters.assigned ? 1 : 0) + (filters.tag ? 1 : 0) + (filters.from || filters.to ? 1 : 0) + (filters.hidden === "1" || filters.show === "activity" ? 1 : 0);
  const assignedLabel = filters.assigned === "me" ? "Me" : filters.assigned === "none" ? "Unassigned" : members.find((m) => m.id === filters.assigned)?.name ?? "one person";
  const datesLabel = filters.from && filters.to ? `${filters.from} to ${filters.to}` : filters.from ? `From ${filters.from}` : `Until ${filters.to}`;
  const moderationLabel = [filters.hidden === "1" ? "Hidden" : "", filters.show === "activity" ? "Activity" : ""].filter(Boolean).join(", ");

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Failure | null>(null);
  const [note, setNote] = useState<{ text: ReactNode; n: number } | null>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (note) noteRef.current?.focus();
  }, [note]);
  const say = (text: ReactNode) => setNote((n) => ({ text, n: (n?.n ?? 0) + 1 }));

  async function saveInbox() {
    setBusy(true);
    setProblem(null);
    const label = [...listOf(filters.network).map(platformName), ...(filters.q ? [`"${filters.q}"`] : [])].join(", ");
    const body = inboxFromFilters(label ? `Comments: ${label}` : "Comments", filters, accounts);
    body.account_ids = inboxCapable(accounts.filter((a) => body.account_ids.includes(a.id))).map((a) => a.id);
    const r = await createInbox(body);
    setBusy(false);
    if (isFailure(r)) return setProblem(r);
    const left = notInInbox(shown);
    say(
      <>
        Made the inbox &quot;{r.name}&quot; with comments and mentions of {r.account_ids.length === 1 ? "1 account" : `${r.account_ids.length} accounts`}
        {left.length ? `. An inbox does not hold ${left.join(", ")}` : ""}.{" "}
        <Link href={`/inbox/${address(r)}`} className="font-bold underline decoration-signal decoration-2 underline-offset-4">
          Open it
        </Link>
      </>,
    );
  }

  const sticky = canManage && capable.length > 0;
  const automateTo = automationHref(filters, accounts, setId);
  const picked = (key: "network" | "account") => listOf(filters[key]);

  const custom = inboxes.filter((i) => !i.is_all);
  const inInbox = custom.find((i) => i.id === filters.inbox || String(i.number) === filters.inbox);

  return (
    // A bar across the top: each filter as a pill that opens its controls, the saved filters at the right end. It wraps on a phone.
    <div className="grid gap-2">
      <h2 id="comments-filters-heading" className="sr-only">
        Filters
      </h2>
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Comments have no inbox of their own: the pill is there only for an old link that still carries one, to clear it. */}
        {filters.inbox && (
          <Group title={inInbox ? `Inbox: ${inboxName(inInbox)}` : "Inbox"} count={filters.inbox ? 1 : 0}>
            <div role="radiogroup" aria-label="Inbox" className="grid gap-1">
              {[
                { value: "", label: "Any inbox" },
                ...custom.map((i) => ({
                  value: String(i.number),
                  label: inboxName(i),
                })),
              ].map((o) => (
                <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm hover:bg-ink/[0.04]">
                  <input type="radio" name="comments-inbox" checked={(inInbox ? String(inInbox.number) : (filters.inbox ?? "")) === o.value} onChange={() => change({ inbox: o.value })} />
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                </label>
              ))}
              <p className="px-1 text-xs text-ink-soft">Only the comments that inbox holds: its accounts and its filters.</p>
            </div>
          </Group>
        )}
        <Group title="Networks" count={picked("network").length}>
          {networks.map((n) => (
            <Check key={n} label={platformName(n)} checked={picked("network").includes(n)} onChange={(on) => toggle("network", n, on)} hint={networkNote[n]} count={counts ? (counts.by_network[n] ?? 0) : undefined} />
          ))}
          {networks.length === 0 && <p className="px-1 text-sm text-ink-soft">No network with comments is connected.</p>}
        </Group>
        <Group title="Accounts" count={picked("account").length}>
          {capable.map((a) => (
            <Check key={a.id} label={`${accountName(a)}`} hint={platformName(a.provider)} checked={picked("account").includes(a.id)} onChange={(on) => toggle("account", a.id, on)} />
          ))}
        </Group>
        <Group title="Replies" count={filters.answer ? 1 : 0}>
          <div role="radiogroup" aria-label="Replies" className="grid gap-1">
            {(["", "unanswered", "answered"] as const).map((v) => {
              const name = v === "" ? "Any" : v === "unanswered" ? "Unanswered" : "Answered";
              const n = counts ? (v === "" ? counts.all : v === "unanswered" ? counts.unanswered : counts.all - counts.unanswered) : undefined;
              return (
                <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm hover:bg-ink/[0.04]">
                  <input type="radio" name="comments-answer" checked={(filters.answer ?? "") === v} onChange={() => change({ answer: v })} />
                  <span className="flex-1">{name}</span>
                  {n !== undefined && <span className="text-xs font-normal tabular-nums text-ink-soft">{n}</span>}
                </label>
              );
            })}
          </div>
        </Group>
        <Group title="More filters" count={moreCount} wide>
          <Section title="Assigned">
            <label className="px-1 text-sm">
              <span className="sr-only">Assigned to</span>
              <select className="field w-full py-1" value={filters.assigned ?? ""} onChange={(e) => change({ assigned: e.target.value })}>
                <option value="">Anyone</option>
                <option value="me">Me{counts ? ` (${counts.assigned_to_me})` : ""}</option>
                <option value="none">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </Section>
          {(tags.length > 0 || filters.tag) && (
            <Section title="Tag">
              <label className="px-1 text-sm">
                <span className="sr-only">Contact tag</span>
                <select className="field w-full py-1" value={filters.tag ?? ""} onChange={(e) => change({ tag: e.target.value })}>
                  <option value="">Any tag</option>
                  {[...new Set([...tags, ...(filters.tag ? [filters.tag] : [])])].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </Section>
          )}
          <Section title="Dates">
            <label className="grid gap-0.5 px-1 text-sm">
              From
              <input type="date" className="field py-1" value={filters.from ?? ""} max={filters.to || undefined} onChange={(e) => change({ from: e.target.value })} />
            </label>
            <label className="grid gap-0.5 px-1 text-sm">
              To (that day included)
              <input type="date" className="field py-1" value={filters.to ?? ""} min={filters.from || undefined} onChange={(e) => change({ to: e.target.value })} />
            </label>
          </Section>
          <Section title="Moderation">
            <Check
              label="Hidden or held for review"
              hint="Facebook and Instagram comments you hid, YouTube comments held."
              checked={filters.hidden === "1"}
              onChange={(on) => change({ hidden: on ? "1" : "" })}
              count={counts?.hidden}
            />
            <Check label="Activity instead of comments" hint="Follows, likes and reposts." checked={filters.show === "activity"} onChange={(on) => change({ show: on ? "activity" : "" })} />
          </Section>
        </Group>
        {/* At the right end: the saved filters, then what to do with these comments. */}
        <div className="flex items-center gap-1.5 sm:ml-auto">
        <Group title={current ? `Saved filters: ${current.name}` : "Saved filters"} wide>
          <SavedViews
            id="comments-views-heading"
            scope="comments"
            noun="Comments"
            example="For example: X, unanswered"
            filters={shown as Record<string, string>}
            active={active}
            current={current}
            views={views}
            messages={inboxMessages}
            word="saved filter"
          />
        </Group>
        <Group title="Use these comments" icon="more" wide>
          <div className="grid gap-2">
            {sticky ? (
              <>
                <button type="button" className="btn btn-secondary btn-sm justify-self-start" disabled={busy} onClick={saveInbox}>
                  <Icon name="inbox" className="size-4" />
                  Save as inbox
                </button>
                {automateTo ? (
                  <>
                    <Link href={automateTo} className="btn btn-secondary btn-sm justify-self-start">
                      <Icon name="automations" className="size-4" />
                      Automate comments like this
                    </Link>
                    <p className="text-sm text-ink-soft">
                      Starts a rule that writes an AI reply to each matching new comment and holds it for you to review. Nothing is sent by itself.
                      {notInRule(filters).length > 0 && ` The rule does not use ${notInRule(filters).join(", ")}.`}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-ink-soft">These filters reach no account, so there is nothing to automate.</p>
                )}
              </>
            ) : (
              <p className="text-sm text-ink-soft">
                {capable.length === 0 ? "Connect an account to make an inbox or an automation from its comments." : "Team owners and admins can make an inbox or an automation from these comments."}
              </p>
            )}
          </div>
          <CommentRules canManage={canManage} />
        </Group>
        </div>
      </div>
      {/* What More filters has set, so it stays visible and removable while the pill is closed. */}
      {moreCount > 0 && (
        <ul aria-label="Active filters" className="flex flex-wrap items-center gap-1.5">
          {filters.assigned && (
            <li className={chip}>
              Assigned: {assignedLabel}
              <button type="button" aria-label="Clear the assigned filter" className={chipClear} onClick={() => change({ assigned: "" })}>
                <Icon name="close" className="size-3" />
              </button>
            </li>
          )}
          {filters.tag && (
            <li className={chip}>
              Tag: {filters.tag}
              <button type="button" aria-label="Clear the tag filter" className={chipClear} onClick={() => change({ tag: "" })}>
                <Icon name="close" className="size-3" />
              </button>
            </li>
          )}
          {(filters.from || filters.to) && (
            <li className={chip}>
              Dates: {datesLabel}
              <button type="button" aria-label="Clear the dates filter" className={chipClear} onClick={() => change({ from: "", to: "" })}>
                <Icon name="close" className="size-3" />
              </button>
            </li>
          )}
          {(filters.hidden === "1" || filters.show === "activity") && (
            <li className={chip}>
              Moderation: {moderationLabel}
              <button type="button" aria-label="Clear the moderation filter" className={chipClear} onClick={() => change({ hidden: "", show: "" })}>
                <Icon name="close" className="size-3" />
              </button>
            </li>
          )}
        </ul>
      )}
      {note && (
        <p ref={noteRef} tabIndex={-1} role="status" key={note.n} className="rounded-xl bg-signal/10 p-2 text-sm outline-none">
          {note.text}
        </p>
      )}
      {problem && (
        <p role="alert" className="waitlist-error">
          {problemText(problem, inboxMessages)}
        </p>
      )}

      {(pickedAccounts(setId ? { ...filters, set: setId } : filters, accounts)?.length ?? 0) > 100 && (
        <p className="text-sm text-ink-soft">These filters reach more than 100 accounts, so only the first 100 are listed. Narrow them to see the rest.</p>
      )}
      {filters.post && (
        <p className="badge tone gap-1 pr-1 text-ink">
          Post: {excerpt(posts.get(filters.post)?.text) || "one post"}
          <button type="button" aria-label="Clear the post filter" className="grid size-5 place-items-center rounded-full hover:bg-ink/10" onClick={() => change({ post: "" })}>
            <Icon name="close" className="size-3" />
          </button>
        </p>
      )}
    </div>
  );
}
