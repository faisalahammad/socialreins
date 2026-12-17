"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { LogLinkWhere } from "@/components/log-link-help";
import { captchaMessages, useTurnstile } from "@/components/turnstile";
import { cleanName, getProviders, MAX_NAME, requestLink, type LinkResult } from "@/lib/auth";

const failures: Record<Exclude<LinkResult, "sent">, string> = {
  ...captchaMessages,
  invalid: "That email address doesn't look right. Check it and try again.",
  rate_limited: "Too many attempts from this connection. Wait a minute, then try again.",
  timeout: "Sign-in took too long to answer. Try again in a moment.",
  error: "Sign-in couldn't be reached. Try again in a moment.",
};

const linkButton =
  "justify-self-start font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep disabled:cursor-progress disabled:opacity-70";

const noSubscribe = () => () => {};

export const RESEND_AFTER_MS = 60_000;

type Status = LinkResult | "idle" | "sending" | "invalid_name";

// The email step of logging in or signing up, on its own page. Sign-up also asks for a name.
export function EmailLinkForm({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  const [siteKey, setSiteKey] = useState<string | null>();
  // false: the server has no email set up, so the link is in its log (null: an older brain that cannot say).
  const [mail, setMail] = useState<boolean | null>(null);
  const turnstile = useTurnstile(siteKey, "login");
  const [status, setStatus] = useState<Status>("idle");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const doneRef = useRef<HTMLHeadingElement>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  // Keeps ?next= on the way back, for Google or passkey. Empty in the prerendered HTML.
  const query = useSyncExternalStore(noSubscribe, () => window.location.search, () => "");

  useEffect(() => {
    getProviders().then((p) => {
      setSiteKey(p.turnstileSiteKey);
      setMail(p.mail);
    });
  }, []);

  // A mail that has not come after a minute may never: offer to send it again (the route is rate limited).
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (status !== "sent") return;
    doneRef.current?.focus();
    const t = setTimeout(() => setLate(true), RESEND_AFTER_MS);
    return () => clearTimeout(t);
  }, [status]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = signup ? cleanName(name) : null;
    // Commit the empty message first so a repeated identical error is announced again.
    flushSync(() => setStatus("sending"));
    setLate(false);
    if (signup && !cleaned) return setStatus("invalid_name");
    const result = await requestLink(email.trim(), turnstile.token, cleaned);
    turnstile.reset();
    setStatus(result);
  }

  if (status === "sent" && mail === false) {
    return (
      <div className="grid gap-3">
        <h2 ref={doneRef} tabIndex={-1} className="font-display text-2xl font-extrabold tracking-tight">
          Check the server&apos;s log
        </h2>
        <p className="waitlist-done">
          No email is set up on this server, so nothing was sent to {email.trim()}. If {email.trim()} can sign in, the sign-in link is in the server&apos;s
          log. An administrator can find it: <LogLinkWhere /> It works once and expires in 15 minutes.
        </p>
        <button
          type="button"
          className={linkButton}
          onClick={() => {
            flushSync(() => setStatus("idle"));
            firstRef.current?.focus();
          }}
        >
          Use a different email
        </button>
      </div>
    );
  }

  if (status === "sent") {
    return (
      <div className="grid gap-3">
        <h2 ref={doneRef} tabIndex={-1} className="font-display text-2xl font-extrabold tracking-tight">
          Check your email
        </h2>
        <p className="waitlist-done">
          If {email.trim()} can sign in, a link is on its way. It works once and expires in 15 minutes.
          {signup && " If sign-ups are closed for your address, the email says you're on the waitlist instead."}
        </p>
        {/* Always in the page, so a screen reader announces the text when it appears. */}
        <p role="status" className="text-ink-soft">
          {late ? "Didn't get it? Check your spam folder, or go back and send it again." : ""}
        </p>
        <button
          type="button"
          className={linkButton}
          onClick={() => {
            flushSync(() => setStatus("idle"));
            firstRef.current?.focus();
          }}
        >
          {late ? "Go back and send it again" : "Use a different email"}
        </button>
      </div>
    );
  }

  const message =
    status === "invalid_name"
      ? `Enter your name, up to ${MAX_NAME} characters.`
      : status === "idle" || status === "sending"
        ? ""
        : failures[status];
  const sending = status === "sending";
  return (
    <div className="grid gap-6">
      <form onSubmit={onSubmit} className="waitlist max-w-none">
        {signup && (
          <>
            <label htmlFor="login-name">Name</label>
            <input
              ref={firstRef}
              id="login-name"
              name="name"
              type="text"
              required
              maxLength={MAX_NAME}
              autoComplete="name"
              placeholder="Alex R. Rivera"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={status === "invalid_name" || undefined}
              aria-describedby="login-message"
            />
          </>
        )}
        <label htmlFor="login-email">Email</label>
        <input
          ref={signup ? undefined : firstRef}
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={signup ? "you@example.org" : "you@example.com"}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={status === "invalid" || undefined}
          aria-describedby="login-message"
        />
        {turnstile.widget}
        <button type="submit" disabled={sending || turnstile.missing}>
          {sending ? "Sending..." : signup ? "Sign up with a link" : "Login with a link"}
        </button>
        <p id="login-message" role="status" aria-live="polite" className={message ? "waitlist-error" : "waitlist-empty"}>
          {message}
        </p>
      </form>
      <Link href={`${signup ? "/signup" : "/login"}${query}`} className={linkButton}>
        Other ways to {signup ? "sign up" : "log in"}
      </Link>
    </div>
  );
}
