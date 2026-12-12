"use client";

import { Suspense } from "react";
import { TeamLink as Link, usePagePath } from "@/components/team-link";

type PageTab = { href: string; label: string };

// The pages that share one sidebar item, first tab first: its address is the sidebar item's.
const sections = {
  calendar: [
    { href: "/calendar", label: "Calendar" },
    { href: "/calendar/slots", label: "Time slots" },
  ],
  comments: [
    { href: "/comments", label: "Comments" },
    { href: "/testimonials", label: "Testimonials" },
  ],
  library: [
    { href: "/library", label: "Media" },
    { href: "/library/snippets", label: "Snippets" },
    { href: "/library/feeds", label: "Feeds" },
  ],
} satisfies Record<string, PageTab[]>;

// Links to the pages that share one sidebar item (Calendar and Time slots), as tabs. Each tab is its own
// address, so a link or a mail can open one directly.
export function PageTabs({ section }: { section: keyof typeof sections }) {
  const tabs: PageTab[] = sections[section];
  const label = section[0].toUpperCase() + section.slice(1);
  return (
    <Suspense fallback={<Tabs label={label} tabs={tabs} path="" />}>
      <CurrentTabs label={label} tabs={tabs} />
    </Suspense>
  );
}

function CurrentTabs(props: { label: string; tabs: PageTab[] }) {
  return <Tabs {...props} path={usePagePath()} />;
}

function Tabs({ label, tabs, path }: { label: string; tabs: PageTab[]; path: string }) {
  // The longest matching href wins, so /calendar does not hold /calendar/slots.
  const current = tabs.filter((t) => path === t.href || path.startsWith(`${t.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav aria-label={label} className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-[var(--line)]">
      {tabs.map((t) => {
        const on = t === current;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-2 font-bold focus-visible:-outline-offset-2 ${on ? "border-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
