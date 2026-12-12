"use client";

import { useState } from "react";
import { TeamLink as Link } from "@/components/team-link";
import type { Failure } from "@/lib/auth";
import { getAnalytics } from "@/lib/analytics";
import { setAccountIds } from "@/lib/comments";
import { listConnections, needingReconnect } from "@/lib/connections";
import { listInvitations, listMembers, manages } from "@/lib/teams";
import { getReplySetup } from "@/lib/reply-setup";
import { isLive, loadBilling } from "@/lib/billing";
import { countItems, inboxCapable, listInboxes } from "@/lib/inbox";
import { needsMe, type NeedRow } from "@/lib/home";
import { approvalState, listPosts, postRef, rows, type Post } from "@/lib/posts";
import { loadZones } from "@/lib/queue";
import { isProblem, taskCounts } from "@/lib/tasks";
import type { ChecklistCounts } from "@/lib/checklist";
import { useCurrentSet, useSession } from "@/components/app-shell";
import { HomeChecklist } from "@/components/home-checklist";
import { AccountsPanel, BestPostPanel } from "@/components/home-accounts";
import { TrendPanel } from "@/components/home-trend";
import { UpcomingPanel } from "@/components/home-upcoming";
import { platformName } from "@/components/platform-icons";
import { AccountNote, PlatformMark } from "@/components/posts";
import { isFailure, problemText } from "@/components/team-ui";
import { Icon, Skeleton } from "@/components/ui";
import { useLoad } from "@/components/use-load";

const DAY = 86_400_000;
// The open DMs and the open comments and mentions of "All inboxes", as brain counts them (null from a brain that sends no count).
// `inboxes` counts the custom ones ("All" is brain's); `replies` counts the items answered from here,
// open or done, which the first-run checklist ticks on.
// `allId` is that inbox, for the counts of one set.
type InboxSummary = { allId: string | null; dms: number | null; comments: number | null; inboxes: number; replies: number };

const postTime = (p: Post) => p.published_at ?? p.scheduled_at ?? p.created_at;
// Map.groupBy, which Safari has only since 17.4.
function groupBy<T>(items: T[], key: (item: T) => string) {
  const out = new Map<string, T[]>();
  for (const i of items) out.set(key(i), [...(out.get(key(i)) ?? []), i]);
  return out;
}

// A team with no live plan, where a plan can be bought: posts wait, so Home says what to do before anything else.
// The owner starts the trial (or buys a plan); a member is told who can.
function PlanNote() {
  const { user } = useSession();
  const [billing] = useLoad(() => loadBilling(), `plan-note ${user.current_team.id}`);
  if (!billing || isFailure(billing) || billing.enabled !== true || isLive(billing.plan)) return null;
  const owner = user.current_team.role === "owner";
  return (
    <section aria-labelledby="plan-note-heading" className="card enter grid gap-1.5 px-4 py-3">
      <h2 id="plan-note-heading" className="font-semibold">
        {billing.trial_available ? "Start your 7-day free trial" : "This team has no plan"}
      </h2>
      <p className="text-ink-soft">
        {owner
          ? billing.trial_available
            ? "Choose a plan to connect accounts and publish. Your first plan starts with a 7-day free trial."
            : "Posts wait until there is a plan. Choose one to publish again."
          : "Posts wait until there is a plan. Ask the team owner to choose one."}
      </p>
      {owner && (
        <Link href="/billing" className="btn btn-primary justify-self-start">
          Choose a plan
        </Link>
      )}
    </section>
  );
}

async function loadInbox(): Promise<InboxSummary | Failure> {
  const r = await listInboxes();
  if (isFailure(r)) return r;
  const all = r.find((i) => i.is_all) ?? r[0];
  const inboxes = r.filter((i) => !i.is_all).length;
  if (!all) return { allId: null, dms: 0, comments: 0, inboxes, replies: 0 };
  // One count for the checklist's last step, over open and done items alike.
  const replied = await countItems(all.id, "all", null, undefined, { unanswered: false });
  return {
    allId: all.id,
    // Never `open_count`: it holds the comments too, which have their own row.
    dms: all.open_dm_count ?? null,
    comments: all.open_comment_count ?? null,
    inboxes,
    // A brain that cannot answer leaves the step unticked rather than half the card missing.
    replies: isFailure(replied) || typeof replied.count !== "number" ? 0 : replied.count,
  };
}

