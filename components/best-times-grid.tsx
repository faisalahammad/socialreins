"use client";

import { useEffect, useState } from "react";
import { getBestTimes, slotName, THIN_SLOT, WEEKDAYS, type BestTimes, type Slot } from "@/lib/analytics";
import type { Failure } from "@/lib/auth";
import { browserZone, zoneOf } from "@/lib/queue";
import { platformName } from "@/components/platform-icons";
import { isFailure } from "@/components/team-ui";
import { Tip } from "@/components/tip";

const postCount = (n: number) => `${n} ${n === 1 ? "post" : "posts"}`;
const words = (s: Slot) => `${slotName(s)}: ${postCount(s.posts)}, median ${s.median.toLocaleString("en")}`;

// The week as 7 rows of 24 hours, for one network of the picked set: the stronger the colour, the more likes, comments and
// shares the middle post of that hour got. An hour with under 3 posts is a small mark without colour, so one lucky post never
// looks like a good time. `networks` are the ones with numbers, the most used first; it is mounted once they are known.
export function BestTimesGrid({ setId, networks }: { setId: string; networks: string[] }) {
  const [picked, setPicked] = useState("");
  const network = networks.includes(picked) ? picked : networks[0]!;
  const key = `${setId} ${network}`;
  // Kept with what was asked, so an answer for another set or network never shows.
  const [got, setGot] = useState<{ key: string; zone: string; data: BestTimes | Failure } | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const zone = setId ? await zoneOf(setId) : browserZone();
      const data = await getBestTimes(network, zone, setId, undefined, true);
      if (live) setGot({ key, zone, data });
    })();
    return () => {
      live = false;
    };
  }, [key, setId, network]);
  const now = got?.key === key ? got : null;
  const data = now?.data;
  const name = platformName(network);
  return (
    <section aria-labelledby="best-times-heading" className="card">
      <h2 className="flex items-center gap-1.5 border-b border-[var(--line)] px-4 py-2.5 font-semibold">
        <span id="best-times-heading">Best times to post</span>
        <span data-print="hide">
          <Tip label="best times">
            <p>
              Likes, comments and shares on your own posts from the last 180 days, whatever range is picked above. A coloured hour has at least {THIN_SLOT} posts. Past results, not a promise.
            </p>
          </Tip>
        </span>
      </h2>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-4">
        {networks.length > 1 && (
          <div role="group" aria-label="Network" data-print="hide" className="flex flex-wrap gap-1.5">
            {networks.map((p) => (
              <button key={p} type="button" aria-pressed={p === network} onClick={() => setPicked(p)} className="rounded-full border border-ink/15 px-3 py-1 text-sm font-bold text-ink-soft hover:border-ink hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper">
                {platformName(p)}
              </button>
            ))}
          </div>
        )}
        {!now || !data ? (
          <p role="status" className="text-sm text-ink-soft">Reading your past posts...</p>
        ) : isFailure(data) || !Array.isArray(data.grid) ? (
          <p className="text-sm text-ink-soft">{name}: best times could not be read.</p>
        ) : data.reason === "too_few_posts" ? (
          <p className="text-sm text-ink-soft">
            {name}: not enough posts yet. It needs {data.min_posts} with numbers, and there {data.posts === 1 ? "is 1" : `are ${data.posts}`}.
          </p>
        ) : (
          <Week name={name} zone={now.zone} data={data} grid={data.grid} />
        )}
      </div>
    </section>
  );
}

function Week({ name, zone, data, grid }: { name: string; zone: string; data: BestTimes; grid: Slot[] }) {
  const top = Math.max(1, ...grid.filter((s) => s.posts >= THIN_SLOT).map((s) => s.median));
  const best = data.suggestions.map(slotName);
  return (
    <>
      <p className="text-sm">
        <span className="font-semibold">{name}:</span> {best.length > 0 ? `${new Intl.ListFormat("en-GB").format(best)}.` : "no day and hour stands out yet."}{" "}
        <span className="text-ink-soft">
          {postCount(data.posts)}, {zone.replaceAll("_", " ")} time.
        </span>
      </p>
      <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-1 text-xs text-ink-soft">
        <div aria-hidden="true" className="grid grid-rows-7">
          {WEEKDAYS.map((d) => (
            <span key={d} className="flex items-center">{d.slice(0, 3)}</span>
          ))}
        </div>
        {/* Stretched to the card's width: only filled bars and outlines of a fixed width, so nothing distorts. */}
        <svg role="img" aria-label={`Best times to post on ${name}, by day and hour. The same numbers are in the table below.`} viewBox="0 0 24 7" preserveAspectRatio="none" className="h-44 w-full">
          {WEEKDAYS.flatMap((d, y) => Array.from({ length: 24 }, (_, x) => <rect key={`${d} ${x}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} className="fill-ink/5" />))}
          {grid.map((s) => {
            const [x, y, thin] = [s.hour, s.weekday - 1, s.posts < THIN_SLOT];
            const starred = data.suggestions.some((b) => b.weekday === s.weekday && b.hour === s.hour);
            return (
              <g key={`${y} ${x}`} data-slot={thin ? "thin" : starred ? "best" : "known"}>
                <title>{words(s)}</title>
                {/* The whole cell answers the pointer, not only the small mark. */}
                {thin && <rect x={x} y={y} width={1} height={1} className="fill-transparent" />}
                {thin ? (
                  <rect x={x + 0.36} y={y + 0.4} width={0.28} height={0.2} className="fill-ink/35" />
                ) : (
                  <rect x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} fillOpacity={0.2 + 0.8 * (s.median / top)} vectorEffect="non-scaling-stroke" strokeWidth={starred ? 2 : 0} className={`fill-signal ${starred ? "stroke-ink" : ""}`} />
                )}
              </g>
            );
          })}
        </svg>
        <span />
        <p aria-hidden="true" className="mt-1 grid grid-cols-4">
          {["12 AM", "6 AM", "12 PM", "6 PM"].map((h) => (
            <span key={h}>{h}</span>
          ))}
        </p>
      </div>
      <p aria-hidden="true" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          Less
          {[0.2, 0.6, 1].map((o) => (
            <svg key={o} viewBox="0 0 1 1" className="size-3"><rect width={1} height={1} fillOpacity={o} className="fill-signal" /></svg>
          ))}
          More
        </span>
        {best.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 border-2 border-ink" /> Best
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1 w-1.5 bg-ink/35" /> Under {THIN_SLOT} posts
        </span>
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">Show as a table</summary>
        <div className="relative mt-2 overflow-x-auto">
          <table className="w-full border-collapse">
            <caption className="sr-only">Best times to post on {name}</caption>
            <thead>
              <tr className="text-left text-xs text-ink-soft">
                <th scope="col" className="py-1 pr-4 font-semibold">Time</th>
                <th scope="col" className="px-4 py-1 text-right font-semibold">Posts</th>
                <th scope="col" className="px-4 py-1 text-right font-semibold">Median</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {grid.map((s) => (
                <tr key={`${s.weekday} ${s.hour}`}>
                  <th scope="row" className="py-1 pr-4 text-left font-normal">{slotName(s)}</th>
                  <td className="px-4 py-1 text-right tabular-nums">{s.posts}</td>
                  <td className="px-4 py-1 text-right tabular-nums">{s.median.toLocaleString("en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
