// The keys that work on every page of the app, and what the help dialog lists for them. A page adds its own groups
// (components/shortcuts.tsx, useShortcutGroups); the Inbox and Comments keys are in lib/inbox.ts.
//
// Single-key actions are configurable in Profile > Keyboard shortcuts (lib/shortcut-store.ts keeps the overrides in
// this browser). Keys that use Ctrl or Cmd, and Enter, Escape, Space and the arrows, stay fixed.
export type ShortcutRow = { keys: string; what: string };
export type ShortcutGroup = { title: string; rows: ShortcutRow[] };

export const shortcutActions = [
  { id: "go-prefix", group: "Go to", label: "Go to prefix", fallback: "g" },
  { id: "go-home", group: "Go to", label: "Home", fallback: "h" },
  { id: "go-posts", group: "Go to", label: "Posts", fallback: "p" },
  { id: "go-calendar", group: "Go to", label: "Calendar", fallback: "d" },
  { id: "go-lists", group: "Go to", label: "Lists", fallback: "l" },
  { id: "go-library", group: "Go to", label: "Library", fallback: "b" },
  { id: "go-analytics", group: "Go to", label: "Analytics", fallback: "y" },
  { id: "go-inbox", group: "Go to", label: "Inbox", fallback: "i" },
  { id: "go-comments", group: "Go to", label: "Comments", fallback: "c" },
  { id: "go-automations", group: "Go to", label: "Automations", fallback: "u" },
  { id: "go-accounts", group: "Go to", label: "Accounts", fallback: "a" },
  { id: "go-sets", group: "Go to", label: "Sets", fallback: "s" },
  { id: "go-team", group: "Go to", label: "Team", fallback: "t" },
  { id: "new-post", group: "Everywhere", label: "Write a new post", fallback: "n" },
  { id: "help", group: "Everywhere", label: "Open keyboard shortcuts", fallback: "?" },
  { id: "next", group: "Lists, Inbox and Comments", label: "Next item or row", fallback: "j" },
  { id: "previous", group: "Lists, Inbox and Comments", label: "Previous item or row", fallback: "k" },
  { id: "inbox-done", group: "Lists, Inbox and Comments", label: "Mark done and open the next one", fallback: "e" },
  { id: "inbox-undo", group: "Lists, Inbox and Comments", label: "Undo the last Mark done", fallback: "z" },
  { id: "inbox-reply", group: "Lists, Inbox and Comments", label: "Write a reply", fallback: "r" },
  { id: "inbox-assign", group: "Lists, Inbox and Comments", label: "Assign to me", fallback: "a" },
  { id: "inbox-search", group: "Lists, Inbox and Comments", label: "Search the list", fallback: "/" },
  { id: "inbox-previous-inbox", group: "Lists, Inbox and Comments", label: "Previous inbox", fallback: "[" },
  { id: "inbox-next-inbox", group: "Lists, Inbox and Comments", label: "Next inbox", fallback: "]" },
  { id: "inbox-clear", group: "Lists, Inbox and Comments", label: "Clear every filter", fallback: "0" },
  { id: "calendar-today", group: "Calendar", label: "Back to this month", fallback: "t" },
] as const;

export type ShortcutId = (typeof shortcutActions)[number]["id"];
export type ShortcutOverrides = Partial<Record<ShortcutId, string | null>>;
export type ShortcutKeys = Record<ShortcutId, string | null>;

export const defaultShortcuts = Object.fromEntries(shortcutActions.map((a) => [a.id, a.fallback])) as ShortcutKeys;

// The Go to prefix (G by default), then a letter, goes to a page. The letters follow the page names where they can.
export const GO_TO: { id: ShortcutId; key: string; href: string; what: string }[] = [
  { id: "go-home", key: "h", href: "/home", what: "Home" },
  { id: "go-posts", key: "p", href: "/posts", what: "Posts" },
  { id: "go-calendar", key: "d", href: "/calendar", what: "Calendar" },
  { id: "go-lists", key: "l", href: "/lists", what: "Lists" },
  { id: "go-library", key: "b", href: "/library", what: "Library" },
  { id: "go-analytics", key: "y", href: "/analytics", what: "Analytics" },
  { id: "go-inbox", key: "i", href: "/inbox", what: "Inbox" },
  { id: "go-comments", key: "c", href: "/comments", what: "Comments" },
  { id: "go-automations", key: "u", href: "/automations", what: "Automations" },
  { id: "go-accounts", key: "a", href: "/connections", what: "Accounts" },
  { id: "go-sets", key: "s", href: "/sets", what: "Sets" },
  { id: "go-team", key: "t", href: "/team", what: "Team" },
];

