"use client";

import { Suspense, type ReactNode } from "react";
import type { Role } from "@/lib/auth";
import { teamMenus, visibleTabs, type TeamMenuId } from "@/lib/team-menus";
import { useCharges, useSession } from "@/components/app-shell";
import { TeamLink as Link, usePagePath } from "@/components/team-link";

// A page of one of the team's menus (lib/team-menus.ts): the menu's own tabs (a rail on the left on a wide screen, a row
// that scrolls on a phone) and the tab's content. Each menu shows only its own pages: Team, Publishing rules or Developers.
// Accounts is not one of them and has no tabs.
export function TeamArea({ menu, wide, children }: { menu: TeamMenuId; wide?: boolean; children: ReactNode }) {
  const role = useSession().user.current_team.role;
  const content = <div className={`grid min-w-0 grid-cols-1 gap-6 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</div>;
  // A menu with no page for this role (a member opening an API tokens address) draws no tabs, only the page's own note.
  if (!visibleTabs(teamMenus[menu], role).length) return content;
  return (
    <div className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Suspense fallback={<Tabs menu={menu} role={role} path="" />}>
        <CurrentTabs menu={menu} role={role} />
      </Suspense>
      {content}
    </div>
  );
}

function CurrentTabs({ menu, role }: { menu: TeamMenuId; role: Role }) {
  return <Tabs menu={menu} role={role} path={usePagePath()} />;
}

function Tabs({ menu, role, path }: { menu: TeamMenuId; role: Role; path: string }) {
  const m = teamMenus[menu];
  const tabs = visibleTabs(m, role, useCharges());
  // The longest matching href wins, so /team does not hold /team/members.
  const current = tabs
    .filter((t) => path === t.href || path.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav
      aria-label={m.label}
      className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-[var(--line)] lg:sticky lg:top-20 lg:mt-0 lg:mb-0 lg:grid lg:gap-0.5 lg:overflow-visible lg:border-b-0"
    >
      {tabs.map((t) => {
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
