import { dsnOf } from "@/lib/error-tracking";

declare global {
  interface Window {
    // Handed to the browser by /config.js at request time: the DSN to report to, or null while error tracking is off.
    __SENTRY_DSN?: string | null;
  }
}

/** The DSN the browser reports to, or null (off). /config.js says (the admin panel's, else the server's own); the build's
 *  NEXT_PUBLIC_SENTRY_DSN is only the answer before that script has run. */
export function browserDsn(): string | null {
  const handed = typeof window === "undefined" ? undefined : window.__SENTRY_DSN;
  return dsnOf(handed === undefined ? process.env.NEXT_PUBLIC_SENTRY_DSN : handed);
}
