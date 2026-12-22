"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useTeamRouter } from "@/components/team-link";
import { store, useCharges, useSession, type NavItem } from "@/components/app-shell";
import { manages } from "@/lib/teams";
import { Icon } from "@/components/ui";
import { entityCommands, matchCommands, opensPalette, searchRows, siteCommands, type Command } from "@/lib/palette";
import { useShortcuts } from "@/components/shortcuts";
import { listAutomations } from "@/lib/automations";
import { listConnections } from "@/lib/connections";
import { listLists } from "@/lib/lists";
import { listSets } from "@/lib/sets";
import { splitTeamPath } from "@/lib/team-path";
import { menuCommands } from "@/lib/team-menus";
import type {} from "@/lib/status";

const never = () => () => {};
// The status page /config.js handed over (lib/status.ts), or null. Null on the server, so hydration matches.
export const useStatusUrl = () => useSyncExternalStore(never, () => window.__STATUS_URL ?? null, () => null);
const account: Command[] = [
  { id: "p-profile", group: "Pages", label: "Profile", href: "/profile", keywords: "account name" },
  { id: "p-security", group: "Pages", label: "Sign-in and security", href: "/security", keywords: "password passkeys" },
  { id: "p-billing", group: "Pages", label: "Plans", href: "/billing", keywords: "billing upgrade" },
];
// manage: owners and admins only, like the menu pages these open (lib/team-menus.ts, whose pages the palette lists as "Team > Members").
const teamPages: Command[] = [
  { id: "p-testimonials", group: "Pages", label: "Testimonials", href: "/testimonials", keywords: "quotes wall reviews customers" },
];
const actions: Command[] = [
  { id: "a-post", group: "Actions", label: "New post", href: "/posts/new", keywords: "write compose create" },
  { id: "a-connect", group: "Actions", label: "Connect account", href: "/connections", keywords: "add network" },
  { id: "a-member", group: "Actions", label: "Add member", href: "/team/members?add=1", keywords: "invite", manage: true },
  { id: "a-team", group: "Actions", label: "Switch team", run: "team" },
  { id: "a-set", group: "Actions", label: "Switch set", run: "set" },
  { id: "a-theme", group: "Actions", label: "Toggle theme", run: "theme", keywords: "dark light" },
  { id: "a-keys", group: "Actions", label: "Keyboard shortcuts", run: "keys", keywords: "keyboard keys hotkeys help" },
];

