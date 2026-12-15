"use client";

import { useEffect, useRef, useState } from "react";
import { eye } from "@/components/masked-email";
import { shortenId } from "@/lib/mask-secret";

// Two boxes for the admin settings pages, for what must not sit on a screen in full.
//
// SecretField: a secret that may already be saved (or set in the server's own settings). brain never sends the secret, only its own
// mask (`••••••••ab12`; for an SMTP address, `smtps://user:••••@host:465`), which is shown here in a read-only box with a Replace
// button. There is no way to show the secret: Replace opens an empty box, and a save that leaves it empty keeps what is stored.
// `value` is null while the box is shut, and the text typed (empty at first) while it is open, so the page that owns it sends a
// secret only when something was typed. With nothing saved there is nothing to mask, so the box is open from the start.
export function SecretField({
  id,
  label,
  masked,
  value,
  onChange,
  required,
  placeholder,
  describedBy,
  invalid,
}: {
  id: string;
  label: string;
  masked: string | null;
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
  placeholder?: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  const open = !masked || value !== null;
  const box = useRef<HTMLInputElement>(null);
  // Replace was pressed: the person is about to paste, so the cursor is already in the box.
  useEffect(() => {
    if (open && masked) box.current?.focus();
  }, [open, masked]);
  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          readOnly
          type="text"
          data-testid="secret-mask"
          autoComplete="off"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          aria-describedby={describedBy}
          className="field min-w-0 flex-1 font-mono text-sm"
          value={masked}
        />
        <button type="button" className="btn btn-secondary btn-sm" aria-label={`Replace ${label}`} onClick={() => onChange("")}>
          Replace
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        id={id}
        type="password"
        required={required}
        autoComplete="new-password"
        autoCapitalize="none"
        spellCheck={false}
        ref={box}
        className="field min-w-0 flex-1 font-mono text-sm"
        placeholder={masked ? "Paste the new value, or Cancel to keep the saved one" : placeholder}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
      {masked && (
        <button type="button" className="btn btn-secondary btn-sm" aria-label={`Keep the saved ${label}`} onClick={() => onChange(null)}>
          Cancel
        </button>
      )}
    </div>
  );
}

// An identifier that may be shown but looks like a key (a Sentry DSN, a Stripe price ID, a client ID, a Turnstile site key, a storage
// address with an account ID in it): saved, it is shown shortened in a read-only box (`0123…cdef`) with an eye that shows it in full
// and lets it be edited, and the eye hides it again. Never stored anywhere, so every load starts shortened. Short text (a name, a
// region) and anything not yet saved is an ordinary box.
export function KeyLikeField({
  id,
  label,
  saved,
  value,
  onChange,
  required,
  placeholder,
  describedBy,
  invalid,
  mono = true,
}: {
  id: string;
  label: string;
  // What is saved now: the box is shortened only while it still holds exactly this.
  saved: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  describedBy?: string;
  invalid?: boolean;
  mono?: boolean;
}) {
  const [shown, setShown] = useState(false);
  // A new saved value (after a Save) starts shortened again.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setShown(false);
  }
  const short = shortenId(saved);
  const hideable = saved !== "" && short !== saved;
  const hidden = hideable && !shown && value === saved;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        id={id}
        type="text"
        required={required}
        readOnly={hidden}
        data-testid={hidden ? "short-id" : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className={`field min-w-0 flex-1 ${mono ? "font-mono text-sm" : ""}`}
        placeholder={placeholder}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        value={hidden ? short : value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hideable && (
        <button
          type="button"
          aria-label={shown ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={shown}
          onClick={() => setShown((s) => !s)}
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink focus-visible:text-ink max-sm:size-11"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={shown ? eye.shut : eye.open} />
          </svg>
        </button>
      )}
    </div>
  );
}
