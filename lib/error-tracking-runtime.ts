import { brainUrl } from "@/lib/brain-url";
import { brainErrorTracking, pickDsn, type BrainErrorTracking } from "@/lib/error-tracking";

// Server only. The DSN is not baked into the build: an admin saves it in the panel, brain keeps it, and this reads it back at run
// time, so one published image serves a server that reports to Sentry and one that does not. What each side uses:
//   saved in the admin panel  >  the web server's SENTRY_DSN (an undocumented legacy fallback, kept so SocialReins Cloud's existing
//   deployment keeps reporting without a production save; the browser follows it through /config.js, so no build-time
//   NEXT_PUBLIC_SENTRY_DSN is needed)  >  off.
// The answer is kept for FRESH_MS and refreshed in the background, so a page never waits on brain for it, and an unreachable brain
// leaves the last answer in place (or off, before there was one).
const FRESH_MS = 30_000;
const RETRY_MS = 5_000;
const WAIT_MS = 2_000;

let known: { at: number; value: BrainErrorTracking } | null = null;
let reading: Promise<void> | null = null;

async function read(): Promise<void> {
  try {
    const res = await fetch(`${brainUrl()}/auth/providers`, { cache: "no-store", signal: AbortSignal.timeout(WAIT_MS) });
    if (!res.ok) throw new Error(String(res.status));
    known = { at: Date.now(), value: brainErrorTracking(await res.json()) };
  } catch {
    // Keep what was known (a restarting brain must not turn error tracking off); try again soon.
    known = { at: Date.now() - FRESH_MS + RETRY_MS, value: known?.value ?? null };
  }
}

/** What brain says about error tracking, from memory when it is recent. Never throws. */
export async function brainSaysErrorTracking(): Promise<BrainErrorTracking> {
  // Not at build time: there is no brain to ask, and a build must not wait on one.
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  if (!known) {
    reading ??= read().finally(() => (reading = null));
    await reading;
  } else if (Date.now() - known.at >= FRESH_MS && !reading) {
    reading = read().finally(() => (reading = null));
  }
  return known?.value ?? null;
}

/** The DSN the web server's own errors go to, or null (off): the one saved in the panel, else the legacy SENTRY_DSN. */
export async function runtimeServerDsn(): Promise<string | null> {
  return pickDsn(process.env.SENTRY_DSN, await brainSaysErrorTracking());
}

/** The DSN the browser reports to, or null (off): handed to it in /config.js, and its origin is the CSP's connect-src. With nothing saved
 *  it is the server's own SENTRY_DSN (legacy fallback for SocialReins Cloud), so the browser needs no build-time value. */
export async function runtimeBrowserDsn(): Promise<string | null> {
  return pickDsn(process.env.SENTRY_DSN, await brainSaysErrorTracking());
}

/** For tests: forget what brain said. */
export function forgetErrorTracking() {
  known = null;
  reading = null;
}