export const actionLabel = (id: ShortcutId): string => shortcutActions.find((a) => a.id === id)?.label ?? id;

// A key is one printable character, except digits 1 to 9 pick saved views in the Inbox. The Go to prefix and the
// other keys are compared with each other by shortcutConflict.
export function shortcutKeyProblem(key: string): string | null {
  if (key.length !== 1 || /\s/.test(key) || /[\x00-\x1f]/.test(key)) return "Use one letter or symbol.";
  if (/[1-9]/.test(key)) return "Keys 1 to 9 are kept for saved views.";
  return null;
}

export const normalizeShortcutKey = (key: string) => (key.length === 1 ? key.toLowerCase() : key);

// The effective key for each action: an override replaces the default, and null turns that shortcut off.
export function resolveShortcuts(overrides: ShortcutOverrides = {}): ShortcutKeys {
  const out = { ...defaultShortcuts };
  for (const action of shortcutActions) {
    if (!Object.prototype.hasOwnProperty.call(overrides, action.id)) continue;
    const value = overrides[action.id];
    if (value === null) {
      out[action.id] = null;
      continue;
    }
    if (typeof value !== "string") continue;
    const key = normalizeShortcutKey(value);
    if (!shortcutKeyProblem(key)) out[action.id] = key;
  }
  return out;
}

// How a key is written in the help and the settings: letters upper case, symbols as they are.
export function shortcutKeyLabel(key: string | null): string {
  if (key === null) return "Off";
  return /^[a-z]$/.test(key) ? key.toUpperCase() : key;
}

const GO_IDS = GO_TO.map((g) => g.id);
const PAGE_KEYS: ShortcutId[] = ["new-post", "help"];
const INBOX_KEYS: ShortcutId[] = ["next", "previous", "inbox-done", "inbox-undo", "inbox-reply", "inbox-assign", "inbox-search", "inbox-previous-inbox", "inbox-next-inbox", "inbox-clear"];
// Keys that can be pressed at the same moment must differ. Go to letters follow G, so they only compare with each other.
const CONFLICT_GROUPS: ShortcutId[][] = [
  [...PAGE_KEYS, ...INBOX_KEYS],
  [...PAGE_KEYS, "calendar-today"],
  GO_IDS,
];

const ALL_IDS = shortcutActions.map((a) => a.id);
// The action already using `key` on the same pages, if any, when `id` would take it. The Go to prefix is the first
// key of every Go to sequence, so it has to differ from every other action; any other action also has to differ from it.
export function shortcutConflict(id: ShortcutId, key: string, overrides: ShortcutOverrides = {}): ShortcutId | null {
  const keys = resolveShortcuts({ ...overrides, [id]: key });
  const wanted = normalizeShortcutKey(key);
  const same = (other: ShortcutId) => {
    const used = keys[other];
    return used !== null && normalizeShortcutKey(used) === wanted;
  };
  if (id === "go-prefix") {
    for (const other of ALL_IDS) if (other !== id && same(other)) return other;
    return null;
  }
  if (same("go-prefix")) return "go-prefix";
  for (const group of CONFLICT_GROUPS) {
    if (!group.includes(id)) continue;
    for (const other of group) {
      if (other !== id && same(other)) return other;
    }
  }
  return null;
}

export const shortcutSettingsGroups: { title: string; hint?: string; actions: ShortcutId[] }[] = [
  { title: "Go to a page", hint: "The first shortcut is the prefix; press it, then a page key.", actions: ["go-prefix", ...GO_IDS] },
  { title: "Everywhere", actions: ["new-post", "help"] },
  {
    title: "Lists, Inbox and Comments",
    hint: "These keys work on list pages and in the Inbox and Comments.",
    actions: ["next", "previous", "inbox-done", "inbox-undo", "inbox-reply", "inbox-assign", "inbox-search", "inbox-previous-inbox", "inbox-next-inbox", "inbox-clear"],
  },
  { title: "Calendar", actions: ["calendar-today"] },
];

