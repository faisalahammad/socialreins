"use client";

import { TeamLink as Link } from "@/components/team-link";
import { accountName, NetworkChip } from "@/components/connections";
import { oauthProviders, type Connection } from "@/lib/connections";
import { RECONNECT_BANNER, RECONNECT_TO_REPLY } from "@/lib/reconnect";

// One banner for the whole page: every account that needs reconnecting to reply, each with its Reconnect button.
// Owners and admins connect (a member is told who can). Bluesky has an app password, not a sign-in page, so it opens Accounts.
export function ReconnectBanner({ accounts, canManage, onReconnect }: { accounts: Connection[]; canManage: boolean; onReconnect: (c: Connection) => void }) {
  if (accounts.length === 0) return null;
  // Four or more would push the inbox off a phone's screen: two show, the rest wait under one line.
  const shown = accounts.length > 3 ? accounts.slice(0, 2) : accounts;
  const rest = accounts.slice(shown.length);
  const rows = (list: Connection[]) =>
    list.map((c) => (
      <p key={c.id} className="@container flex min-w-0 items-center gap-2">
        {/* One line: "Threads Alex R.: Reconnect to reply". A narrow column keeps the hint for screen readers only,
            since half a hint reads worse than the button alone. */}
        <NetworkChip provider={c.provider} />{" "}
        <strong className="min-w-0 shrink truncate">
          {accountName(c)}
          <span className="sr-only">:</span>
        </strong>{" "}
        <span className="sr-only shrink-0 text-xs whitespace-nowrap text-ink-soft @lg:not-sr-only">{RECONNECT_TO_REPLY}</span>
        {!canManage ? (
          <span className="ml-auto shrink-0 text-xs text-ink-soft">Ask a team owner or admin.</span>
        ) : oauthProviders.has(c.provider) ? (
          <button type="button" className="btn btn-secondary btn-sm ml-auto shrink-0" aria-label={`Reconnect ${accountName(c)}`} onClick={() => onReconnect(c)}>
            Reconnect
          </button>
        ) : (
          <Link href="/connections" className="btn btn-secondary btn-sm ml-auto shrink-0">
            Open Accounts
          </Link>
        )}
      </p>
    ));
  return (
    <div id={RECONNECT_BANNER} role="status" className="mb-3 grid gap-1 rounded-lg bg-signal/10 px-2.5 py-1.5 text-sm">
      {rows(shown)}
      {rest.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2.5 font-bold sm:py-1">{rest.length} more accounts to reconnect</summary>
          <div className="mt-1 grid gap-1">{rows(rest)}</div>
        </details>
      )}
    </div>
  );
}
