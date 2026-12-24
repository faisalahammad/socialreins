"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getOverview, getServerSettings, getSetupState, getSignupSettings, hideConfigWarning, listAdmins, listSocialApps, saveSetupState, type ConfigWarningList, type Overview } from "@/lib/admin";
import { isFailure } from "@/components/team-ui";
import { forgetSkipped, mergeSkipped, readSkipped, setupLeft, setupSteps, type SetupStep } from "@/lib/setup";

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
let overviewCache: ReturnType<typeof getOverview> | null = null;
const listeners = new Set<() => void>();

// The overview is read once for the checklist and the warnings above it.
const overviewOnce = () => (overviewCache ??= getOverview());

// The server's list of skipped steps, the same for every admin and browser. What an older version of this page kept in this browser is added
// to it once, then dropped, so nobody is asked about a step they already skipped. A list brain will not take now stays in the browser and is tried again at the next load.
async function readSkippedSteps(): Promise<string[]> {
  const state = await getSetupState();
  if (isFailure(state)) return [];
  const legacy = readSkipped(browserStorage());
  const merged = mergeSkipped(state.skipped, legacy);
  if (merged.length > state.skipped.length) {
    const saved = await saveSetupState(merged);
    if (isFailure(saved)) return merged;
    forgetSkipped(browserStorage());
    return saved.skipped;
  }
  forgetSkipped(browserStorage());
  return state.skipped;
}

// Asked only when it can change the answer: a server with an app saved already has its network step done, so it never reads the
// overview. A failed read leaves the fact out, so the checklist never nags on a guess.
async function load(): Promise<SetupStep[] | null> {
  const [admins, apps, settings, signup, skips] = await Promise.all([listAdmins(), listSocialApps(), getServerSettings(), getSignupSettings(), readSkippedSteps()]);
  if (isFailure(admins) || isFailure(apps) || isFailure(settings)) return null;
  const overview = apps.some((a) => a.configured) ? null : await overviewOnce();
  return setupSteps(admins, apps, settings, skips, {
    accounts: overview && !isFailure(overview) ? overview.accounts.total : null,
    signup: isFailure(signup) ? null : signup,
  });
}

function cached(): Promise<SetupStep[] | null> {
  cache ??= load();
  return cache;
}

// Saves a change to the server's list as it is now: another admin may have changed it since this page read it. False when the list could
// not be read or brain would not take it, and then nothing changed.
// One at a time, so two quick presses do not both start from the same list.
let saving: Promise<unknown> = Promise.resolve();
function saveSkipped(change: (now: string[]) => string[]): Promise<boolean> {
  const next = saving.then(() => saveNow(change));
  saving = next.catch(() => undefined);
  return next;
}
async function saveNow(change: (now: string[]) => string[]): Promise<boolean> {
  const now = await getSetupState();
  if (isFailure(now)) return false;
  if (isFailure(await saveSetupState(change(now.skipped)))) return false;
  setupChanged();
  return true;
}

// A step the admin does not want or need: marked skipped for the whole server, and shown as skipped from then on, on every page.
export const skipSetupStep = (id: string) => saveSkipped((now) => mergeSkipped(now, [id]));

// Takes a skip back, so a step chosen by mistake counts again.
export const unskipSetupStep = (id: string) => saveSkipped((now) => now.filter((x) => x !== id));

export function setupChanged() {
  cache = null;
  overviewCache = null;
  listeners.forEach((f) => f());
}