// Search in the top bar: a button, Cmd+K or Ctrl+K, or "/" opens a native modal dialog that lists every page and a
// few actions. Type to filter, the arrow keys and Enter to go, Escape to close (the dialog's own).
// Posts are searched by the Posts page's own filter (/posts?q=), so nothing new is asked of brain.
export function CommandPalette({ pages, admin }: { pages: NavItem[]; admin: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useTeamRouter();
  const { show: showShortcuts } = useShortcuts();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  // The box and the list are in the page only while the dialog is open: the Inbox leaves Escape alone while any
  // listbox is in the page (components/inbox.tsx), so a closed one must not be there.
  const [shown, setShown] = useState(false);
  // The team's accounts, sets, lists and automations, read each time the palette opens (a few small reads, and the list shows
  // them as they arrive); nothing until then, and none in the admin console, which has no team.
  const [things, setThings] = useState<Command[]>([]);
  // False on the server, so hydration matches.
  const mac = useSyncExternalStore(never, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);

  const { user } = useSession();
  const team = user.current_team;
  const manager = manages(team.role);
  const charges = useCharges();
  const all: Command[] = [
    ...pages.filter((p) => !p.href.includes("#")).map((p): Command => ({ id: `p-${p.href}`, group: "Pages", label: p.label, href: p.href, keywords: p.keywords })),
    // Plans is a page of the Team menu, so the team's own list has it; the admin console has no team menus.
    ...(admin ? account : account.filter((c) => c.id !== "p-billing")).filter((c) => charges || c.id !== "p-billing"),
    ...siteCommands(user.is_admin === true, admin),
    ...(admin ? [] : [...menuCommands(team.role, charges), ...teamPages, ...actions].filter((c) => !c.manage || manager)),
  ];
  const typed = query.trim();
  // Nothing typed lists the pages and actions only; what the team has (accounts, sets, lists, automations) shows once you type.
  if (typed && !admin) all.push(...things);
  const found = [
    ...matchCommands(all, query),
    ...(typed && !admin ? searchRows(typed) : []),
  ];
  const picked = Math.min(at, found.length - 1);

  function open() {
    if (dialog.current?.open) return;
    // Rendered before the dialog opens, so the box is there to take the focus.
    flushSync(() => {
      setQuery("");
      setAt(0);
      setShown(true);
    });
    dialog.current?.showModal();
    if (!admin) loadThings();
  }
  // Each read that fails is left out; the others still show.
  function loadThings() {
    const ok = <T,>(r: T[] | string): T[] => (Array.isArray(r) ? r : []);
    Promise.all([listConnections(), listSets(), listLists(), listAutomations()]).then(([accounts, sets, lists, automations]) =>
      setThings(entityCommands({ accounts: ok(accounts), sets: ok(sets), lists: ok(lists), automations: ok(automations) })),
    );
  }
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!opensPalette(e, mac, splitTeamPath(location.pathname)[1])) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mac]);

  function go(c: Command) {
    dialog.current?.close();
    if (c.href) return router.push(c.href);
    if (c.run === "theme") return store("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    if (c.run === "keys") return showShortcuts();
    if (c.run === "pickset") return store(`current-set:${team.id}`, c.value ?? "");
    // The team and the set have their menus in the top bar: open the one asked for. The set picker is hidden on
    // pages no set filters, so there the Sets page opens instead.
    const button = document.querySelector<HTMLElement>(`header button[popovertarget=${c.run}-menu]`);
    if (button?.offsetParent) button.click();
    else router.push(c.run === "set" ? "/sets" : "/team");
  }
  function onKeyDown(e: KeyboardEvent) {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && found.length) {
      e.preventDefault();
      const next = (picked + step + found.length) % found.length;
      setAt(next);
      document.getElementById(`palette-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && found[picked]) {
      e.preventDefault();
      go(found[picked]);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        title="Search"
        className="flex h-8 items-center gap-2 rounded-md px-2 text-ink-soft hover:bg-ink/[0.045] hover:text-ink max-md:size-11 max-md:justify-center md:w-48 md:justify-between md:border md:border-[var(--line)] md:bg-paper md:px-2.5 lg:w-64"
        onClick={open}
      >
        <span className="flex items-center gap-2">
          <Icon name="search" className="size-4" />
          {/* The text is the field's name, so the name read out holds what is on screen; a phone has the icon only. */}
          <span className="max-md:sr-only md:text-sm">Search</span>
        </span>
        <kbd className="hidden rounded border border-[var(--line)] px-1 font-sans text-[0.6875rem] font-medium text-[var(--faint)] md:inline">
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search"
        // A click on the backdrop lands on the dialog itself.
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        // The close event is queued after the dialog closes, and a key press can open the dialog again before it is delivered
        // (Escape, then Cmd+K): that stale event must not empty the box of the dialog that is open now.
        onClose={() => !dialog.current?.open && setShown(false)}
        className="app-root mx-auto mt-[12vh] mb-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl bg-paper p-0 text-sm text-ink shadow-2xl backdrop:bg-ink/40"
      >
        {shown && (
          <>
            <div className="flex items-center gap-2 border-b border-[var(--line)] px-3">
              <Icon name="search" className="size-4 text-[var(--faint)]" />
              <input
                role="combobox"
                aria-label="Search pages, accounts, lists and more"
                aria-expanded="true"
                aria-controls="palette-list"
                aria-activedescendant={found.length ? `palette-${picked}` : undefined}
                aria-autocomplete="list"
                autoComplete="off"
                placeholder="Search pages, accounts, lists and more"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setAt(0);
                }}
                onKeyDown={onKeyDown}
                className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--faint)]"
              />
              <kbd aria-hidden="true" className="rounded border border-[var(--line)] px-1 font-sans text-[0.6875rem] text-[var(--faint)]">Esc</kbd>
            </div>
            <ul id="palette-list" role="listbox" aria-label="Results" className="max-h-[min(22rem,60dvh)] overflow-y-auto overscroll-contain p-1.5">
              {found.map((c, i) => (
                <li
                  key={c.id}
                  id={`palette-${i}`}
                  role="option"
                  aria-selected={i === picked}
                  className={`flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 ${i === picked ? "bg-ink/[0.07]" : ""}`}
                  onPointerMove={() => i !== picked && setAt(i)}
                  onClick={() => go(c)}
                >
                  <span className="min-w-0 truncate">
                    {c.menu && <span className="text-[var(--faint)]">{c.menu} &gt; </span>}
                    {c.label}
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-xs text-[var(--faint)]">{c.group}</span>
                </li>
              ))}
            </ul>
            {!found.length && <p className="px-4 pb-4 text-ink-soft">Nothing matches.</p>}
          </>
        )}
      </dialog>
    </>
  );
}
