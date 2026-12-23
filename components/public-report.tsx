"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getProviders } from "@/lib/auth";
import { REPORT_REASONS, reportBio, reportWall, type ReportReason, type ReportResult } from "@/lib/page-report";
import { captchaMessages, useTurnstile } from "@/components/turnstile";

// What can be reported this way: a team's wall (/wall/<team>) and a link in bio page (/l/<handle>).
const kinds = {
  wall: { noun: "wall", send: reportWall },
  bio: { noun: "page", send: reportBio },
};

const problems: Record<Exclude<ReportResult, "ok" | "gone">, string> = {
  ...captchaMessages,
  invalid: "Check the reason and the email address.",
  rate_limited: "Too many reports from this connection. Try again later.",
  timeout: "That took too long. Try again in a moment.",
  error: "The report didn't go through. Try again in a moment.",
};

// "Report this wall" or "Report this page": anyone may tell the operators it is phishing, spam or illegal. Brain
// stores the report and mails them, and an admin can take it down. The form is made when it is opened, so a
// visitor who never opens it asks brain for nothing.
export function PublicReport({ kind, target }: { kind: keyof typeof kinds; target: string }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <p role="status" tabIndex={-1} ref={(el) => el?.focus()} className="text-sm outline-none">
        Thank you. We read every report.
      </p>
    );
  return (
    <details className="text-sm text-ink-soft" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-bold text-ink">Report this {kinds[kind].noun}</summary>
      {open && <ReportForm kind={kind} target={target} onSent={() => setSent(true)} />}
    </details>
  );
}

function ReportForm({ kind, target, onSent }: { kind: keyof typeof kinds; target: string; onSent: () => void }) {
  const { noun, send } = kinds[kind];
  const [reason, setReason] = useState<ReportReason>("phishing");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Exclude<ReportResult, "ok"> | "idle" | "sending">("idle");
  const [siteKey, setSiteKey] = useState<string | null>();
  const turnstile = useTurnstile(siteKey, "report");
  useEffect(() => {
    getProviders().then((p) => setSiteKey(p.turnstileSiteKey));
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    const result = await send(target, { reason, email, token: turnstile.token });
    if (result === "ok") return onSent();
    setStatus(result);
    turnstile.reset();
  }

  const failed = status !== "idle" && status !== "sending";
  return (
    <form onSubmit={onSubmit} className="waitlist mt-3">
      <label htmlFor="report-reason">What is wrong with it?</label>
      <select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
        {REPORT_REASONS.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
      <label htmlFor="report-email">Email for an answer (optional)</label>
      <input id="report-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
      {turnstile.widget}
      <button type="submit" disabled={status === "sending" || siteKey === undefined || turnstile.missing}>
        {status === "sending" ? "Sending..." : "Send the report"}
      </button>
      <p role="status" aria-live="polite" className={failed ? "waitlist-error" : "waitlist-empty"}>
        {failed ? (status === "gone" ? `This ${noun} is not available any more.` : problems[status]) : ""}
      </p>
    </form>
  );
}
