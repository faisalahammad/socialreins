"use client";

import { Suspense, type ReactNode } from "react";
import type { Role } from "@/lib/auth";
import { manages } from "@/lib/teams";
import { useSession } from "@/components/app-shell";
import { TeamLink as Link, usePagePath } from "@/components/team-link";

// manage: owners and admins only. owner: owners only. The pages say so themselves when opened by address.
type Tab = { href: string; label: string; manage?: true; owner?: true };

// Everything about the team, one topic per tab. Each tab is its own address, so a link or a mail can open one directly.
const groups: { label: string; tabs: Tab[] }[] = [
  {
    label: "Team",
    tabs: [
      { href: "/team", label: "General" },
      { href: "/team/members", label: "Members" },
      { href: "/connections", label: "Accounts" },
      { href: "/billing", label: "Plans" },
    ],
  },
  {
    label: "Publishing",
    tabs: [
      { href: "/team/approvals", label: "Approvals", manage: true },
      { href: "/review", label: "Client review" },
      { href: "/team/link-tags", label: "Link tags", manage: true },
      { href: "/team/labels", label: "Labels", manage: true },
      { href: "/team/public-pages", label: "Public pages", manage: true },
      { href: "/team/automations", label: "Pause automations", manage: true },
      { href: "/ai", label: "AI" },
    ],
  },
  {
    label: "Developers",
    tabs: [
      { href: "/team/tokens", label: "API tokens", manage: true },
      { href: "/team/webhooks", label: "Webhooks", manage: true },
      { href: "/team/chat", label: "Chat alerts", manage: true },
    ],
  },
  { label: "", tabs: [{ href: "/team/danger", label: "Danger zone", owner: true }] },
];

// A Team page: the tabs (a rail on the left on a wide screen, a row that scrolls on a phone) and the tab's content.
export function TeamArea({ wide, children }: { wide?: boolean; children: ReactNode }) {
  const role = useSession().user.current_team.role;
  return (
    <div className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Suspense fallback={<Tabs role={role} path="" />}>
        <CurrentTabs role={role} />
      </Suspense>
      <div className={`grid min-w-0 grid-cols-1 gap-6 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</div>
    </div>
  );
}

function CurrentTabs({ role }: { role: Role }) {
  return <Tabs role={role} path={usePagePath()} />;
}

function Tabs({ role, path }: { role: Role; path: string }) {
  const shown = groups
    .map((g) => ({ ...g, tabs: g.tabs.filter((t) => (!t.manage || manages(role)) && (!t.owner || role === "owner")) }))
    .filter((g) => g.tabs.length > 0);
  // The longest matching href wins, so /team does not hold /team/members.
  const current = shown
    .flatMap((g) => g.tabs)
    .filter((t) => path === t.href || path.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav
      aria-label="Team"
      className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-[var(--line)] lg:sticky lg:top-20 lg:mt-0 lg:mb-0 lg:grid lg:gap-5 lg:overflow-visible lg:border-b-0"
    >
      {shown.map((g) => (
        <div key={g.label} role={g.label ? "group" : undefined} aria-label={g.label || undefined} className="flex gap-1 lg:grid lg:gap-0.5">
          {g.label && (
            <p aria-hidden className="hidden px-2.5 pb-1 text-xs font-semibold tracking-wide text-[var(--faint)] lg:block">
              {g.label}
            </p>
          )}
          {g.tabs.map((t) => {
            const on = t === current;
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={on ? "page" : undefined}
                // On a phone the current tab may be off screen to the right: bring it into the row.
                ref={on ? (el) => el?.scrollIntoView({ block: "nearest", inline: "center" }) : undefined}
                className={`shrink-0 border-b-2 px-3 py-2 font-bold whitespace-nowrap focus-visible:-outline-offset-2 lg:rounded-md lg:border-b-0 lg:px-2.5 lg:py-1.5 lg:font-medium ${
                  on ? "border-ink lg:bg-ink/[0.07]" : "border-transparent text-ink-soft hover:text-ink lg:text-[var(--nav)] lg:hover:bg-ink/[0.05]"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

// The top of a tab: one line on what it holds, and its one main action on the right.
export function TabIntro({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <p className="min-w-0 flex-[1_1_16rem] text-ink-soft">{children}</p>
      {action}
    </div>
  );
}

export const managersOnly = <p className="text-ink-soft">Only team owners and admins can change this.</p>;
