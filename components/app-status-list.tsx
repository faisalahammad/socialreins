import { appStatus, approvalStates, featureLabels, stateLabels, stateMeanings, type ApprovalState, type AppStatusEntry } from "@/lib/app-status";
import { SITE_URL } from "@/lib/seo";

// The pieces of the public /app-status page (app/app-status/page.tsx), kept apart so a test can render them.

// A badge says its state in words and carries its own mark, so a reader who cannot tell the colours apart, or
// who prints the page in black and white, loses nothing. The colours are the app's tones (app/globals.css .tone),
// which already meet WCAG AA on their own fills: green, amber and red as published, partial and failed, and the
// plain tone for a network that needs no approval.
const marks: Record<ApprovalState, string> = { full: "✓", partial: "◐", none: "✕", "not-needed": "–" };
const tones: Record<ApprovalState, string | undefined> = { full: "published", partial: "partial", none: "failed", "not-needed": undefined };

export function StateBadge({ state }: { state: ApprovalState }) {
  return (
    <span className="badge tone whitespace-nowrap" data-state={state} data-status={tones[state]}>
      <span aria-hidden="true">{marks[state]}</span>
      {stateLabels[state]}
    </span>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "2026-12-09" as "9 December 2026", read from the text so no time zone can move the day.
export function formatDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// The best news first. The sort is stable, so within a state the networks keep the order of lib/app-status.ts.
function ranked(entries: AppStatusEntry[]): AppStatusEntry[] {
  return [...entries].sort((a, b) => approvalStates.indexOf(a.state) - approvalStates.indexOf(b.state));
}

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

// What each badge means, as a short list under the summary.
export function StateLegend() {
  return (
    <dl className="grid gap-2">
      {approvalStates.map((state) => (
        <div key={state} className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <dt>
            <StateBadge state={state} />
          </dt>
          <dd className="min-w-0 flex-1 basis-60 text-ink-soft">{stateMeanings[state]}</dd>
        </div>
      ))}
    </dl>
  );
}

// Every network on one screen: its state and the day it was checked, each name linking to its card below.
export function AppStatusTable() {
  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
      <table className="w-full border-collapse text-left text-[0.95rem] leading-snug">
        <caption className="sr-only">App status of every network</caption>
        <thead>
          <tr>
            <th scope="col" className="px-3 py-3 font-display font-extrabold">
              Network
            </th>
            <th scope="col" className="px-3 py-3 font-display font-extrabold">
              Status
            </th>
            <th scope="col" className="px-3 py-3 font-display font-extrabold">
              Last checked
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked(appStatus).map((e) => (
            <tr key={e.slug}>
              <th scope="row" className="border-t border-r border-ink/10 px-3 py-2.5 text-left align-top font-bold">
                <a href={`#${e.slug}`} className={link}>
                  {e.name}
                </a>
              </th>
              <td className="border-t border-ink/10 px-3 py-2.5 align-top">
                <StateBadge state={e.state} />
              </td>
              <td className="border-t border-ink/10 px-3 py-2.5 align-top text-ink-soft">{formatDay(e.checked)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// One card a network: the badge, a plain explanation, what works and what waits, and the day it was checked.
export function AppStatusCards() {
  return (
    <div className="grid gap-4">
      {ranked(appStatus).map((e) => (
        <section key={e.slug} id={e.slug} data-testid={`app-status-${e.slug}`} data-state={e.state} aria-labelledby={`${e.slug}-heading`} className="card grid scroll-mt-6 gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id={`${e.slug}-heading`} className="font-display text-2xl font-extrabold tracking-tight">
              {e.name}
            </h2>
            <StateBadge state={e.state} />
          </div>
          <p>{e.summary}</p>
          <ul className="grid gap-2.5">
            {e.features.map((f) => (
              <li key={f.name} className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-x-4">
                <span className="flex flex-wrap items-baseline gap-x-2 sm:grid sm:gap-0.5">
                  <span className="font-bold">{f.name}</span>
                  <span className="w-fit rounded border border-ink/30 px-1.5 text-xs leading-5 font-semibold text-ink">{featureLabels[f.state]}</span>
                </span>
                <span className="text-ink-soft">{f.note}</span>
              </li>
            ))}
          </ul>
          <p>
            <span className="font-bold">What we are waiting for: </span>
            {e.waitingFor}
          </p>
          <p className="text-sm text-ink-soft">
            Last checked <time dateTime={e.checked}>{formatDay(e.checked)}</time>
          </p>
        </section>
      ))}
    </div>
  );
}

// The same table for the Cloud docs (/docs/cloud/apps): every network of lib/app-status.ts with the badge that page uses, each
// name linking to its card on /app-status. Nothing is written here: a state or a network added to the data shows up at once.
// `own`: on a self-hosted install (lib/edition.ts) /app-status is not served, so each name goes to the page on socialreins.com.
export function CloudAppStatus({ own = false }: { own?: boolean }) {
  const latest = appStatus.map((e) => e.checked).sort().at(-1);
  return (
    <>
      <div tabIndex={0} role="region" aria-label="Approval status by network" className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full border-collapse text-left text-[0.95rem] leading-snug">
          <caption className="sr-only">Approval status of every network</caption>
          <thead>
            <tr>
              <th scope="col" className="px-3 py-3 font-display font-extrabold">
                Network
              </th>
              <th scope="col" className="px-3 py-3 font-display font-extrabold">
                Approval
              </th>
            </tr>
          </thead>
          <tbody>
            {ranked(appStatus).map((e) => (
              <tr key={e.slug}>
                <th scope="row" className="border-t border-r border-ink/10 px-3 py-2.5 text-left align-top font-bold">
                  <a href={`${own ? SITE_URL : ""}/app-status#${e.slug}`} className={link} {...(own ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    {e.name}
                  </a>
                </th>
                <td className="border-t border-ink/10 px-3 py-2.5 align-top">
                  <StateBadge state={e.state} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {latest && <p className="text-sm text-ink-soft">Last checked {formatDay(latest)}.</p>}
    </>
  );
}
