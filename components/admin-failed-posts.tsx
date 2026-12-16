"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Failure } from "@/lib/auth";
import { failedQuery, listFailedPosts, parseFailedFilter, parsePage, type FailedAccount, type FailedPost, type FailedPosts } from "@/lib/admin";
import { maskEmailsIn } from "@/lib/mask-email";
import { isFailure, linkButton, problemText } from "@/components/team-ui";
import { Forbidden, Pager, td, th } from "@/components/admin";
import { MaskedText, useReveal } from "@/components/masked-email";
import { PlatformIcon, platformOf, platforms } from "@/components/platform-icons";

const BASE = "/admin/failed-posts";
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

// What names an account on a line: its handle, else its display name; an account disconnected since has neither.
const accountName = (a: FailedAccount) => a.handle ?? a.display_name ?? "Disconnected account";

// The reason the team sees on the post. A post that failed before any account was tried may have none, so the failed account's own
// reason stands in, and then a plain line.
const reasonOf = (p: FailedPost) => p.error ?? p.accounts.find((a) => a.error)?.error ?? null;

// Posts that failed to publish, across every team, newest first. The filters and the page live in the address, so a reload keeps them.
export function AdminFailedPosts() {
  const router = useRouter();
  const params = useSearchParams();
  const filter = parseFailedFilter(params);
  const { limit, offset } = parsePage(params);
  const key = failedQuery(filter, { limit, offset });
  const { team, network } = filter;
  // The answer remembers its page, so a new page or filter shows loading, not the old rows.
  const [loaded, setLoaded] = useState<{ key: string; data: FailedPosts | Failure } | null>(null);
  // Whose team name or reason is shown in full: an address in either is masked until an eye is pressed (see `useReveal`).
  const reveal = useReveal(`${BASE}${key}`);

  useEffect(() => {
    let live = true;
    listFailedPosts({ team, network }, { limit, offset }).then((data) => live && setLoaded({ key, data }));
    return () => {
      live = false;
    };
  }, [key, team, network, limit, offset]);

  const data = loaded?.key === key ? loaded.data : null;
  if (data === "forbidden") return <Forbidden />;
  const ok = data !== null && !isFailure(data) ? data : null;
  const filtered = team !== "" || network !== "";
  // An address the build does not know stays selectable, so the box shows what the page is filtered by.
  const networks = platformOf(network) || !network ? platforms : [...platforms, { id: network, name: network }];

  return (
    <div className="grid gap-4">
      <p className="max-w-2xl text-sm text-ink-soft">Posts that failed to publish on any team, newest first. The reason is the one the team sees on the post.</p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const chosen = String(new FormData(e.currentTarget).get("platform") ?? "");
          router.push(`${BASE}${failedQuery({ team, network: chosen }, { limit, offset: 0 })}`);
        }}
      >
        <div className="grid gap-1">
          <label htmlFor="failed-network" className="text-sm font-bold">
            Network
          </label>
          <select id="failed-network" name="platform" key={network} defaultValue={network} className="field">
            <option value="">All networks</option>
            {networks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-secondary btn-sm">
          Filter
        </button>
        {network && (
          <Link href={`${BASE}${failedQuery({ team, network: "" }, { limit, offset: 0 })}`} className={linkButton}>
            All networks
          </Link>
        )}
      </form>
      {team && (
        <p className="text-sm">
          Showing one team.{" "}
          <Link href={`${BASE}${failedQuery({ team: "", network }, { limit, offset: 0 })}`} className={linkButton}>
            All teams
          </Link>
        </p>
      )}
      {isFailure(data) ? (
        <p role="alert" className="waitlist-error">
          The failed posts couldn&apos;t be loaded. {problemText(data)}
        </p>
      ) : !ok ? (
        <p role="status" className="text-ink-soft">
          Loading failed posts...
        </p>
      ) : (
        <>
          {ok.posts.length === 0 ? (
            <p className="text-ink-soft">{filtered ? "No failed post matches these filters." : "No post has failed to publish."}</p>
          ) : (
            // Scrolls sideways on phones rather than squeezing the columns, as the other admin tables do.
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[52rem] border-collapse text-sm">
                <caption className="sr-only">Failed posts, newest first</caption>
                <thead>
                  <tr className="text-left text-xs text-ink-soft">
                    {["Team", "Network", "Scheduled for", "Failed", "Reason"].map((h) => (
                      <th key={h} scope="col" className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ok.posts.map((p) => {
                    const platform = platformOf(p.platform);
                    const reason = reasonOf(p);
                    return (
                      <tr key={p.id} className="border-t border-ink/10 align-top first:border-t-0">
                        <th scope="row" className={`${td} text-left font-bold`}>
                          <MaskedText text={p.team.name} shown={reveal.isShown(p.id)} onToggle={() => reveal.toggle(p.id)} />
                          {!team && (
                            <div className="font-normal">
                              <Link href={`${BASE}${failedQuery({ team: p.team.id, network }, { limit, offset: 0 })}`} className={linkButton}>
                                Only this team <span className="sr-only">({reveal.isShown(p.id) ? p.team.name : maskEmailsIn(p.team.name)})</span>
                              </Link>
                            </div>
                          )}
                        </th>
                        <td className={td}>
                          <span className="flex items-center gap-2 font-bold">
                            {platform && (
                              <span style={{ color: platform.color }}>
                                <PlatformIcon platform={platform} className="size-4" />
                              </span>
                            )}
                            {platform?.name ?? p.platform}
                          </span>
                          {p.accounts.length > 0 && (
                            <ul className="mt-1 grid gap-0.5 text-ink-soft">
                              {p.accounts.map((a, i) => (
                                <li key={a.social_account_id ?? `gone-${i}`} className="break-all">
                                  {accountName(a)}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className={`${td} whitespace-nowrap`}>{p.scheduled_at ? when(p.scheduled_at) : <span className="text-ink-soft">Not scheduled</span>}</td>
                        <td className={`${td} whitespace-nowrap`}>{when(p.failed_at)}</td>
                        <td className={td}>
                          {reason ? <MaskedText text={reason} shown={reveal.isShown(p.id)} onToggle={() => reveal.toggle(p.id)} /> : <span className="text-ink-soft">No reason was recorded.</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={{ q: "", limit, offset }} rows={ok.posts.length} total={ok.total} hrefFor={(p) => `${BASE}${failedQuery(filter, p)}`} />
        </>
      )}
    </div>
  );
}
