// The command palette of the app's top bar (components/command-palette.tsx): what it lists and which keys open it.
export type Command = {
  id: string;
  group: "Pages" | "Actions" | "Posts" | "Accounts" | "Sets" | "Lists" | "Automations" | "Search";
  label: string;
  // The menu a page sits in, shown before the label ("Team > Members") and matched like it.
  menu?: string;
  href?: string;
  // team, set and theme open the top bar's own menus; pickset makes `value` the picked set; keys opens the keyboard help.
  run?: "team" | "set" | "theme" | "pickset" | "keys";
  value?: string;
  keywords?: string;
  manage?: true;
};

const PLATFORM_NAMES: Record<string, string> = { bluesky: "Bluesky", facebook: "Facebook", instagram: "Instagram", threads: "Threads", x: "X", youtube: "YouTube", tiktok: "TikTok", linkedin: "LinkedIn", pinterest: "Pinterest", mastodon: "Mastodon", telegram: "Telegram" };

// The site's own two pages, beside the sidebar's links to them (components/sidebar-links.tsx): the admin console for a site admin
// (and, inside it, the way back to the app), and the public landing page for everyone.
export function siteCommands(isAdmin: boolean, inAdmin: boolean): Command[] {
  const home: Command = { id: "p-landing", group: "Pages", label: "Home page", href: "/", keywords: "landing website marketing public" };
  if (!isAdmin) return [home];
  return [
    inAdmin
      ? { id: "p-back-to-app", group: "Pages", label: "Back to the app", href: "/home", keywords: "leave exit admin console team" }
      : { id: "p-admin-console", group: "Pages", label: "Admin console", href: "/admin", keywords: "admin panel server site settings" },
    home,
  ];
}

// What the team has, as things to jump to: its accounts (the Accounts page), sets (pick one), lists and automations (their pages).
// Loaded when the palette opens. An account matches by handle, name and network.
export function entityCommands(d: {
  accounts: { id: string; provider: string; handle: string | null; display_name: string | null }[];
  sets: { id: string; name: string; is_default: boolean }[];
  lists: { id: string; number?: number; name: string }[];
  automations: { id: string; number?: number; name: string }[];
}): Command[] {
  const at = (x: { id: string; number?: number }) => String(x.number ?? x.id);
  return [
    ...d.accounts.map((a): Command => {
      const network = PLATFORM_NAMES[a.provider] ?? a.provider;
      const who = a.handle ? (a.handle.startsWith("@") ? a.handle : `@${a.handle}`) : a.display_name || network;
      return { id: `acc-${a.id}`, group: "Accounts", label: `${network} ${who}`, href: "/connections", keywords: `${a.display_name ?? ""} account connected` };
    }),
    ...d.sets.map((s): Command => ({ id: `set-${s.id}`, group: "Sets", label: `Switch to set ${s.name}`, run: "pickset", value: s.is_default ? "" : s.id, keywords: "set filter" })),
    ...d.lists.map((l): Command => ({ id: `list-${l.id}`, group: "Lists", label: l.name, href: `/lists/${at(l)}`, keywords: "list series parts" })),
    ...d.automations.map((a): Command => ({ id: `auto-${a.id}`, group: "Automations", label: a.name, href: `/automations/${at(a)}`, keywords: "automation flow reply" })),
  ];
}

// What typing adds under the matches: a search of each page that has one, kept in its address (?q=).
export function searchRows(typed: string): Command[] {
  const q = encodeURIComponent(typed);
  return [
    { id: "posts", group: "Posts", label: `Search posts for "${typed}"`, href: `/posts?q=${q}` },
    { id: "s-comments", group: "Search", label: `Search comments for "${typed}"`, href: `/comments?q=${q}` },
    { id: "s-inbox", group: "Search", label: `Search the inbox for "${typed}"`, href: `/inbox?q=${q}` },
    { id: "s-contacts", group: "Search", label: `Search contacts for "${typed}"`, href: `/contacts?q=${q}` },
  ];
}

// Every word typed must be in the menu, the label or the keywords, in any order and any case. Nothing typed lists everything.
export function matchCommands(all: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((c) => {
    const text = `${c.menu ?? ""} ${c.label} ${c.keywords ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

type KeyLike = { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; target: EventTarget | null };
// Cmd+K on a Mac and Ctrl+K elsewhere, anywhere. "/" too, but never while typing or inside a dialog or menu,
// and not on the Inbox or the Comments page, where "/" already searches the list (lib/inbox.ts).
export function opensPalette(e: KeyLike, mac: boolean, page: string): boolean {
  if (e.altKey || e.shiftKey) return false;
  if (e.key.toLowerCase() === "k") return mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (e.key !== "/" || e.metaKey || e.ctrlKey) return false;
  if (/^\/(inbox|comments)(\/|$)/.test(page)) return false;
  const el = e.target as (Partial<HTMLElement> & { closest?: (s: string) => unknown }) | null;
  return !(el?.isContentEditable || el?.closest?.("input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable], dialog, [role=menu]"));
}
