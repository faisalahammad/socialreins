"use client";

import { useEffect, useState } from "react";
import { shortcutKeyProblem, shortcutConflict, shortcutKeyLabel, shortcutSettingsGroups, resolveShortcuts, actionLabel, type ShortcutId } from "@/lib/shortcuts";
import { resetAllShortcuts, resetShortcutKey, setShortcutCapture, setShortcutKey, useShortcutOverrides } from "@/lib/shortcut-store";

// Profile > Keyboard shortcuts: remap the single-key shortcuts or turn one off. The choices stay in this browser, like
// the theme, and the app's own handlers and help read them at once. Keys with Ctrl or Cmd, Enter, Escape, Space and the
// arrows are fixed, as are 1 to 9 for saved views.
export function ShortcutSettings() {
  const overrides = useShortcutOverrides();
  const keys = resolveShortcuts(overrides);
  const [capturing, setCapturing] = useState<ShortcutId | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const changed = Object.keys(overrides).length;

  useEffect(() => {
    if (!capturing) return;
    setShortcutCapture(true);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapturing(null);
        setProblem(null);
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        setShortcutKey(capturing, null);
        setNotice(`${actionLabel(capturing)} is off.`);
        setProblem(null);
        setCapturing(null);
        return;
      }
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) {
        setProblem("Use one key, without Ctrl, Cmd or Alt.");
        return;
      }
      if (e.key.length !== 1) {
        setProblem("Use a single letter or symbol.");
        return;
      }
      const key = e.key.toLowerCase();
      const why = shortcutKeyProblem(key);
      if (why) {
        setProblem(why);
        return;
      }
      const conflict = shortcutConflict(capturing, key, overrides);
      if (conflict) {
        setProblem(`Already used by ${actionLabel(conflict)} on the same pages. Choose another key.`);
        return;
      }
      setShortcutKey(capturing, key);
      setNotice(`${actionLabel(capturing)} is now ${shortcutKeyLabel(key)}.`);
      setProblem(null);
      setCapturing(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      setShortcutCapture(false);
    };
  }, [capturing, overrides]);

  function begin(id: ShortcutId) {
    setCapturing(id);
    setProblem(null);
    setNotice(null);
  }

  return (
    <div className="grid gap-6">
      <p className="text-ink-soft">
        Change the single-key shortcuts here, or turn one off. They are saved in this browser, like the theme. Keys with Ctrl or Cmd,
        and Enter, Escape, Space and the arrow keys, stay fixed. The Go to prefix starts a Go to shortcut, and 1 to 9 pick saved views
        in the Inbox.
      </p>
      {problem && (
        <p role="alert" className="waitlist-error">
          {problem}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm font-bold text-signal-deep">
          {notice}
        </p>
      )}
      {capturing && (
        <p role="status" className="rounded-xl border-2 border-signal-deep bg-paper p-3 text-sm font-bold">
          Press the key for {actionLabel(capturing)}. Backspace turns it off. Escape cancels.
        </p>
      )}
      {shortcutSettingsGroups.map((group) => (
        <section key={group.title} aria-labelledby={`shortcuts-${group.title.replace(/\W+/g, "-").toLowerCase()}`} className="grid gap-2">
          <div className="grid gap-1">
            <h2 id={`shortcuts-${group.title.replace(/\W+/g, "-").toLowerCase()}`} className="font-display text-lg font-extrabold tracking-tight">
              {group.title}
            </h2>
            {group.hint && <p className="hint">{group.hint}</p>}
          </div>
          <ul className="card divide-y divide-ink/10">
            {group.actions.map((id) => {
              const key = keys[id];
              const label = actionLabel(id);
              const custom = Object.prototype.hasOwnProperty.call(overrides, id);
              const busy = capturing === id;
              return (
                <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                  <span className="font-bold">{label}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-label={`Change shortcut for ${label}`}
                      disabled={capturing !== null && !busy}
                      onClick={() => begin(id)}
                    >
                      {busy ? (
                        "Press a key..."
                      ) : key === null ? (
                        "Off"
                      ) : (
                        <>
                          <kbd className="rounded border border-ink/15 bg-canvas px-1.5 py-0.5 font-mono text-xs font-bold">{shortcutKeyLabel(key)}</kbd>
                          <span>Change</span>
                        </>
                      )}
                    </button>
                    {custom && (
                      <>
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          aria-label={`Reset shortcut for ${label} to default`}
                          disabled={capturing !== null}
                          onClick={() => {
                            resetShortcutKey(id);
                            setProblem(null);
                            setNotice(`${label} is back to its default key.`);
                          }}
                        >
                          Reset
                        </button>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={changed === 0 || capturing !== null}
          onClick={() => {
            resetAllShortcuts();
            setProblem(null);
            setNotice("All shortcuts are back to their default keys.");
          }}
        >
          Reset all shortcuts
        </button>
        {changed > 0 && <span className="hint">{changed === 1 ? "1 shortcut changed." : `${changed} shortcuts changed.`}</span>}
      </div>
    </div>
  );
}
