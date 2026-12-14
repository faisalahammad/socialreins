"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export type MenuAction = { label: string; onSelect: () => void; disabled?: boolean };

// A button that opens a menu of actions, for a table row. The panel is `position: fixed`, so the table's own sideways scroll never
// clips it. Keyboard: Enter, Space or ArrowDown on the button opens it on the first item (ArrowUp on the last); the arrows, Home
// and End move; Enter or Space picks; Escape closes and puts the focus back on the button; Tab closes, and so does a click
// elsewhere. A scroll or a resize moves the panel along with its button. Choosing an item closes the menu first and returns the
// focus to the button, so what the item does (a confirmation, say) may move it on from there.
// `label` names the button and the menu for a screen reader and starts with the visible text, so the row is told apart.
export function ActionsMenu({ id, label, text = "Actions", actions }: { id: string; label: string; text?: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  // Which item gets the focus when the menu opens: the first, or the last after ArrowUp.
  const [start, setStart] = useState<"first" | "last">("first");
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const close = (focus = false) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };

  // Under the button, right edges aligned; above it when the room below is too small. Measured once the panel exists.
  const place = () => {
    if (!button.current || !menu.current) return;
    const b = button.current.getBoundingClientRect();
    const m = menu.current.getBoundingClientRect();
    const left = Math.max(8, Math.min(b.right - m.width, window.innerWidth - m.width - 8));
    const below = b.bottom + 4;
    menu.current.style.left = `${left}px`;
    menu.current.style.top = `${below + m.height > window.innerHeight - 8 ? Math.max(8, b.top - m.height - 4) : below}px`;
  };
  useLayoutEffect(() => {
    if (open) place();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = items();
    (start === "last" ? list[list.length - 1] : list[0])?.focus({ preventScroll: true });
    const away = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    // Capture: a scroll of the table's own wrapper does not bubble.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
    // Only when it opens: `items` reads the DOM, `start` is read then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onButtonKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    setStart(e.key === "ArrowUp" ? "last" : "first");
    setOpen(true);
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at < 0 ? list.length - 1 : at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") close();
  }

  return (
    <div ref={root} className="inline-block">
      <button
        ref={button}
        id={id}
        type="button"
        className="btn btn-secondary btn-sm"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onKeyDown={onButtonKey}
        onClick={() => {
          setStart("first");
          setOpen((o) => !o);
        }}
      >
        {text}
        <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className="fixed z-30 grid min-w-44 gap-0.5 rounded-xl border border-[var(--line)] bg-paper p-1.5 text-sm shadow-lg"
        >
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={a.disabled || undefined}
              className="rounded-lg px-3 py-2 text-left font-bold hover:bg-ink/5 focus:bg-ink/5 focus:outline-none aria-disabled:cursor-progress aria-disabled:opacity-60 max-sm:min-h-11"
              onClick={() => {
                if (a.disabled) return;
                close(true);
                a.onSelect();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
