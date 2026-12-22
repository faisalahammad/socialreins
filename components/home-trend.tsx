"use client";

import { useState } from "react";
import { TeamLink as Link } from "@/components/team-link";
import { compact, getAnalytics, type Analytics } from "@/lib/analytics";
import { changeWords, periodChange, trendOf, trendSummary, type Change, type Trend } from "@/lib/home";
import { isFailure, problemText } from "@/components/team-ui";
import { LoadFailed, Skeleton } from "@/components/ui";
import { useLoad, type Load } from "@/components/use-load";

const DAY = 86_400_000;
export const STATS_NOTE = "Stats cover Bluesky, Facebook, Instagram, Mastodon, Threads and YouTube";
const CHOICES = [7, 30] as const;
type Choice = (typeof CHOICES)[number];
const dateName = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const choiceButton = "inline-flex rounded-full border px-3 py-1 text-sm font-bold";

// The numbers of the last 7 or 30 days against the same number of days before them, and the days as a chart: engagement as a
// line (the dashed one is the previous period, day for day), published posts as bars under it. `week` is the 7 days Home has
// already read; the 30 days and the periods before are read here, each with their own call.
export function TrendPanel({ setId, now, week, retryWeek, scheduled }: { setId: string; now: number; week: Load<Analytics>; retryWeek: () => void; scheduled: string | null }) {
  const [range, setRange] = useState<Choice>(7);
  const [thirty, retryThirty] = useLoad(() => getAnalytics(setId, 30, now), `trend-30 ${setId}`, range === 30);
  const [before, retryBefore] = useLoad(() => getAnalytics(setId, range, now - range * DAY), `trend-before ${setId} ${range}`);
  const current = range === 7 ? week : thirty;
  const retry = range === 7 ? retryWeek : retryThirty;

  const trend = current !== null && !isFailure(current) ? trendOf(current, range, now) : null;
  // The period before is a comparison, never the reason to hide the numbers: when it cannot be read the page says so.
  const previous = before !== null && !isFailure(before) ? trendOf(before, range, now - range * DAY) : null;
  const engagementChange = trend && previous ? periodChange(trend.engagement, previous.engagement) : null;
  const postsChange = trend && previous ? periodChange(trend.posts, previous.posts) : null;
  const failed = current !== null && isFailure(current);

  return (
    <section id="trend" aria-labelledby="trend-heading" className="card scroll-mt-16">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--line)] px-4 py-2.5">
        <h2 id="trend-heading" className="font-semibold">
          Performance
        </h2>
        <div role="group" aria-label="Range" className="flex gap-1.5">
          {CHOICES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => setRange(r)}
              className={`${choiceButton} ${r === range ? "border-ink bg-ink text-paper" : "border-ink/15 text-ink-soft hover:border-ink hover:text-ink"}`}
            >
              {r} days
            </button>
          ))}
        </div>
      </div>

      <ul aria-label="Numbers" className="grid grid-cols-3 divide-x divide-[var(--line-soft)] border-b border-[var(--line-soft)]">
        <Tile
          href={`/analytics?range=${range}`}
          title={STATS_NOTE}
          label="Engagement"
          sub={`last ${range} days`}
          value={current === null ? null : failed ? "-" : compact(trend!.engagement)}
          change={engagementChange}
          range={range}
        />
        <Tile
          href="/posts?status=published"
          label="Published"
          sub={`last ${range} days`}
          value={current === null ? null : failed ? "-" : trend!.posts.toLocaleString()}
          change={postsChange}
          range={range}
        />
        <Tile href="/calendar" label="Scheduled" sub="next 7 days" value={scheduled} />
      </ul>

      <div className="grid gap-2 p-4">
        {current === null ? (
          <div role="status">
            <span className="sr-only">Loading the numbers...</span>
            <Skeleton className="h-40 w-full" />
          </div>
        ) : failed ? (
          <LoadFailed what="the numbers" retry={retry} className="px-0 py-1">
            The numbers couldn&apos;t be loaded. {problemText(current, { invalid_range: "That range isn't valid." })}
          </LoadFailed>
        ) : trend!.posts === 0 && trend!.engagement === 0 ? (
          <p className="text-ink-soft">
            Nothing was published in the last {range} days.{" "}
            <Link href="/posts/new" className="font-bold underline">
              Write a post
            </Link>
          </p>
        ) : (
          <Chart trend={trend!} previous={previous} range={range} />
        )}
        {current !== null && !failed && before !== null && isFailure(before) && (
          <p role="alert" className="flex flex-wrap items-center gap-x-3 text-sm text-ink-soft">
            The previous {range} days couldn&apos;t be loaded, so there is nothing to compare with.
            <button type="button" className="btn btn-secondary btn-sm" onClick={retryBefore}>
              Retry<span className="sr-only"> the comparison</span>
            </button>
          </p>
        )}
        <p className="text-xs text-ink-soft">{STATS_NOTE}.</p>
      </div>
    </section>
  );
}

