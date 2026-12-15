"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LogLinkWhere } from "@/components/log-link-help";
import { getMe, getProviders, sendMeLink, setReauth, signInWithPasskey } from "@/lib/auth";

// What the person is confirming for, by the call brain refused ("PATCH /v1/team/slug").
const reasons: [RegExp, string][] = [
  [/^PATCH \/v1\/team\/slug$/, "change the team address"],
  [/^DELETE \/v1\/team$/, "delete the team"],
  [/^PATCH \/v1\/team\/members\//, "change this person's role"],
  [/^DELETE \/v1\/team\/members\//, "remove this person"],
  [/^POST \/v1\/team\/invitations$/, "invite an admin"],
  [/^POST \/v1\/api-tokens$/, "create the token"],
  [/^PUT \/v1\/team\/webhook$/, "save the webhook"],
  [/^PUT \/v1\/team\/ai-key$/, "save the AI key"],
  // The admin console (brain's /v1/admin/*): every save there needs a fresh sign-in.
  [/^PUT \/v1\/admin\/server-settings$/, "save this setting"],
  [/^DELETE \/v1\/admin\/server-settings\//, "remove this setting"],
  [/^PUT \/v1\/admin\/settings\/apps\//, "save this social app"],
  [/^DELETE \/v1\/admin\/settings\/apps\//, "remove this social app"],
  [/^PUT \/v1\/admin\/settings\/signup$/, "change who can sign up"],
  [/^POST \/v1\/admin\/admins$/, "add an admin"],
  [/^DELETE \/v1\/admin\/admins\//, "remove an admin"],
  [/^(PUT|DELETE) \/v1\/admin\/teams\/[^/]+\/plan$/, "give this team a plan"],
  [/^PUT \/v1\/admin\/teams\/[^/]+\/storage-budget$/, "change this team's storage budget"],
  [/^\w+ \/v1\/admin\//, "make this admin change"],
  [/^POST \/v1\/team\/billing\//, "open billing"],
  [/^DELETE \/v1\/social-sets\//, "delete the set"],
  [/^DELETE \/v1\/connections\//, "disconnect the account"],
  [/\/auth\/passkeys/, "change your passkeys"],
  [/\/v1\/account/, "delete your account"],
];
const reason = (call: string) => reasons.find(([re]) => re.test(call))?.[1] ?? "continue";

type Step = "idle" | "passkey" | "sending" | "sent" | "continuing";

// The one step-up dialog: brain refused a call until the sign-in is fresh (403 reauth_required). The person confirms with a
// passkey or an emailed link, both of which start a new session, and the same call is sent again, so nothing is filled in twice.
// brain still decides: a call it refuses again leaves the dialog open.
function ReauthDialog<R>({ call, retry, done }: { call: string; retry: () => Promise<R>; done: (r: R) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [step, setStep] = useState<Step>("idle");
  const [note, setNote] = useState<string | null>(null);
  const [sends, setSends] = useState(0);
  // false: no email is set up on this server, so the link is written to its log. null: not known (an older brain).
  const [mail, setMail] = useState<boolean | null>(null);
  useEffect(() => {
    getProviders().then((p) => setMail(p.mail));
  }, []);
  const finished = useRef(false);
  const running = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    // After another dialog (Change address), this takes its place: one card on screen, not two stacked.
    const under = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].filter((d) => d !== dialog);
    under.forEach((d) => (d.style.visibility = "hidden"));
    dialog?.showModal();
    return () => under.forEach((d) => (d.style.visibility = ""));
  }, []);

  function finish(r: R) {
    if (finished.current) return;
    finished.current = true;
    ref.current?.close();
    done(r);
  }

  // The same call again, now that the sign-in should be fresh. `waiting`: the email link is the way in use.
  async function proceed(waiting: boolean) {
    if (running.current) return;
    if (window.location.pathname !== address) return ref.current?.close();
    running.current = true;
    setStep("continuing");
    const r = await retry();
    running.current = false;
    if (r !== "reauth_required") return finish(r);
    setStep(waiting ? "sent" : "idle");
    setNote(
      waiting
        ? "Not confirmed in this browser yet. Open the link from the email in this browser, then come back to this tab."
        : "That did not confirm it. Try again, or use the other way.",
    );
  }

  async function passkey() {
    setStep("passkey");
    setNote(null);
    const before = await getMe();
    const r = await signInWithPasskey();
    if (r !== "ok") {
      setStep("idle");
      return setNote(
        r === "cancelled"
          ? "The passkey check was cancelled."
          : r === "rate_limited"
            ? "Too many attempts. Wait a minute, then try again."
            : "The passkey check did not work. Try again, or use an emailed link.",
      );
    }
    const after = await getMe();
    // A passkey of another account signs that account in: reload so the page shows it, and send nothing for it.
    // Unknown (a lookup failed) counts as another account.
    const same = typeof before === "object" && typeof after === "object" && before.user.id === after.user.id;
    if (!same) return window.location.reload();
    proceed(false);
  }

  async function email() {
    setStep("sending");
    setNote(null);
    const r = await sendMeLink();
    if (r !== "ok") {
      setStep(sends ? "sent" : "idle");
      return setNote(r === "rate_limited" ? "Too many emails. Wait a minute, then try again." : "The email could not be sent. Try again, or use a passkey.");
    }
    setSends((n) => n + 1);
    setStep("sent");
  }

  // The page under the dialog is inert, so only Back and Forward can leave it: then the dialog closes and the call is
  // dropped, since what it was asked for is no longer on screen. `proceed` checks the address too, for a move that fired no event.
  const [address] = useState(() => window.location.pathname);
  useEffect(() => {
    const left = () => ref.current?.close();
    window.addEventListener("popstate", left);
    return () => window.removeEventListener("popstate", left);
  }, []);

  // Back on this tab after opening the link: carry on without another click.
  useEffect(() => {
    if (step !== "sent") return;
    const back = () => document.visibilityState === "visible" && proceed(true);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- proceed reads only refs and setters
  }, [step]);

  const busy = step === "passkey" || step === "sending" || step === "continuing";
  const emailed = step === "sent" || (step !== "idle" && sends > 0);
  const inLog = mail === false;
  // The link was made and is in the log, so the passkey, which needs no mail, goes first.
  const passkeyButton = (
    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={passkey}>
      Use passkey
    </button>
  );
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      // Closing while the call is on its way would lose its answer.
      onCancel={(e) => step === "continuing" && e.preventDefault()}
      onClose={() => finish("reauth_required" as R)}
      onClick={(e) => e.target === e.currentTarget && step !== "continuing" && e.currentTarget.close()}
      className="app-root m-auto w-[min(28rem,calc(100vw-1rem))] rounded-2xl bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/40"
    >
      <div className="grid grid-cols-1 gap-4 p-5">
        <h2 id={id} className="font-display text-lg font-extrabold tracking-tight">
          Confirm it&apos;s you
        </h2>
        <p>Confirm it&apos;s you to {reason(call)}. This needs a sign-in from the last 10 minutes.</p>
        {inLog && (
          <p role="note">
            No email is set up on this server, so a sign-in link is not emailed: it is in the server&apos;s log. <LogLinkWhere />
          </p>
        )}
        {emailed ? (
          <p role="status" className="waitlist-done">
            {inLog
              ? `${sends > 1 ? "Another" : "The"} sign-in link is in the server's log, not in your inbox. `
              : sends > 1
                ? "We emailed you another link. "
                : "We emailed you a sign-in link. "}
            Open it in this browser, then come back to this tab. It carries on by itself.
          </p>
        ) : null}
        {step === "continuing" && <p role="status">Confirmed. Carrying on...</p>}
        {note && step !== "continuing" && (
          <p role="alert" className="waitlist-error">
            {note}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {emailed ? (
            <>
              {inLog && passkeyButton}
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => proceed(true)}>
                {step === "continuing" ? "Checking..." : "I opened the link"}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={email}>
                {step === "sending" ? "Sending..." : inLog ? "Make another link" : "Send again"}
              </button>
              {!inLog && passkeyButton}
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={passkey}>
                {step === "passkey" ? "Waiting for your passkey..." : "Use passkey"}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={email}>
                {step === "sending" ? "Sending..." : inLog ? "Get a link from the log" : "Email me a link"}
              </button>
            </>
          )}
          <button type="button" className="btn btn-quiet btn-sm" disabled={step === "continuing"} onClick={() => ref.current?.close()}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}

let open: Promise<unknown> | null = null;

// Asks the person to confirm it is them, then answers with what `retry` (the refused call, again) gave.
// Cancelled: "reauth_required", as if nothing had been asked. `call` is "METHOD /path", for the reason shown.
export async function confirmIdentity<R>(call: string, retry: () => Promise<R>): Promise<R> {
  if (typeof document === "undefined") return "reauth_required" as R;
  // Two calls refused at once share one confirmation.
  if (open) {
    await open;
    return retry();
  }
  const asked = new Promise<R>((resolve) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    root.render(
      <ReauthDialog
        call={call}
        retry={retry}
        done={(r) => {
          root.unmount();
          host.remove();
          resolve(r);
        }}
      />,
    );
  });
  open = asked;
  try {
    return await asked;
  } finally {
    open = null;
  }
}

// Every call to brain (lib/auth.ts `api`, and the passkey calls) goes through this once it is loaded.
setReauth(confirmIdentity);
