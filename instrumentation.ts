import { reportRequestError } from "@/lib/error-tracking-server";

export async function register() {
  // Server errors go to Sentry only with a DSN: saved in the admin panel (or, for SocialReins Cloud's existing deployment, the legacy
  // SENTRY_DSN). It is read at run time and followed while the server runs, and the SDK is not loaded without one.
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("@/lib/error-tracking-server")).watchServerErrorTracking();
}

// Errors from Server Components, route handlers and the proxy; a no-op while Sentry is off.
export const onRequestError = reportRequestError;
