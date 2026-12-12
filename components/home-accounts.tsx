"use client";

import { TeamLink as Link } from "@/components/team-link";
import type { Failure } from "@/lib/auth";
import { compact, postTotals, statWords, type Analytics } from "@/lib/analytics";
import type { Connection } from "@/lib/connections";
import { accountHealth, bestPost } from "@/lib/home";
import { postRef } from "@/lib/posts";
import { Avatar, accountName, ReconnectAction } from "@/components/connections";
import { platformName } from "@/components/platform-icons";
import { PlatformMark } from "@/components/posts";
import { isFailure, problemText } from "@/components/team-ui";
import { LoadFailed, Skeleton } from "@/components/ui";
import { STATS_NOTE } from "@/components/home-trend";
import type { Load } from "@/components/use-load";

// How many accounts the panel lists before the rest are left to the Connections page. The ones needing a person come first.
const SHOWN = 6;

// Each connected account of the picked set with its health: connected, or what is wrong and how to fix it (owners and admins get
// the Reconnect button). `accounts` null while loading.
export function AccountsPanel({ accounts, setId, canManage, retry }: { accounts: Connection[] | Failure | null; setId: string; canManage: boolean; retry: () => void }) {
  const list = Array.isArray(accounts) ? accountHealth(accounts, setId) : [];
  const problems = list.filter((h) => h.problem).length;
  return (
    <section id="accounts" aria-labelledby="accounts-heading" className="scroll-mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-2">
        <h2 id="accounts-heading" className="font-semibold">
          Accounts
        </h2>
        <Link href="/connections" className="text-sm font-semibold text-signal-deep hover:underline">
          Manage accounts
        </Link>
      </div>
      {accounts === null ? (
        <div role="status" className="card grid gap-3 p-3">
          <span className="sr-only">Loading the accounts...</span>
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : isFailure(accounts) ? (
        <LoadFailed what="the accounts" retry={retry}>
          The accounts couldn&apos;t be loaded. {problemText(accounts)}
        </LoadFailed>
      ) : list.length === 0 ? (
        <p className="card p-4 text-ink-soft">
          No account is connected here yet.{" "}
          <Link href="/connections" className="font-bold underline">
            Connect an account
          </Link>
        </p>
      ) : (
        <div className="enter grid gap-2">
          <p className="text-sm text-ink-soft" data-accounts-summary>
            {problems === 0 ? "Every account is connected." : `${problems} of ${list.length} ${list.length === 1 ? "account needs" : "accounts need"} a look.`}
          </p>
          <ul className="card divide-y divide-[var(--line-soft)]">
            {list.slice(0, SHOWN).map((h) => (
              <li key={h.connection.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                <Avatar connection={h.connection} size="size-8" />
                <span className="grid min-w-0 flex-1 basis-44 gap-0.5">
                  <span className="truncate font-medium">{accountName(h.connection)}</span>
                  <span className="flex items-center gap-1.5 text-sm text-ink-soft">
                    <PlatformMark platform={h.connection.provider} named={false} />
                    <span aria-hidden="true" className="dot" data-status={h.state === "ok" ? "published" : h.state === "expiring" ? "partial" : "failed"} />
                    <span data-health={h.state}>{h.text}</span>
                  </span>
                </span>
                {h.problem && canManage && <ReconnectAction connection={h.connection} />}
              </li>
            ))}
          </ul>
          {list.length > SHOWN && (
            <p>
              <Link href="/connections" className="text-sm font-semibold text-signal-deep hover:underline">
                All {list.length} accounts
              </Link>
            </p>
          )}
          {problems > 0 && !canManage && <p className="text-sm text-ink-soft">Ask a team owner or admin to reconnect it.</p>}
        </div>
      )}
    </section>
  );
}

// The post of the last 7 days with the most likes, comments and shares, from the same report the numbers come from. brain sends
// no follower numbers, so there is no follower change to show.
export function BestPostPanel({ week, retry }: { week: Load<Analytics>; retry: () => void }) {
  const best = week !== null && !isFailure(week) ? bestPost(week.top_posts) : null;
  const numbers = best ? postTotals([best.post]) : null;
  return (
    <section id="best-post" aria-labelledby="best-post-heading" className="scroll-mt-16">
      <h2 id="best-post-heading" className="pb-2 font-semibold">
        Best post this week
      </h2>
      {week === null ? (
        <div role="status" className="card grid gap-2 p-4">
          <span className="sr-only">Loading the best post...</span>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ) : isFailure(week) ? (
        <LoadFailed what="the best post" retry={retry}>
          The best post couldn&apos;t be loaded. {problemText(week)}
        </LoadFailed>
      ) : best ? (
        <Link href={`/posts/${postRef(best.post)}`} className="card enter grid gap-1.5 p-4 hover:bg-ink/[0.025]">
          <span className="flex items-center gap-1.5 text-sm text-ink-soft">
            <PlatformMark platform={best.post.platform} className="size-4" />
            {platformName(best.post.platform)}
          </span>
          <span className="line-clamp-3 break-words">{best.post.body.trim().slice(0, 200) || "(images only)"}</span>
          <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <strong className="text-lg tabular-nums">{compact(best.engagement)}</strong>
            <span className="text-ink-soft">engagement{numbers && statWords(numbers, ["likes", "comments", "shares"]) ? `: ${statWords(numbers, ["likes", "comments", "shares"])}` : ""}</span>
          </span>
        </Link>
      ) : (
        <p className="card p-4 text-ink-soft">No post of the last 7 days has numbers yet. {STATS_NOTE}.</p>
      )}
    </section>
  );
}
