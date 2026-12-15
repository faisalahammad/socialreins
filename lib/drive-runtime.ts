import { brainUrl } from "@/lib/brain-url";

// Server only. Whether this brain offers Google Drive for media (`drive` in GET /auth/providers: the Google app, the Picker key and the
// project number are set). The proxy lets Google's Picker load on a team's pages only then, so a server without Drive keeps the
// plain policy. Kept for FRESH_MS and refreshed in the background, so a page never waits on brain for it; an unreachable brain leaves the
// last answer in place (or off, before there was one).
const FRESH_MS = 30_000;
const RETRY_MS = 5_000;
const WAIT_MS = 2_000;

let known: { at: number; on: boolean } | null = null;
let reading: Promise<void> | null = null;

async function read(): Promise<void> {
  try {
    const res = await fetch(`${brainUrl()}/auth/providers`, { cache: "no-store", signal: AbortSignal.timeout(WAIT_MS) });
    if (!res.ok) throw new Error(String(res.status));
    const body: unknown = await res.json();
    known = { at: Date.now(), on: typeof body === "object" && body !== null && (body as { drive?: unknown }).drive === true };
  } catch {
    known = { at: Date.now() - FRESH_MS + RETRY_MS, on: known?.on ?? false };
  }
}

/** Whether brain offers Google Drive, from memory when it is recent. Never throws. */
export async function brainOffersDrive(): Promise<boolean> {
  // Not at build time: there is no brain to ask, and a build must not wait on one.
  if (process.env.NEXT_PHASE === "phase-production-build") return false;
  if (!known) {
    reading ??= read().finally(() => (reading = null));
    await reading;
  } else if (Date.now() - known.at >= FRESH_MS && !reading) {
    reading = read().finally(() => (reading = null));
  }
  return known?.on ?? false;
}

/** For tests: forget what brain said. */
export function forgetDrive() {
  known = null;
  reading = null;
}
