import { compact, engagement, postTotals, rangeDates, type Analytics } from "@/lib/analytics";
import { attention, endDate, type Connection } from "@/lib/connections";
import { pageMedia, toZoneInput, type Post } from "@/lib/posts";
import { platformName } from "@/components/platform-icons";
import { taskQuery } from "@/lib/tasks";

// The pure parts of the Home page: the week's trend against the one before it, the posts going out grouped by
// day, what needs a person (as rows of counts), the best post and the health of each account. The page only draws them.

const DAY = 86_400_000;

// ---- Trend: engagement and published posts over a range, against the same number of days before it ----

export type TrendDay = { date: string; engagement: number; posts: number };
export type Trend = { days: TrendDay[]; engagement: number; posts: number };

const isReport = (d: unknown): d is Analytics => typeof d === "object" && d !== null && !Array.isArray(d) && Array.isArray((d as Analytics).by_day);
const count = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

// One entry per day of the `days` days ending today (brain's UTC dates), zero for a day brain sent nothing for. Anything that is
// not a report (a failure, an empty list) is an empty period, so the page never breaks on a brain that answers oddly.
export function trendOf(data: unknown, days: number, now: number): Trend {
  const report = isReport(data) ? data : null;
  const byDate = new Map((report?.by_day ?? []).map((d) => [d.date, d]));
  const start = Date.parse(`${rangeDates(days, now).from}T00:00:00Z`);
  const list = Array.from({ length: days }, (_, i) => {
    const date = new Date(start + i * DAY).toISOString().slice(0, 10);
    const d = byDate.get(date);
    return { date, engagement: d ? engagement(d) : 0, posts: count(d?.posts) };
  });
  const totals = report && typeof report.totals === "object" && report.totals !== null ? report.totals : null;
  return {
    days: list,
    engagement: totals ? engagement(totals) : list.reduce((n, d) => n + d.engagement, 0),
    posts: totals ? count(totals.posts) : list.reduce((n, d) => n + d.posts, 0),
  };
}

export type Change = { kind: "up" | "down" | "same" | "new"; percent: number };

// The percent `current` is up or down on `previous`, rounded. A previous period with nothing in it has no percent ("new").
export function periodChange(current: number, previous: number): Change {
  if (previous <= 0) return { kind: current > 0 ? "new" : "same", percent: 0 };
  const percent = Math.round((Math.abs(current - previous) / previous) * 100);
  if (percent === 0) return { kind: "same", percent: 0 };
  return { kind: current > previous ? "up" : "down", percent };
}

export function changeWords(change: Change | null, days: number): string {
  if (!change) return "";
  if (change.kind === "up") return `Up ${change.percent}% on the previous ${days} days`;
  if (change.kind === "down") return `Down ${change.percent}% on the previous ${days} days`;
  if (change.kind === "new") return `Nothing in the previous ${days} days to compare with`;
  return `Same as the previous ${days} days`;
}

// The chart's text alternative, in one or two sentences.
export function trendSummary(now: Trend, before: Trend | null, range: number): string {
  const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);
  const engagementChange = before ? periodChange(now.engagement, before.engagement) : null;
  const postsChange = before ? periodChange(now.posts, before.posts) : null;
  const postsWords = !postsChange
    ? ""
    : postsChange.kind === "up"
      ? `, up ${postsChange.percent}%`
      : postsChange.kind === "down"
        ? `, down ${postsChange.percent}%`
        : postsChange.kind === "new"
          ? ", nothing before"
          : ", same as before";
  return (
    `Engagement ${compact(now.engagement)} in the last ${range} days${engagementChange ? `, ${lower(changeWords(engagementChange, range))}` : ""}. ` +
    `${now.posts} ${now.posts === 1 ? "post" : "posts"} published${postsWords}.`
  );
}

// ---- Going out next ----

// The calendar day of an instant in `zone`, as a number of days (the same count for the same date anywhere).
export const dayNumber = (t: number | string, zone: string) => Date.parse(`${toZoneInput(new Date(t).toISOString(), zone).slice(0, 10)}T00:00:00Z`) / DAY;
const dayName = (t: number | string, zone: string) => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: zone });

export type UpcomingGroup = { label: string; rows: Post[][] };

// The first `cap` of the rows (posts in the order they go out, one row for the versions that go out together) under the day each
// falls on in the calendar of its own set's zone: anything overdue under Today. Days of different zones can fall in either order of
// time, so the groups are put in day order (a stable sort). `hidden` is how many the calendar has beyond the cap.
export function groupUpcoming(rows: Post[][], now: number, zoneOf: (p: Post) => string, cap: number) {
  const ahead = (r: Post[]) => dayNumber(r[0]!.scheduled_at!, zoneOf(r[0]!)) - dayNumber(now, zoneOf(r[0]!));
  const shown = rows.slice(0, cap);
  const groups: UpcomingGroup[] = [];
  for (const r of [...shown].sort((x, y) => ahead(x) - ahead(y))) {
    const d = ahead(r);
    const label = d <= 0 ? "Today" : d === 1 ? "Tomorrow" : dayName(r[0]!.scheduled_at!, zoneOf(r[0]!));
    const last = groups.at(-1);
    if (last?.label === label) last.rows.push(r);
    else groups.push({ label, rows: [r] });
  }
  return { groups, shown: shown.length, hidden: Math.max(0, rows.length - shown.length) };
}

