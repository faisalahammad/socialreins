import { dsnOf } from "@/lib/error-tracking";

declare global {
  interface Window {
    // Handed to the browser by /config.js at request time: the DSN to report to, or null while error tracking is off.
    __SENTRY_DSN?: string | null;
  }
}

/** The DSN the browser reports to, or null (off). Only /config.js says (the admin panel's, else the server's own legacy SENTRY_DSN):
 *  it runs before any app code, and nothing is baked into the build. */
export function browserDsn(): string | null {
  return dsnOf(typeof window === "undefined" ? undefined : window.__SENTRY_DSN);
}
