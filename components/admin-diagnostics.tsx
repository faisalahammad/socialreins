"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Failure } from "@/lib/auth";
import {
  checkStatusText,
  checksSummary,
  fixHref,
  fixLinkText,
  periodText,
  runDiagnostics,
  sendTestMail,
  type Check,
  type CheckStatus,
  type Diagnostics,
  type LoopTick,
} from "@/lib/admin";
import { relativeTime } from "@/lib/inbox";
import { Forbidden } from "@/components/admin";
import { useSession } from "@/components/app-shell";
import { Icon, type IconName } from "@/components/ui";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";

const mailOverrides: Partial<Record<Failure, string>> = {
  mail_not_configured: "Mail is not set up yet, so there is nothing to test. Save a key and an address first.",
  mail_failed: "The mail provider did not take the test email. Check the key and that the address is on the domain you set up with your provider.",
  invalid_email: "That doesn't look like an email address.",
};

// Every state has its own icon and words as well as a colour, so none is told by colour alone.
const badge: Record<CheckStatus, { icon: IconName; tone: string }> = {
  ok: { icon: "check", tone: "bg-ink text-paper" },
  warn: { icon: "warning", tone: "bg-signal-deep text-paper" },
  fail: { icon: "close", tone: "bg-danger text-paper" },
  skipped: { icon: "info", tone: "bg-ink/10 text-ink-soft" },
};

const when = (iso: string) => `${relativeTime(iso)} (${new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })})`;

function Loops({ loops }: { loops: LoopTick[] }) {
  if (loops.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-bold">Show the {loops.length} loops</summary>
      <ul className="mt-2 grid gap-1.5">
        {loops.map((l) => (
          <li key={l.name} data-testid={`loop-${l.name}`} className={`min-w-0 break-words ${l.stale ? "font-bold text-danger" : ""}`}>
            <span className="font-mono">{l.name}</span>, {periodText(l.period_seconds)}:{" "}
            {l.last_tick_at ? `last ran ${when(l.last_tick_at)}` : "has not run yet"}
            {l.stale ? ", stopped" : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

function TestMail() {
  const { user } = useSession();
  const id = useId();
  const [to, setTo] = useState(user.email);
  const test = useAction();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    test.run("test", () => sendTestMail(to), () => `Test email sent to ${to.trim()}. Check that inbox (and the spam folder).`);
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <label htmlFor={id} className="label">
        Send a test email to
      </label>
      <div className="flex flex-wrap gap-2">
        <input id={id} type="email" required value={to} onChange={(e) => setTo(e.target.value)} className="input min-w-0 flex-1 basis-56" autoComplete="email" />
        <button type="submit" className="btn btn-secondary btn-sm" disabled={test.busy !== null}>
          {test.busy === "test" ? "Sending..." : "Send test email"}
        </button>
      </div>
      <Status problem={test.problem} done={test.done} overrides={mailOverrides} />
    </form>
  );
}

function Row({ check, loops }: { check: Check; loops: LoopTick[] }) {
  const href = fixHref(check.fix_link);
  const b = badge[check.status];
  return (
    <li data-testid={`check-${check.id}`} data-status={check.status} className="card grid min-w-0 gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`badge shrink-0 ${b.tone}`}>
          <Icon name={b.icon} className="size-3.5" />
          {checkStatusText[check.status]}
        </span>
        <h2 className="min-w-0 flex-1 font-display text-base font-extrabold tracking-tight">{check.label}</h2>
      </div>
      <p className="min-w-0 break-words">{check.detail}</p>
      {check.fix && (
        <p className="min-w-0 break-words text-ink-soft">
          <strong>What to do:</strong> {check.fix}{" "}
          {href && (
            <Link href={href} className="font-bold underline decoration-signal decoration-2 underline-offset-4">
              {fixLinkText(href)}
            </Link>
          )}
        </p>
      )}
      {check.id === "mail" && check.status === "ok" && <TestMail />}
      {check.id === "scheduler" && <Loops loops={loops} />}
    </li>
  );
}

export function AdminDiagnostics() {
  const [report, setReport] = useState<Diagnostics | null>(null);
  const [problem, setProblem] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    setProblem(null);
    const r = await runDiagnostics(window.location.origin);
    setBusy(false);
    if (isFailure(r)) return setProblem(r);
    setReport(r);
  }

  if (problem === "forbidden") return <Forbidden />;
  return (
    <div className="grid gap-5">
      <p className="card p-4 font-bold">
        Press Run checks to test this server from the inside: the database, the background jobs, email, media storage, the public addresses, whether the internet can
        reach your webhooks, the clock, the version, settings that wait for a restart and the newest backup. Nothing is changed, and no secret is shown.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={run} disabled={busy}>
          {busy ? "Checking..." : report ? "Run checks again" : "Run checks"}
        </button>
        <p role="status" data-testid="diagnostics-summary" className="min-w-0 font-bold">
          {busy ? "Running the checks. This can take up to ten seconds." : report ? checksSummary(report.checks) : ""}
        </p>
      </div>
      {problem && (
        <p role="alert" className="waitlist-error">
          The checks couldn&apos;t run. {problemText(problem)}
        </p>
      )}
      {report && (
        <ul className="grid gap-3">
          {report.checks.map((c) => (
            <Row key={c.id} check={c} loops={report.loops} />
          ))}
        </ul>
      )}
      {report && (
        <p className="hint">
          Checked {new Date(report.checked_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}. The webhook check is a call this server makes to its own
          public address, so a firewall that only blocks other networks is not ruled out. For that, open your API address with /health added from another computer.
        </p>
      )}
    </div>
  );
}
