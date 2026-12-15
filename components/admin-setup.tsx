"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getServerSettings, listAdmins, listSocialApps } from "@/lib/admin";
import { isFailure } from "@/components/team-ui";
import { readSkipped, setupLeft, setupSteps, writeSkipped, type SetupStep } from "@/lib/setup";

const browserStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

// The steps are read once and shared by the banner and the checklist; a page that changes a setting calls `setupChanged` so the
// next read is fresh. A failed read shows nothing: this is a nudge, never a blocker.
let cache: Promise<SetupStep[] | null> | null = null;
const listeners = new Set<() => void>();

function load(): Promise<SetupStep[] | null> {
  cache ??= Promise.all([listAdmins(), listSocialApps(), getServerSettings()]).then(([admins, apps, settings]) =>
    isFailure(admins) || isFailure(apps) || isFailure(settings) ? null : setupSteps(admins, apps, settings, readSkipped(browserStorage())),
  );
  return cache;
}

// An optional step the admin does not want: marked skipped on this browser, and shown as skipped from then on.
export function skipSetupStep(id: string) {
  writeSkipped(browserStorage(), id);
  setupChanged();
}

export function setupChanged() {
  cache = null;
  listeners.forEach((f) => f());
}

function useSteps(): SetupStep[] | null {
  const [steps, setSteps] = useState<SetupStep[] | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => load().then((s) => live && setSteps(s));
    read();
    listeners.add(read);
    return () => {
      live = false;
      listeners.delete(read);
    };
  }, []);
  return steps;
}

// On every app page, for a site admin, while a required step is not done.
export function SetupBanner() {
  const steps = useSteps();
  const left = steps ? setupLeft(steps) : [];
  if (!steps || left.length === 0) return null;
  return (
    <p role="note" className="card mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 p-4" data-testid="setup-banner">
      <span className="font-bold">
        Your server is not fully set up yet: {left.length} {left.length === 1 ? "step" : "steps"} left.
      </span>
      <Link href="/admin" className="font-bold underline decoration-2 underline-offset-4">
        Set up your server
      </Link>
    </p>
  );
}

// On the admin home: every step, done or not, each with the page that does it.
export function SetupChecklist() {
  const steps = useSteps();
  if (!steps) return null;
  const left = setupLeft(steps);
  return (
    <section aria-labelledby="setup-title" className="card grid gap-3 p-5" data-testid="setup-checklist">
      <h2 id="setup-title" className="font-display text-lg font-extrabold tracking-tight">
        Set up your server
      </h2>
      <p className="text-ink-soft">
        {left.length === 0 ? "Everything this server needs is set up." : "A few things to set up before your team can use this server fully."}
      </p>
      <ol className="grid gap-3">
        {steps.map((s) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-ink/10 pt-3 first:border-0 first:pt-0">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-bold">
                {s.title}
                <span className={`badge ${s.done || s.skippable ? "bg-ink/10 text-ink" : "bg-signal-deep text-paper"}`}>
                  {s.done ? "Done" : s.skipped ? "Skipped" : s.skippable ? "Optional" : "Needs setup"}
                </span>
              </p>
              <p className="text-sm text-ink-soft">{s.text}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {s.skippable && !s.done && !s.skipped && (
                <button type="button" className="btn btn-secondary btn-sm" aria-label={`Skip: ${s.title}`} onClick={() => skipSetupStep(s.id)}>
                  Skip
                </button>
              )}
              <Link href={s.href} className="btn btn-secondary btn-sm" aria-label={`${s.done || s.skipped ? "Open" : "Set up"}: ${s.title}`}>
                {s.done || s.skipped ? "Open" : "Set up"}
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
