"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef } from "react";
import { Icon } from "@/components/ui";
import type { ShortcutGroup } from "@/lib/shortcuts";

// "G then P" (the chosen prefix, then a page key), "J or K", "Ctrl or Cmd + K" as keycaps with the joining words between them as plain text, so the row still
// reads (and is read aloud) as it is written. The Command key is shown as its symbol on a Mac and as Ctrl elsewhere.
function Keys({ keys, mac }: { keys: string; mac: boolean }) {
  const text = keys.replace("Ctrl or Cmd", mac ? "⌘" : "Ctrl");
  const parts = text.split(/( then | or | to | \+ )/);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="px-1 text-xs text-ink-soft">
            {p}
          </span>
        ) : (
          <kbd key={i} className="inline-block min-w-6 rounded-md border border-ink/15 bg-canvas px-1.5 py-0.5 text-center font-mono text-xs font-bold shadow-[0_1px_0_var(--line)]">
            {p}
          </kbd>
        ),
      )}
    </>
  );
}

const slug = (title: string) => `shortcuts-${title.toLowerCase().replace(/\W+/g, "-")}`;

// The keys of the page and of the whole app, in a native modal dialog: ? or the Keyboard button in the top bar opens it,
// Escape closes it, and closing puts the focus back where it was. The page's own keys come first, then the keys that work
// everywhere, then Go to, which is the longest and sits across the bottom in columns so the whole help fits one screen. A
// shortcut never runs while typing, so nothing here listens for keys of its own.
export function ShortcutsDialog({ groups, onClose }: { groups: ShortcutGroup[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  useEffect(() => {
    const dialog = ref.current;
    // Where the focus was when the help was asked for: taken before showModal moves it into the dialog,
    // and given back on close, whether Escape, the Close button or a click closed it.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal?.();
    // The dialog itself holds the focus, not its Close button: nothing lights up as if it were the point of the help,
    // and Tab still reaches Close.
    dialog?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  const goTo = groups.find((g) => g.title === "Go to");
  const rest = groups.filter((g) => g !== goTo);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby="shortcuts-title"
      onClose={onClose}
      // A click on the veil closes it, as it does in a menu.
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="shortcuts app-root m-auto max-h-[calc(100dvh-2rem)] w-[min(50rem,calc(100vw-2rem))] overscroll-contain overflow-y-auto rounded-2xl bg-paper p-0 text-ink shadow-2xl outline-none backdrop:bg-ink/40"
    >
      <div className="grid gap-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="shortcuts-title" className="font-display text-2xl font-extrabold tracking-tight">
              Keyboard shortcuts
            </h2>
            <p className="text-sm text-ink-soft">Press the Go to prefix, then a letter, to jump to a page. Change the prefix and keys in Profile. Shortcuts wait while you type in a box.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/profile/shortcuts" onClick={onClose} className="text-sm font-bold underline decoration-2 underline-offset-4 hover:text-signal-deep">
              Change shortcuts
            </Link>
            <button type="button" className="icon-btn shrink-0" aria-label="Close" onClick={() => ref.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
        </div>
        {rest.length > 0 && (
          <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
            {rest.map((group) => (
              <section key={group.title} aria-labelledby={slug(group.title)} className="grid content-start gap-2">
                <h3 id={slug(group.title)} className="text-xs font-bold tracking-wide text-ink-soft uppercase">
                  {group.title}
                </h3>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
                  {group.rows.map((row) => (
                    <Fragment key={row.keys}>
                      <dt className="whitespace-nowrap">
                        <Keys keys={row.keys} mac={mac} />
                      </dt>
                      <dd className="text-ink-soft">{row.what}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
        {goTo && (
          <section aria-labelledby={slug(goTo.title)} className="grid gap-2 border-t border-ink/10 pt-4">
            <h3 id={slug(goTo.title)} className="text-xs font-bold tracking-wide text-ink-soft uppercase">
              {goTo.title}
            </h3>
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-6 gap-y-2 text-sm">
              {goTo.rows.map((row) => (
                <div key={row.keys} className="flex items-center gap-3">
                  <dt className="whitespace-nowrap">
                    <Keys keys={row.keys} mac={mac} />
                  </dt>
                  <dd className="text-ink-soft">{row.what}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </dialog>
  );
}