// One number with how it changed on the period before. The height is fixed, so the number arriving moves nothing.
function Tile({ href, label, sub, value, change, range, title }: { href: string; label: string; sub: string; value: string | null; change?: Change | null; range?: number; title?: string }) {
  const words = change && range ? changeWords(change, range) : "";
  return (
    <li>
      <Link href={href} title={title} className="grid h-full content-start px-4 py-3 hover:bg-ink/[0.025]">
        <span className="flex h-9 items-center text-2xl font-semibold tabular-nums">
          {value === null ? (
            <>
              <span className="sr-only">Loading</span>
              <Skeleton className="h-6 w-10" />
            </>
          ) : (
            <span className="enter">{value}</span>
          )}
        </span>
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-ink-soft">{sub}</span>
        {/* Always a line, so a tile with no comparison is as tall as one with it. */}
        <span className="min-h-4 text-xs font-semibold" title={words || undefined}>
          {change && range ? (
            <>
              <span aria-hidden="true" data-change={change.kind}>
                {change.kind === "up" ? `↑ ${change.percent}%` : change.kind === "down" ? `↓ ${change.percent}%` : change.kind === "new" ? "New" : "No change"}
              </span>
              <span className="sr-only">{words}</span>
            </>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

// The chart is an image with a text summary for a screen reader, and the same numbers in a table under "Show as a table".
function Chart({ trend, previous, range }: { trend: Trend; previous: Trend | null; range: number }) {
  const n = trend.days.length;
  const topEngagement = Math.max(1, ...trend.days.map((d) => d.engagement), ...(previous?.days.map((d) => d.engagement) ?? []));
  const topPosts = Math.max(1, ...trend.days.map((d) => d.posts));
  // A value on the 0..100 box of the line chart, with a little room above and below so the stroke is never cut.
  const y = (v: number) => 96 - (v / topEngagement) * 92;
  const line = (days: Trend["days"]) => days.map((d, i) => `${i === 0 ? "M" : "L"}${i + 0.5} ${y(d.engagement).toFixed(2)}`).join(" ");
  const summary = trendSummary(trend, previous, range);
  const first = trend.days[0]!.date;
  const last = trend.days.at(-1)!.date;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <p className="text-sm text-ink-soft">{summary}</p>
      {/* Stretched to the card's width: lines keep their thickness (non-scaling-stroke) and only shapes are drawn, so nothing distorts. */}
      <svg role="img" aria-label={`Engagement by day, last ${range} days${previous ? ", with the previous period dashed" : ""}. The summary above and the table below have the same numbers.`} viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="h-40 w-full border-b border-[var(--line)]">
        <path d={`${line(trend.days)} L${n - 0.5} 100 L0.5 100 Z`} className="fill-signal/15" />
        {previous && <path d={line(previous.days)} fill="none" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" className="stroke-ink-soft" />}
        <path d={line(trend.days)} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" className="stroke-signal-deep" />
        {trend.days.map((d, i) => (
          <rect key={d.date} x={i} width={1} y={0} height={100} fill="transparent">
            <title>{`${dateName(d.date)}: engagement ${d.engagement.toLocaleString()}, ${d.posts} ${d.posts === 1 ? "post" : "posts"}`}</title>
          </rect>
        ))}
      </svg>
      <svg role="img" aria-label="Posts published each day" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="h-10 w-full border-b border-[var(--line)]">
        {trend.days.map((d, i) => (
          <rect key={d.date} x={i + 0.15} width={0.7} y={100 - (d.posts / topPosts) * 100} height={(d.posts / topPosts) * 100} className="fill-ink/45">
            <title>{`${dateName(d.date)}: ${d.posts} ${d.posts === 1 ? "post" : "posts"}`}</title>
          </rect>
        ))}
      </svg>
      <p aria-hidden="true" className="flex justify-between text-xs text-ink-soft">
        <span>{dateName(first)}</span>
        <span>{dateName(last)}</span>
      </p>
      <p aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-signal-deep" />
          Engagement
        </span>
        {previous && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-ink-soft" />
            Previous {range} days
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2 bg-ink/45" />
          Posts published
        </span>
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">Show as a table</summary>
        <div className="relative mt-2 overflow-x-auto">
          <table className="w-full min-w-[22rem] border-collapse">
            <caption className="sr-only">Engagement and published posts by day</caption>
            <thead>
              <tr className="text-left text-xs text-ink-soft">
                <th scope="col" className="py-1 pr-4 font-semibold">
                  Day
                </th>
                <th scope="col" className="px-4 py-1 text-right font-semibold">
                  Engagement
                </th>
                {previous && (
                  <th scope="col" className="px-4 py-1 text-right font-semibold">
                    Previous period
                  </th>
                )}
                <th scope="col" className="px-4 py-1 text-right font-semibold">
                  Posts
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {trend.days.map((d, i) => (
                <tr key={d.date}>
                  <th scope="row" className="py-1 pr-4 text-left font-normal">
                    {dateName(d.date)}
                  </th>
                  <td className="px-4 py-1 text-right tabular-nums">{d.engagement.toLocaleString()}</td>
                  {previous && <td className="px-4 py-1 text-right tabular-nums">{previous.days[i]!.engagement.toLocaleString()}</td>}
                  <td className="px-4 py-1 text-right tabular-nums">{d.posts.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
