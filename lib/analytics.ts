import { api } from "@/lib/auth";
import { csvCell } from "@/lib/csv";
import { fromZoneInput, toZoneInput, type Platform, type Post } from "@/lib/posts";

// Post analytics: the numbers brain reads from each network for a published post (`targets[].metrics`),
// and their sums from GET /v1/analytics.
export const STATS = ["likes", "comments", "shares", "views"] as const;
export type Stat = (typeof STATS)[number];
// null: no network in the sum gives that number.
export type Numbers = Record<Stat, number | null>;
// Clicks on the posts' short links (lib/short-links.ts), counted by brain for every network: null where no post has a
// short link, and absent from a brain without short links.
type Clicks = { clicks?: number | null };
export type Analytics = {
  supported: string[];
  totals: Numbers & Clicks & { posts: number };
  by_platform: (Numbers & Clicks & { platform: string; posts: number; supported: boolean })[];
  by_day: (Numbers & Clicks & { date: string; posts: number })[];
  top_posts: Post[];
};
// Whether any number in the report is a click count. A team without short links has none, and then no clicks tile,
// column or word is shown anywhere, and the CSV is as it always was.
export const hasClicks = (data: Analytics) => [data.totals, ...data.by_platform, ...data.by_day, ...data.top_posts].some((x) => x.clicks != null);
// "12 clicks", or "" for a post with no short link.
export const clickWords = (clicks?: number | null) => (clicks == null ? "" : `${compact(clicks)} ${clicks === 1 ? "click" : "clicks"}`);

// The networks every brain reads stats from; the Analytics page takes the list from brain's `supported` instead, which
// also has LinkedIn, TikTok and X once an admin ticked them on (Admin, Social apps).
export const STAT_NETWORKS: Platform[] = ["bluesky", "facebook", "instagram", "mastodon", "pinterest", "threads", "youtube"];
export const hasStats = (p: string) => (STAT_NETWORKS as string[]).includes(p);
export const REFRESH_NOTE = "Numbers refresh about every hour for two days after a post goes out, then twice a day, for 30 days.";

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];
export const parseRange = (v: string | null): Range => RANGES.find((r) => String(r) === v) ?? 30;
// The last `days` days ending today, as brain's UTC dates.
export function rangeDates(days: number, now = Date.now()) {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { from: day(now - (days - 1) * 86_400_000), to: day(now) };
}

export function getAnalytics(setId: string, days: Range, now = Date.now(), labelId = "") {
  const q = new URLSearchParams({ ...(setId && { social_set_id: setId }), ...(labelId && { label_id: labelId }), ...rangeDates(days, now) });
  return api<Analytics>(`/v1/analytics?${q}`);
}
export const refreshMetrics = (id: string) => api<Post>(`/v1/posts/${encodeURIComponent(id)}/metrics/refresh`, "POST");

// 1234 as "1.2K". English on purpose, like the rest of the app's words.
const short = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export const compact = (n: number) => short.format(n);

// Sums the numbers of every account the posts went to; null when brain has read none yet.
export function postTotals(posts: Pick<Post, "targets">[]): Numbers | null {
  const read = posts.flatMap((p) => p.targets.flatMap((t) => (t.metrics ? [t.metrics] : [])));
  if (read.length === 0) return null;
  const sum = (k: Stat) => read.reduce<number | null>((a, m) => (m[k] === null ? a : (a ?? 0) + m[k]), null);
  return { likes: sum("likes"), comments: sum("comments"), shares: sum("shares"), views: sum("views") };
}
// "12 likes, 1 comment": only the numbers the network gives, or only `keys`.
export function statWords(n: Numbers, keys: readonly Stat[] = STATS) {
  return keys.filter((k) => n[k] !== null).map((k) => `${compact(n[k]!)} ${n[k] === 1 ? k.slice(0, -1) : k}`).join(", ");
}
export const engagement = (n: Numbers) => (n.likes ?? 0) + (n.comments ?? 0) + (n.shares ?? 0);

// The report as one CSV file for a spreadsheet or a client: the days, then the networks, then the top posts, each
// block under its own header row with a blank line between. A number the network does not give is an empty cell,
// never a 0; a network brain reads no stats from has only its post count. With short links in the report each block
// ends in a clicks column (brain counts those for every network), empty where no post has a short link.
export function analyticsCsv(data: Analytics): string {
  const num = (n: number | null) => (n === null ? "" : String(n));
  const stats = (n: Numbers) => STATS.map((k) => num(n[k])).join(",");
  const blank = STATS.map(() => "").join(",");
  const clicked = hasClicks(data);
  const clicks = (x: { clicks?: number | null }) => (clicked ? `,${num(x.clicks ?? null)}` : "");
  const days = data.by_day.map((d) => `${d.date},${d.posts},${stats(d)}${clicks(d)}`);
  const networks = data.by_platform.map((p) => `${csvCell(p.platform)},${p.posts},${p.supported ? stats(p) : blank}${clicks(p)}`);
  const posts = data.top_posts.map((p) => {
    const n = postTotals([p]);
    const url = p.targets.find((t) => t.remote_url)?.remote_url ?? "";
    return `${csvCell(p.body.trim())},${csvCell(p.platform)},${p.published_at ?? ""},${csvCell(url)},${n ? stats(n) : blank}${clicks(p)}`;
  });
  const cols = `${STATS.join(",")}${clicked ? ",clicks" : ""}`;
  return [`date,posts,${cols}`, ...days, "", `network,posts,${cols}`, ...networks, "", `top_post,network,published_at,url,${cols}`, ...posts].join("\r\n") + "\r\n";
}

// Best time to post (GET /v1/analytics/best-times): the team's own posts' likes, comments and shares by day and hour in `tz`.
export type Slot = { weekday: number; hour: number; posts: number; median: number };
export type BestTimes = {
  platform: string;
  tz: string;
  posts: number;
  from: string | null;
  to: string | null;
  min_posts: number;
  suggestions: Slot[];
  // too_few_posts: under min_posts. no_clear_time: enough posts, but no day and hour stands out.
  reason: "too_few_posts" | "no_clear_time" | null;
  // Every day and hour with a post, only when asked for.
  grid?: Slot[];
};
export const getBestTimes = (platform: string, tz: string, setId: string, accountId?: string, grid = false) =>
  api<BestTimes>(`/v1/analytics/best-times?${new URLSearchParams({ platform, tz, ...(setId && { social_set_id: setId }), ...(accountId && { account_id: accountId }), ...(grid && { grid: "true" }) })}`);
// brain compares a day and hour only from this many posts.
export const THIN_SLOT = 3;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// "Tuesday 9 AM". English on purpose, like the rest of the app's words.
export const slotName = (s: Slot) => `${WEEKDAYS[s.weekday - 1]} ${new Intl.DateTimeFormat("en", { hour: "numeric", timeZone: "UTC" }).format(Date.UTC(2000, 0, 1, s.hour))}`;

// The next time that weekday (1 Monday to 7 Sunday) and hour come round in `zone`, at least 5 minutes from `now`, as ISO.
export function nextSlot(weekday: number, hour: number, zone: string, now = Date.now()): string | null {
  const [y, m, d] = toZoneInput(new Date(now).toISOString(), zone).slice(0, 10).split("-").map(Number);
  for (let i = 0; i < 8; i++) {
    const day = new Date(Date.UTC(y!, m! - 1, d! + i));
    if ((day.getUTCDay() || 7) !== weekday) continue;
    const iso = fromZoneInput(`${day.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`, zone);
    if (iso && Date.parse(iso) >= now + 300_000) return iso;
  }
  return null;
}
