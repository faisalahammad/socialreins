"use client";

import { maskEmail } from "@/lib/mask-email";

const eye = {
  open: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 14.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Z",
  shut: "M3.5 4.5l17 15M10.3 6a9.6 9.6 0 0 1 1.7-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.8 3.6M6.4 7.7A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1.1M9.9 9.9a2.75 2.75 0 0 0 3.9 3.9",
};

// What a person is called by on a screen that may be recorded: the address masked (`ha***@gm***.com`), with an eye button next to it
// that shows this one address while it is pressed. Hidden, the full address is not in the page at all: not in its text, in a
// label, in a tooltip or in a link. `shown` lives in the caller and is never stored, so it starts hidden on every load.
export function MaskedEmail({ email, shown, onToggle }: { email: string; shown: boolean; onToggle: () => void }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="break-all">{shown ? email : maskEmail(email)}</span>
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