function useSteps(): SetupStep[] | null {
  const [steps, setSteps] = useState<SetupStep[] | null>(null);
  useEffect(() => {
    let live = true;
    const refresh = () => cached().then((s) => live && setSteps(s));
    refresh();
    listeners.add(refresh);
    return () => {
      live = false;
      listeners.delete(refresh);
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
  const [unsaved, setUnsaved] = useState(false);
  if (!steps) return null;
  // A skip or an undo brain would not take: nothing changed, and the admin is told.
  const change = async (run: Promise<boolean>) => setUnsaved(!(await run));
  const left = setupLeft(steps);
  return (
    <section aria-labelledby="setup-title" className="card grid gap-3 p-5" data-testid="setup-checklist">
      <h2 id="setup-title" className="font-display text-lg font-extrabold tracking-tight">
        Set up your server
      </h2>
      <p className="text-ink-soft">
        {left.length === 0 ? "Everything this server needs is set up." : "A few things to set up before your team can use this server fully."}
      </p>
      {unsaved && (
        <p role="alert" className="waitlist-error">
          That could not be saved. Try again in a moment.
        </p>
      )}
      <ol className="grid gap-3">
        {steps.map((s) => (
          <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-ink/10 pt-3 first:border-0 first:pt-0">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-bold">
                {s.title}
                <span className={`badge ${s.done || s.skipped || (s.skippable && !s.required) ? "bg-ink/10 text-ink" : "bg-signal-deep text-paper"}`}>
                  {s.done ? "Done" : s.skipped ? "Skipped" : s.skippable && !s.required ? "Optional" : "Needs setup"}
                </span>
              </p>
              <p className="text-sm text-ink-soft">
                {s.text}
                {s.guide && (
                  <>
                    {" "}
                    <Link href={s.guide} className="font-bold underline underline-offset-4">
                      Read the Network apps guide
                    </Link>
                    .
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {s.skippable && !s.done && !s.skipped && (
                <button type="button" className="btn btn-secondary btn-sm" aria-label={`Skip: ${s.title}`} title={s.skipLabel ? "Skips this step for everyone who runs this server" : undefined} onClick={() => change(skipSetupStep(s.id))}>
                  {s.skipLabel ?? "Skip"}
                </button>
              )}
              {s.skippable && !s.done && s.skipped && (
                <button type="button" className="btn btn-secondary btn-sm" aria-label={`Undo skip: ${s.title}`} onClick={() => change(unskipSetupStep(s.id))}>
                  Undo
                </button>
              )}
              <Link href={s.href} className="btn btn-secondary btn-sm" aria-label={`${s.action ?? (s.done || s.skipped ? "Open" : "Set up")}: ${s.title}`}>
                {s.action ?? (s.done || s.skipped ? "Open" : "Set up")}
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// After a hide or an undo the shared read shows the new lists too, so the notice opened again in this session does not bring a warning back.
function keepOverviewLists(lists: ConfigWarningList) {
  overviewCache = overviewOnce().then((o) => (isFailure(o) ? o : { ...o, ...lists }));
}

// One boot warning as the notice lists it. `id` is null for an older brain that sends only the lines: those cannot be hidden.
type Line = { id: string | null; text: string; hidden: boolean };
const linesOf = (o: Overview): Line[] => o.config_warning_items ?? (o.config_warnings ?? []).map((text) => ({ id: null, text, hidden: false }));

// At the top of the admin home: what brain found wrong in the settings it started with (it writes the same lines to its log at boot).
// A warning that is right for this server (billing switched off on purpose, a review link still needed) is hidden with "Got it, hide this"
// for every admin; it is listed under "hidden warnings" with an Undo, never counted, and comes back by itself if brain words it differently.
// Nothing when there is none, or when the overview cannot be read.
export function ConfigWarnings() {
  const [lines, setLines] = useState<Line[]>([]);
  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => {
    let live = true;
    overviewOnce().then((o) => live && setLines(isFailure(o) ? [] : linesOf(o)));
    return () => {
      live = false;
    };
  }, []);
  // Hide or bring back one warning. Brain answers with the lists as they are now, which the page and the shared read both take over.
  const hide = async (id: string, hidden: boolean) => {
    const saved = await hideConfigWarning(id, hidden);
    setUnsaved(isFailure(saved));
    if (isFailure(saved)) return;
    keepOverviewLists(saved);
    setLines(saved.config_warning_items.map((i) => ({ id: i.id, text: i.text, hidden: i.hidden })));
  };
  const shown = lines.filter((l) => !l.hidden);
  const hidden = lines.filter((l) => l.hidden);
  if (lines.length === 0) return null;
  return (
    <div className="grid gap-3">
      {unsaved && (
        <p role="alert" className="waitlist-error">
          That could not be saved. Try again in a moment.
        </p>
      )}
      {shown.length > 0 && (
        <section role="note" aria-labelledby="config-warnings-title" className="config-warnings grid gap-2 p-4" data-testid="config-warnings">
          <h2 id="config-warnings-title" className="font-bold">
            {shown.length === 1 ? "One setting on this server looks wrong" : `${shown.length} settings on this server look wrong`}
          </h2>
          <ul className="grid gap-2 text-sm">
            {shown.map((l, n) => (
              <li key={l.id ?? l.text} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <span id={`config-warning-${n}`} className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
                  {l.text}
                </span>
                {l.id && (
                  <button type="button" className="btn btn-secondary btn-sm" aria-describedby={`config-warning-${n}`} onClick={() => hide(l.id!, true)}>
                    Got it, hide this
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-sm">
            These come from the server&apos;s <code>.env</code> or its host, not from this console. For the address and proxy ones, the install guide has{" "}
            <Link href="/docs/self-hosted#domain" className="font-bold underline underline-offset-4">
              how to put it on a domain
            </Link>
            .
          </p>
        </section>
      )}
      {hidden.length > 0 && (
        <details className="text-sm" data-testid="hidden-config-warnings">
          <summary className="cursor-pointer font-bold text-ink-soft">{hidden.length === 1 ? "1 hidden warning" : `${hidden.length} hidden warnings`}</summary>
          <ul className="mt-2 grid gap-2">
            {hidden.map((l, n) => (
              <li key={l.id ?? l.text} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-t border-ink/10 pt-2 first:border-0 first:pt-0">
                <span id={`hidden-config-warning-${n}`} className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere] text-ink-soft">
                  {l.text}
                </span>
                {l.id && (
                  <button type="button" className="btn btn-secondary btn-sm" aria-describedby={`hidden-config-warning-${n}`} onClick={() => hide(l.id!, false)}>
                    Undo
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
