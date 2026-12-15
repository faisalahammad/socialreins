import { runtimeServerDsn } from "@/lib/error-tracking-runtime";
import { sentryOptions } from "@/lib/error-tracking";

// Server only: starts, changes or stops Sentry on the web server to match the DSN in force (lib/error-tracking-runtime.ts), at run
// time. The SDK is imported only when there is a DSN, so a server without one never loads it.
let running: string | null = null;

/** The DSN the web server reports to now, or null. */
export const runningDsn = () => running;

/** Brings Sentry in line with the DSN in force: starts it, restarts it for another DSN, or stops it. Never throws. */
export async function syncServerErrorTracking(): Promise<void> {
  try {
    const dsn = await runtimeServerDsn();
    if (dsn === running) return;
    const sentry = await import("@sentry/nextjs");
    // A new DSN replaces the old client; nothing is left reporting to the old one.
    if (running) await sentry.close(2000);
    running = null;
    if (dsn) {
      sentry.init(sentryOptions(dsn, process.env.RAILWAY_GIT_COMMIT_SHA));
      running = dsn;
    }
  } catch {
    // Error tracking must never be what breaks the server.
  }
}

const EVERY_MS = 30_000;
let timer: ReturnType<typeof setInterval> | null = null;

/** At start, and then every EVERY_MS: a DSN saved in the admin panel is followed without a restart. */
export function watchServerErrorTracking(): void {
  if (timer) return;
  void syncServerErrorTracking();
  timer = setInterval(() => void syncServerErrorTracking(), EVERY_MS);
  timer.unref?.();
}

/** Reports a request error from Server Components, route handlers and the proxy, while Sentry is on; loads nothing while it is off. */
export async function reportRequestError(...args: Parameters<typeof import("@sentry/nextjs").captureRequestError>): Promise<void> {
  if (!running) return;
  try {
    const sentry = await import("@sentry/nextjs");
    sentry.captureRequestError(...args);
  } catch {
    // Same: never the cause of another error.
  }
}
