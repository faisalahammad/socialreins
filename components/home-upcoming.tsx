"use client";

import { useState } from "react";
import { TeamLink as Link } from "@/components/team-link";
import type { Failure } from "@/lib/auth";
import { firstImage, groupUpcoming } from "@/lib/home";
import { approvalState, postRef, type Post } from "@/lib/posts";
import { zoneFor, zoneTag } from "@/lib/queue";
import { ApprovalBadge, PlatformMark, RepeatBadge, StatusBadge } from "@/components/posts";
import { isFailure, problemText } from "@/components/team-ui";
import { Skeleton } from "@/components/ui";

// How many posts "Going out next" lists; the calendar has the rest.
export const NEXT = 8;

// Times of a post are those of its set's time zone, tagged with the zone ("GMT+6") when it is not the browser's.
const clock = (iso: string, zone: string) => {
  const text = new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: zone });
  const tag = zoneTag(zone, new Date(iso));
  return tag ? `${text} ${tag}` : text;
};

// The post's first picture, or nothing when it has none or the picture does not load.
function Thumb({ post }: { post: Post }) {
  const src = firstImage(post);
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img data-thumb src={src} alt="" width={64} height={64} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-16 shrink-0 rounded-md bg-ink/5 object-cover" />;
}

// The next posts as cards under the day each goes out on: its picture, the time in its set's zone, the networks, the text and
// whether it waits for approval. `rows` are the scheduled posts in the order they go out, one row for the versions that go out together.
export function UpcomingPanel({ posts, rows, now, retry }: { posts: Post[] | Failure | null; rows: Post[][]; now: number; retry: () => void }) {
  const zoneOf = (p: Post) => zoneFor(p.social_set_id);
  const { groups, hidden } = groupUpcoming(rows, now, zoneOf, NEXT);
  return (
    <section id="next" aria-labelledby="next-heading" className="scroll-mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-2">
        <h2 id="next-heading" className="font-semibold">
          Going out next
        </h2>
        <Link href="/calendar" className="text-sm font-semibold text-signal-deep hover:underline">
          Open calendar
        </Link>
      </div>
      {posts === null ? (
        <div role="status" className="grid gap-2">
          <span className="sr-only">Loading the next posts...</span>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="card flex gap-3 p-3">
              <Skeleton className="size-16 shrink-0" />
              <span className="grid flex-1 content-center gap-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
              </span>
            </div>
          ))}
        </div>
      ) : isFailure(posts) ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
          <p className="waitlist-error">This couldn&apos;t be loaded. {problemText(posts)}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
            Retry<span className="sr-only"> the next posts</span>
          </button>
        </div>
      ) : (
        <div className="enter">
          {rows.length === 0 && (
            <p className="py-2 text-ink-soft">
              Nothing is scheduled.{" "}
              <Link href="/posts/new" className="font-bold underline">
                Schedule a post
              </Link>
            </p>
          )}
          {groups.map(({ label, rows: group }) => (
            <div key={label} className="pt-4 first:pt-0">
              <h3 className="pb-1.5 text-sm font-medium text-ink-soft">{label}</h3>
              <ul className="grid gap-2">
                {group.map((r) => {
                  const p = r[0]!;
                  const text = p.body.trim().slice(0, 240) || "(images only)";
                  return (
                    <li key={p.id}>
                      <Link href={`/posts/${postRef(p)}`} className="card flex items-center gap-3 p-3 hover:bg-ink/[0.025]">
                        <Thumb post={p} />
                        <span className="grid min-w-0 flex-1 gap-1">
                          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span className="font-semibold tabular-nums">{clock(p.scheduled_at!, zoneOf(p))}</span>
                            <span className="inline-flex items-center gap-1.5">
                              {r.map((v) => (
                                <PlatformMark key={v.id} platform={v.platform} className="size-4" />
                              ))}
                            </span>
                            {approvalState(p) ? <ApprovalBadge post={p} /> : p.status === "queued" && <StatusBadge status="queued" />}
                            <RepeatBadge post={p} />
                          </span>
                          <span className="line-clamp-2 break-words text-ink-soft">{text}</span>
                        </span>
                        <span aria-hidden="true" className="hidden shrink-0 text-sm font-semibold text-signal-deep sm:block">
                          Open
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {hidden > 0 && (
            <p className="pt-3">
              <Link href="/calendar" className="text-sm font-semibold text-signal-deep hover:underline">
                See all in calendar<span className="text-ink-soft"> ({hidden} more)</span>
              </Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