// The app's home, one column: a greeting with New post, what needs a person now (or one calm line), the week's numbers against
// the week before, the next posts going out as cards, and the health of the accounts with the best post. Everything else lives on its own page.
export function Dashboard() {
  const [setId] = useCurrentSet();
  const { user } = useSession();
  // Fixed per visit, so the windows below don't shift while the page is open.
  const [now] = useState(() => Date.now());
  const canManage = manages(user.current_team.role);

  // Each post's set zone is read with the posts, so no time or day shifts once they show.
  const [posts, retryPosts] = useLoad(async () => {
    // A week back is all the failures need.
    const r = await listPosts({ social_set_id: setId, from: new Date(now - 7 * DAY).toISOString(), to: new Date(now + 30 * DAY).toISOString() });
    if (Array.isArray(r)) await loadZones(r.map((p) => p.social_set_id));
    return r;
  }, `posts ${setId}`);
  // Only the checklist reads this: whether the team ever published, however long ago.
  const [recent] = useLoad(() => listPosts({ social_set_id: setId, status: "published", order: "desc", limit: 1 }), `recent ${setId}`);
  // The last 7 days: the numbers and chart (the 30 days and the periods before are read by the chart) and the best post.
  const [week, retryWeek] = useLoad(() => getAnalytics(setId, 7, now), `stats ${setId}`);
  const [inbox, retryInbox] = useLoad(loadInbox, "inbox");
  const [accounts, retryAccounts] = useLoad(listConnections, "accounts");
  // Tasks are the team's, not the set's: the same counts as the header's badge.
  const [tasks, retryTasks] = useLoad(async () => {
    const r = await taskCounts();
    return isProblem(r) ? r.code : r;
  }, `tasks ${user.current_team.id}`);

  const list = Array.isArray(posts) ? posts : [];
  const newest = (a: Post, b: Post) => Date.parse(postTime(b)) - Date.parse(postTime(a));
  // One row per post: the versions of a group that go out together count once.
  const upcoming = rows(
    list.filter((p) => (p.status === "scheduled" || p.status === "queued") && p.scheduled_at).sort((a, b) => Date.parse(a.scheduled_at!) - Date.parse(b.scheduled_at!)),
    (p) => p.scheduled_at!,
  );
  // Only this week's failures: the window above reaches back a week, and older ones can be deleted from the Posts page.
  // The same reason on the same network is one row, however many posts it stopped.
  const failures = [
    ...groupBy(list.filter((p) => p.status === "failed" && Date.parse(postTime(p)) > now - 7 * DAY).sort(newest), (p) => `${p.platform}\n${p.error ?? ""}`).values(),
  ];
  const waiting = canManage ? upcoming.filter((r) => approvalState(r[0]!) === "pending").length : 0;
  // Like the posts: only the picked set's accounts. The default set holds them all.
  const reconnect = Array.isArray(accounts) ? needingReconnect(setId ? accounts.filter((c) => c.set_ids.includes(setId)) : accounts) : [];

  const scheduledWeek = posts === null ? null : isFailure(posts) ? "-" : upcoming.filter((r) => Date.parse(r[0]!.scheduled_at!) < now + 7 * DAY).length.toLocaleString();
  const hour = new Date(now).getHours();
  const firstName = user.name.trim().split(/\s+/)[0];
  const open = inbox !== null && !isFailure(inbox) ? inbox : null;
  // Like the failures and the accounts, the open DMs and comments are those of the picked set: the totals that came with
  // the inboxes when the set holds every account, else two counts narrowed to the set's accounts, as the Inbox page asks.
  const setIds = Array.isArray(accounts) ? setAccountIds(accounts, setId) : undefined;
  const allId = open?.allId ?? null;
  const [scoped, retryScoped] = useLoad(async () => {
    if (!setIds || !allId) return false as const;
    const [dms, comments] = await Promise.all([
      countItems(allId, "open", "dm", undefined, { accountIds: setIds }),
      countItems(allId, "open", "comments", undefined, { accountIds: setIds }),
    ]);
    return isFailure(dms) ? dms : isFailure(comments) ? comments : { dms: dms.count, comments: comments.count };
  }, `scoped ${allId} ${setIds?.join(",")}`);
  // The two numbers, or null while they are unknown: a call is out or down, or brain sent no count.
  const tally =
    !open || !Array.isArray(accounts) || scoped === null || isFailure(scoped)
      ? null
      : scoped || (open.dms === null || open.comments === null ? null : { dms: open.dms, comments: open.comments });

  // Two optional steps for owners and admins: teammates (members besides me, and open invitations) and the AI reply setup.
  // A failed read leaves its step out rather than guessing. `pending` is the invitations still open, which Needs attention lists.
  const admin = manages(user.current_team.role);
  const [teammates] = useLoad(async () => {
    if (!admin) return { count: -1, pending: 0 };
    const [members, invitations] = await Promise.all([listMembers(), listInvitations()]);
    return isFailure(members)
      ? members
      : isFailure(invitations)
        ? invitations
        : { count: Math.max(0, members.length - 1) + invitations.length, pending: invitations.filter((i) => Date.parse(i.expires_at) > now).length };
  }, `teammates ${user.current_team.id}`);
  const [aiSetup] = useLoad(async () => (admin ? getReplySetup() : ({ setup: false } as const)), `ai-setup ${user.current_team.id}`);

  const pending = posts === null || accounts === null || inbox === null || scoped === null || tasks === null || teammates === null;
  // With the accounts down the set cannot be told, and their own row says so.
  const countsDown = !pending && tally === null && !isFailure(accounts);
  const taskCountsKnown = tasks !== null && !isFailure(tasks);
  const needs = needsMe({
    failed: failures.map((g) => ({ platform: g[0]!.platform, count: g.length, error: g[0]!.error, ref: postRef(g[0]!) })),
    approvals: waiting,
    dms: tally?.dms ?? null,
    comments: tally?.comments ?? null,
    tasks: taskCountsKnown ? { overdue: tasks.overdue, dueToday: tasks.due_today } : null,
    reconnect: reconnect.length,
    // A failed read leaves this row out: an invitation waiting for somebody else is no reason to hold back "All clear".
    invitations: teammates !== null && !isFailure(teammates) ? teammates.pending : 0,
  });
  const unknown = [
    ...(countsDown ? [{ what: "the inbox counts", problem: isFailure(inbox) ? inbox : isFailure(scoped) ? scoped : undefined, retry: () => (!open ? retryInbox() : retryScoped()) }] : []),
    ...(isFailure(accounts) ? [{ what: "the accounts", problem: accounts, retry: retryAccounts }] : []),
    ...(isFailure(tasks) ? [{ what: "the tasks", problem: tasks, retry: retryTasks }] : []),
  ];
  // Nobody knows whether anything needs a person while a source is out, down or unknown, so "All clear" waits for them all.
  const calm = !pending && Array.isArray(posts) && Array.isArray(accounts) && tally !== null && taskCountsKnown && needs.length === 0;
  // The first-run checklist, when every count it reads is in (a failed one hides the card, never
  // guesses). "Posts" is any scheduled, queued or published post: a draft is not a step done.
  const ready =
    Array.isArray(posts) && Array.isArray(recent) && Array.isArray(accounts) && inbox !== null && !isFailure(inbox) && !isFailure(recent);
  const counts: ChecklistCounts | null = ready
    ? {
        accounts: accounts.length,
        inboxAccounts: inboxCapable(accounts).length,
        posts: list.some((p) => p.status === "scheduled" || p.status === "queued" || p.status === "published") || recent.length > 0 ? 1 : 0,
        replies: inbox.replies,
        role: user.current_team.role,
        teammates: typeof teammates === "object" && teammates !== null && !isFailure(teammates) && teammates.count >= 0 ? teammates.count : undefined,
        aiSetup: admin && aiSetup && !isFailure(aiSetup) ? aiSetup.setup : undefined,
      }
    : null;

  return (
    // One column up to a laptop. From xl the work sits on the left (what needs attention, the numbers, what goes out next) and the
    // setup, the notes, the accounts and the best post on the right, so the page uses its width and the right side is never bare.
    // On a phone the setup comes first, then the work, then the accounts.
    <div className="grid max-w-3xl gap-10 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_23rem] xl:grid-rows-[auto_auto_1fr] xl:gap-x-12 xl:gap-y-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 xl:col-span-2 xl:mb-10">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}
            {firstName && `, ${firstName}`}
          </h2>
          <p className="text-ink-soft">{new Date(now).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
        </div>
        <Link href="/posts/new" className="btn btn-primary">
          <Icon name="plus" className="size-4" />
          New post
        </Link>
      </div>

      <div className="grid content-start gap-10 empty:hidden xl:col-start-2 xl:row-start-2 xl:mb-10">
        <PlanNote />

        {counts && <HomeChecklist counts={counts} />}

        <AccountNote />
      </div>

      <div className="grid content-start gap-10 xl:col-start-1 xl:row-start-2 xl:row-span-2">
        {calm ? (
          <p className="enter flex items-center gap-2 text-ink-soft">
            <Icon name="check" className="size-4 text-[#2f9e5b]" />
            All clear. Nothing needs your attention.
          </p>
        ) : pending ? (
          <Skeleton className="my-0.5 h-4 w-64 max-w-full" />
        ) : (
          (needs.length > 0 || unknown.length > 0) && (
            <section id="needs-attention" aria-labelledby="needs-attention-heading" className="enter scroll-mt-16">
              <h2 id="needs-attention-heading" className="pb-2 font-semibold">
                Needs attention
              </h2>
              <ul className="card divide-y divide-[var(--line-soft)] overflow-hidden">
                {needs.map((row) => (
                  <Need key={row.id} row={row} />
                ))}
                {unknown.map((u) => (
                  <Unknown key={u.what} {...u} />
                ))}
              </ul>
            </section>
          )
        )}

        <TrendPanel setId={setId} now={now} week={week} retryWeek={retryWeek} scheduled={scheduledWeek} />

        <UpcomingPanel posts={posts} rows={upcoming} now={now} retry={retryPosts} />
      </div>

      <div className="grid content-start gap-10 xl:col-start-2 xl:row-start-3">
        <AccountsPanel accounts={accounts} setId={setId} canManage={canManage} retry={retryAccounts} />
        <BestPostPanel week={week} retry={retryWeek} />
      </div>
    </div>
  );
}

