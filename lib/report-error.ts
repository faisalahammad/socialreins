import { browserDsn } from "@/lib/error-tracking-browser";

// Sends an error from the browser to Sentry when one is switched on (a DSN from /config.js). The SDK is loaded only then, so a server
// without a DSN ships none of it to the browser.
export function reportError(error: unknown) {
  if (!browserDsn()) return;
  void import("@sentry/nextjs").then((sentry) => sentry.captureException(error)).catch(() => {});
}