export function globalGroups(keys: ShortcutKeys = defaultShortcuts): ShortcutGroup[] {
  const prefix = keys["go-prefix"];
  const goRows = prefix === null ? [] : GO_TO.flatMap((g) => {
    const key = keys[g.id];
    return key === null ? [] : [{ keys: `${shortcutKeyLabel(prefix)} then ${shortcutKeyLabel(key)}`, what: g.what }];
  });
  const everywhere: ShortcutRow[] = [
    ...(keys["new-post"] === null ? [] : [{ keys: shortcutKeyLabel(keys["new-post"]), what: "Write a new post" }]),
    { keys: "Ctrl or Cmd + K", what: "Search pages and actions" },
    ...(keys.help === null ? [] : [{ keys: shortcutKeyLabel(keys.help), what: "Show these shortcuts" }]),
    { keys: "Ctrl or Cmd + /", what: "Show these shortcuts, also while typing" },
  ];
  const groups: ShortcutGroup[] = [];
  if (goRows.length) groups.push({ title: "Go to", rows: goRows });
  groups.push({ title: "Everywhere", rows: everywhere });
  return groups;
}

// A key press that is for a box, a menu or a dialog is never a shortcut.
export function typing(target: EventTarget | null): boolean {
  const el = target as (Partial<HTMLElement> & { closest?: (s: string) => unknown }) | null;
  return Boolean(el?.isContentEditable || el?.closest?.("input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable], dialog, [role=menu]"));
}

// Ctrl or Cmd with / opens the help from anywhere, a box included: the plain ? is a letter there.
export const opensHelp = (e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean }) => e.key === "/" && (e.metaKey || e.ctrlKey) && !e.altKey;

// Escape in a box hands the keyboard back: the box loses focus, so G, N and ? are shortcuts again. Not in a dialog or a menu, where
// Escape closes that, and not when the page already used the key (it closed a popover, say): the next Escape then leaves the box.
export function fieldToBlur(e: { key: string; defaultPrevented: boolean; target: EventTarget | null }): HTMLElement | null {
  if (e.key !== "Escape" || e.defaultPrevented) return null;
  const el = e.target as (HTMLElement & { closest?: (s: string) => unknown }) | null;
  if (!el?.closest || el.closest("dialog, [role=menu]")) return null;
  return el.isContentEditable || el.closest("input:not([type=checkbox]):not([type=radio]), textarea, select") ? el : null;
}

type KeyLike = { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; target: EventTarget | null };
// What a key means given whether G was pressed just before: "g" arms the next key, a letter after it picks a page,
// the configured single-key actions act alone. Anything with Ctrl, Cmd or Alt is left to the browser and the page.
export type KeyAct = { type: "arm" } | { type: "go"; href: string } | { type: "help" } | { type: "step"; by: 1 | -1 } | null;
export function actOnKey(e: KeyLike, armed: boolean, keys: ShortcutKeys = defaultShortcuts): KeyAct {
  if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return null;
  const key = e.key.toLowerCase();
  if (armed) {
    const to = GO_TO.find((g) => keys[g.id] !== null && keys[g.id]!.toLowerCase() === key);
    return to ? { type: "go", href: to.href } : null;
  }
  const hits = (id: ShortcutId) => keys[id] !== null && keys[id]!.toLowerCase() === key;
  if (hits("go-prefix")) return { type: "arm" };
  if (hits("new-post")) return { type: "go", href: "/posts/new" };
  if (hits("help")) return { type: "help" };
  if (hits("next")) return { type: "step", by: 1 };
  if (hits("previous")) return { type: "step", by: -1 };
  return null;
}

// What a page with a list of rows adds to the help: the configured next and previous keys walk rows marked data-nav,
// Enter opens the one in focus. ("/" is the palette's.)
export const listGroup = (keys: ShortcutKeys = defaultShortcuts): ShortcutGroup => {
  const next = keys.next;
  const previous = keys.previous;
  const rows: ShortcutRow[] = [];
  if (next !== null && previous !== null) rows.push({ keys: `${shortcutKeyLabel(next)} or ${shortcutKeyLabel(previous)}`, what: "Next or previous row" });
  else if (next !== null) rows.push({ keys: shortcutKeyLabel(next), what: "Next row" });
  else if (previous !== null) rows.push({ keys: shortcutKeyLabel(previous), what: "Previous row" });
  rows.push({ keys: "Enter", what: "Open the row" });
  return { title: "In the list", rows };
};

// The row to move to from the one in focus: the next or previous of `rows`, the first on J and the last on K when none is.
export function nextRow<T>(rows: T[], from: number, by: 1 | -1): T | undefined {
  if (!rows.length) return undefined;
  if (from < 0) return by === 1 ? rows[0] : rows[rows.length - 1];
  return rows[Math.min(rows.length - 1, Math.max(0, from + by))];
}