// The first picture of a post to show as its thumbnail, loaded through brain's image proxy like every picture of a post. Null for
// a post with no media, one with only a video or a file, or a link that is not safe to load.
export function firstImage(post: Pick<Post, "media">): string | null {
  const found = pageMedia(post.media ?? []).find((m) => m.kind === "image");
  return found?.kind === "image" ? found.src : null;
}

// ---- What needs me ----

export type FailedGroup = { platform: string; count: number; error: string | null; ref: string };
// A count of null is a number nobody knows (its call is down): no row, and the page says so by itself.
export type NeedsInput = {
  failed: FailedGroup[];
  approvals: number;
  dms: number | null;
  comments: number | null;
  tasks: { overdue: number; dueToday: number } | null;
  reconnect: number;
  invitations: number;
};
export type NeedRow = {
  id: string;
  count: number;
  text: string;
  // What the link says it does, shown at the right of the row.
  action: string;
  href: string;
  tone: "failed" | "warn" | "approval" | "plain";
  platform?: string;
  detail?: string;
};

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const whole = (n: number | null) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

// The rows of the "Needs attention" list: only what has a count above zero, most urgent first (what failed, what blocks a post,
// what people wrote, what is late, what stops posts, what waits for somebody else), each with the page where it is dealt with.
export function needsMe(i: NeedsInput): NeedRow[] {
  const rows: NeedRow[] = [];
  for (const g of i.failed) {
    const n = whole(g.count);
    if (n === 0) continue;
    rows.push({
      id: `failed ${g.platform} ${g.error ?? ""}`,
      count: n,
      text: `${plural(n, "post", "posts")} failed on ${platformName(g.platform)}`,
      action: n === 1 ? "View the post" : "View failed posts",
      href: n === 1 ? `/posts/${g.ref}` : `/posts?status=failed&network=${encodeURIComponent(g.platform)}`,
      tone: "failed",
      platform: g.platform,
      detail: g.error ?? "The network gave no reason.",
    });
  }
  const add = (id: string, n: number | null, text: (n: number) => string, action: string, href: string, tone: NeedRow["tone"] = "plain") => {
    const c = whole(n);
    if (c > 0) rows.push({ id, count: c, text: text(c), action, href, tone });
  };
  add("approvals", i.approvals, (n) => plural(n, "post needs approval", "posts need approval"), "Review", "/posts?approval=pending", "approval");
  add("dms", i.dms, (n) => plural(n, "open message", "open messages"), "Open inbox", "/inbox");
  add("comments", i.comments, (n) => plural(n, "open comment", "open comments"), "Open comments", "/comments");
  add("overdue", i.tasks?.overdue ?? null, (n) => `${plural(n, "task", "tasks")} overdue`, "Open tasks", `/tasks${taskQuery({ status: "open", assignee: "", due: "overdue", order: "" })}`, "failed");
  add("due-today", i.tasks?.dueToday ?? null, (n) => `${plural(n, "task", "tasks")} due today`, "Open tasks", `/tasks${taskQuery({ status: "open", assignee: "", due: "today", order: "" })}`, "warn");
  add("reconnect", i.reconnect, (n) => plural(n, "account needs reconnecting", "accounts need reconnecting"), "Reconnect", "/connections", "warn");
  add("invitations", i.invitations, (n) => plural(n, "pending invitation", "pending invitations"), "Open team", "/team#invitations-heading");
  return rows;
}

// ---- Best post ----

// The post with the most likes, comments and shares together, among posts whose numbers brain has read. The first of a tie. Null
// when none has numbers or all are 0 (views are not engagement).
export function bestPost(posts: Post[] | undefined): { post: Post; engagement: number } | null {
  let best: { post: Post; engagement: number } | null = null;
  for (const post of Array.isArray(posts) ? posts : []) {
    const totals = postTotals([post]);
    const e = totals ? engagement(totals) : 0;
    if (e > 0 && (!best || e > best.engagement)) best = { post, engagement: e };
  }
  return best;
}

// ---- Account health ----

export type Health = { connection: Connection; state: "ok" | "expiring" | "reconnect"; problem: boolean; text: string };

// Each account of the picked set (every account for the default set, `setId` ""), with what is wrong with it. The accounts that
// need a person come first, the rest keep the order brain sent.
export function accountHealth(accounts: Connection[], setId: string): Health[] {
  const list = (setId ? accounts.filter((c) => c.set_ids.includes(setId)) : accounts).map((c): Health => {
    const state = attention(c) ?? "ok";
    return {
      connection: c,
      state,
      problem: state !== "ok",
      text: state === "reconnect" ? "Needs reconnecting" : state === "expiring" ? `Stops working on ${endDate(c)}` : "Connected",
    };
  });
  const rank = { reconnect: 0, expiring: 1, ok: 2 } as const;
  return list.sort((a, b) => rank[a.state] - rank[b.state]);
}