// One line of what needs a person: a dot for how urgent it is, the count in words, and where it is dealt with. A failure also
// names its network and gives the reason once, under the line.
function Need({ row }: { row: NeedRow }) {
  return (
    <li>
      <Link href={row.href} className="grid gap-1 px-4 py-3 hover:bg-ink/[0.025]">
        <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className={`flex items-center gap-2 ${row.tone === "failed" ? "font-semibold" : "font-medium"}`}>
            <span
              aria-hidden="true"
              className="dot"
              data-status={row.tone === "failed" ? "failed" : row.tone === "warn" ? "partial" : undefined}
              data-approval={row.tone === "approval" ? "pending" : undefined}
            />
            {row.platform && (
              <span aria-hidden="true">
                <PlatformMark platform={row.platform} />
              </span>
            )}
            {row.text}
          </span>
          <span className="text-sm font-semibold text-signal-deep">
            {row.action}
            {row.platform && <span className="sr-only"> on {platformName(row.platform)}</span>}
          </span>
        </span>
        {row.detail && <span className="text-ink-soft">{row.detail}</span>}
      </Link>
    </li>
  );
}

// A source Home could not read: it may hold something that needs a person, so it is a row with Retry, never silence.
function Unknown({ what, problem, retry }: { what: string; problem?: Failure; retry: () => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <p role="alert" className="waitlist-error">
        {what[0]!.toUpperCase() + what.slice(1)} couldn&apos;t be loaded. {problem && problemText(problem)}
      </p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
        Retry<span className="sr-only"> {what}</span>
      </button>
    </li>
  );
}

