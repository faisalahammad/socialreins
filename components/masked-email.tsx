"use client";

import { useState } from "react";
import { hasEmail, maskEmail, maskEmailsIn } from "@/lib/mask-email";

export const eye = {
  open: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 14.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Z",
  shut: "M3.5 4.5l17 15M10.3 6a9.6 9.6 0 0 1 1.7-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.8 3.6M6.4 7.7A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1.1M9.9 9.9a2.75 2.75 0 0 0 3.9 3.9",
};

// Which rows of a screen show their address in full: by id, and only for the page `key` names (the filter, search and page of the
// list). Never stored anywhere, so every load starts with all of them masked, and another page, filter or search forgets what was
// shown, so coming back to an earlier page finds it masked again.
export function useReveal(key: string) {
  const [revealed, setRevealed] = useState<{ key: string; ids: ReadonlySet<string> }>({ key, ids: new Set() });
  if (revealed.key !== key) setRevealed({ key, ids: new Set() });
  const isShown = (id: string) => revealed.key === key && revealed.ids.has(id);
  const toggle = (id: string) =>
    setRevealed((r) => {
      const ids = new Set(r.key === key ? r.ids : []);
      if (!ids.delete(id)) ids.add(id);
      return { key, ids };
    });
  return { isShown, toggle };
}

// The masked text with the eye button next to it. Hidden, the full text is not in the page at all: not in its text, in a label, in
// a tooltip or in a link.
function WithEye({ text, masked, shown, onToggle }: { text: string; masked: string; shown: boolean; onToggle: () => void }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="break-all">{shown ? text : masked}</span>
      <button
        type="button"
        aria-label={shown ? "Hide email" : "Show email"}
        aria-pressed={shown}
        onClick={onToggle}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink focus-visible:text-ink max-sm:size-11"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={shown ? eye.shut : eye.open} />
        </svg>
      </button>
    </span>
  );
}

// What a person is called by on a screen that may be recorded: the address masked (`ha***@gm***.com`), with an eye button next to it
// that shows this one address while it is pressed. `shown` lives in the caller (`useReveal`), so it starts hidden on every load.
export function MaskedEmail({ email, shown, onToggle }: { email: string; shown: boolean; onToggle: () => void }) {
  return <WithEye text={email} masked={maskEmail(email)} shown={shown} onToggle={onToggle} />;
}

// A name or a line of free text a person typed, which may be an address too. Text with no address in it is shown as it is, with no
// eye; one with an address has that address masked in place (the rest stays readable) and the same eye as `MaskedEmail`.
export function MaskedText({ text, shown, onToggle }: { text: string; shown: boolean; onToggle: () => void }) {
  if (!hasEmail(text)) return <>{text}</>;
  return <WithEye text={text} masked={maskEmailsIn(text)} shown={shown} onToggle={onToggle} />;
}
