"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ShortcutsDialog } from "@/components/shortcuts-dialog";
import { useTeamRouter } from "@/components/team-link";
import { actOnKey, defaultShortcuts, fieldToBlur, globalGroups, listGroup, nextRow, opensHelp, resolveShortcuts, type ShortcutGroup, type ShortcutKeys } from "@/lib/shortcuts";
import { shortcutCaptureActive, useShortcutOverrides } from "@/lib/shortcut-store";

type Shortcuts = { show: () => void; set: (key: string, groups: ShortcutGroup[] | null) => void; keys: ShortcutKeys };
const none: Shortcuts = { show: () => {}, set: () => {}, keys: defaultShortcuts };
const ShortcutsContext = createContext<Shortcuts>(none);

// One keyboard help for the whole app: the keyboard button in the top bar and the ? key open it on every page. It lists
// what the page registered (useShortcutGroups), then the keys that work everywhere. The Go to prefix, then a letter, goes to a page,
// N writes a new post. It listens before the page does, so a page's own letters (the Inbox's A) never fire after a G.
export function ShortcutsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<Record<string, ShortcutGroup[]>>({});
  const overrides = useShortcutOverrides();
  const keys = useMemo(() => resolveShortcuts(overrides), [overrides]);
  const router = useTeamRouter();
  const go = useRef(router.push);
  useEffect(() => {
    go.current = router.push;
  });
  const api = useMemo<Shortcuts>(
    () => ({
      show: () => setOpen(true),
      keys,
      set: (key, groups) =>
        setPage((p) => {
          if (!groups) return Object.fromEntries(Object.entries(p).filter(([k]) => k !== key));
          return { ...p, [key]: groups };
        }),
    }),
    [keys],
  );
  useEffect(() => {
    let armed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const disarm = () => {
      armed = false;
      clearTimeout(timer);
    };
    const onKey = (e: KeyboardEvent) => {
      if (shortcutCaptureActive() || e.repeat || document.querySelector("dialog[open]")) return;
      if (opensHelp(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        setOpen(true);
        return;
      }
      let act = actOnKey(e, armed, keys);
      // J and K are the page's own where it has no rows marked data-nav (the Inbox walks its own).
      const rows = act?.type === "step" ? visible("[data-nav]") : [];
      if (act?.type === "step" && !rows.length) act = null;
      if (!act) {
        // Any other key ends a G that was not followed by a page letter, but Shift and the like do not.
        if (armed && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) disarm();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (act.type === "arm") {
        armed = true;
        clearTimeout(timer);
        timer = setTimeout(disarm, 1500);
        return;
      }
      disarm();
      if (act.type === "help") setOpen(true);
      else if (act.type === "step") {
        const at = rows.findIndex((r) => r === document.activeElement || r.contains(document.activeElement));
        const to = nextRow(rows, at, act.by);
        to?.focus();
        to?.scrollIntoView({ block: "nearest" });
      } else go.current(act.href);
    };
    // After the page has had the key (bubbling, not capturing): Escape in a box gives the keyboard back.
    const onEscape = (e: KeyboardEvent) => fieldToBlur(e)?.blur();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keydown", onEscape);
      clearTimeout(timer);
    };
  }, [keys]);
  const groups = [...Object.values(page).flat(), ...globalGroups(keys)];
  return (
    <ShortcutsContext.Provider value={api}>
      {children}
      {open && <ShortcutsDialog groups={groups} onClose={() => setOpen(false)} />}
    </ShortcutsContext.Provider>
  );
}

// The elements a page marks for the keys, the ones on screen, in the order they are drawn.
const visible = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => el.getClientRects().length > 0 && !el.closest("[inert]"));

// A page with rows marked data-nav (the link that opens each one): J and K walk them, Enter opens.
export function useListKeys() {
  const { keys } = useShortcuts();
  useShortcutGroups("list", [listGroup(keys)]);
}

export const useShortcuts = () => useContext(ShortcutsContext);

// A page's own keys, shown above the keys that work everywhere while the page is on screen. `key` names the page's entry.
export function useShortcutGroups(key: string, groups: ShortcutGroup[]) {
  const { set } = useShortcuts();
  // The content, not the array, decides: a page may build the list on each render.
  const content = JSON.stringify(groups);
  useEffect(() => {
    set(key, JSON.parse(content) as ShortcutGroup[]);
    return () => set(key, null);
  }, [set, key, content]);
}
