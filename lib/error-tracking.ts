// Error tracking with Sentry, off until a DSN is set in the admin panel (brain hands it to the web server and the browser at run time,
// lib/error-tracking-runtime.ts). SENTRY_DSN on the web server is an undocumented legacy fallback for SocialReins Cloud's existing
// deployment, and the browser follows it through /config.js.
// What leaves: the error, its stack, the release (the commit), the environment and the route. What never leaves: request
// bodies, cookies, headers, the person, query strings (a search term or a token can sit in one), a token or private
// capability in the path, breadcrumbs, traces, replays.
// Types only from the SDK, so the proxy and the unit tests use this without pulling it in.

import type { ErrorEvent } from "@sentry/nextjs";

// A server on this machine may be plain http (a local Sentry-compatible server); anything else must be https, because a page
// served over https may not send to an http address.
const local = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The DSN when it is a usable https address (http only for this machine), else null (unset, empty or malformed means error tracking stays off). */
export function dsnOf(value: string | undefined | null): string | null {
  const v = value?.trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    const scheme = u.protocol === "https:" || (u.protocol === "http:" && local.has(u.hostname));
    // The project id (the last path segment) is a number, as in brain's check.
    return scheme && u.username && /\/\d+\/?$/.test(u.pathname) ? v : null;
  } catch {
    return null;
  }
}

/** What brain says about error tracking (`error_tracking` in GET /auth/providers): the DSN in force there, and whether an admin saved it
 *  in the panel (not just the server's own environment). Null while it is off. */
export type BrainErrorTracking = { dsn: string; saved: boolean } | null;

/** The DSN this side reports to: the one saved in the admin panel wins, else this side's own environment, else none (off). */
export function pickDsn(own: string | undefined | null, brain: BrainErrorTracking | undefined): string | null {
  if (brain?.saved) {
    const saved = dsnOf(brain.dsn);
    if (saved) return saved;
  }
  return dsnOf(own);
}

/** Reads brain's answer defensively: anything but a usable DSN is "off". */
export function brainErrorTracking(body: unknown): BrainErrorTracking {
  const raw = (body as { error_tracking?: { dsn?: unknown; saved?: unknown } | null } | null)?.error_tracking;
  const dsn = typeof raw?.dsn === "string" ? dsnOf(raw.dsn) : null;
  return dsn ? { dsn, saved: raw?.saved === true } : null;
}

/** The origin the browser sends events to, for the CSP's connect-src; null with no DSN. */
export function ingestOrigin(dsn: string | undefined | null): string | null {
  const v = dsnOf(dsn);
  return v ? new URL(v).origin : null;
}

/** Paths whose next segment is a secret or a private capability, with what a log may call it instead. */
const secretPaths = [
  ["/auth/magic/", "/auth/magic/{token}"],
  ["/v1/invitations/", "/v1/invitations/{token}"],
  ["/review-login/", "/review-login/{token}"],
  ["/v1/public/review/", "/v1/public/review/{token}"],
  ["/v1/public/pages/", "/v1/public/pages/{code}"],
  ["/mcp/", "/mcp/{token}"],
  ["/media/", "/media/{name}"],
  ["/r/", "/r/{token}"],
  ["/invitations/", "/invitations/{token}"],
  ["/p/", "/p/{code}"],
] as const;

/** A path with any token or private capability replaced, so a log or error report keeps the route but not its secret. */
export function redactPath(pathname: string): string {
  const proxy = pathname.startsWith("/brain-proxy/") ? "/brain-proxy" : "";
  const path = proxy ? pathname.slice(proxy.length) : pathname;
  for (const [secret, safe] of secretPaths) {
    if (path.startsWith(secret)) return `${proxy}${safe}`;
  }
  return pathname;
}

/** An address without its query and fragment, and without a token or private capability in its path. */
export function plainUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${redactPath(u.pathname)}`;
  } catch {
    return redactPath(url.split(/[?#]/)[0] ?? "");
  }
}

/** Takes everything about the request and the person off an event; keeps only the plain address. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const url = event.request?.url;
  // The server SDK also puts the raw path and query here (captureRequestError).
  const nextjs = event.contexts?.nextjs;
  const path = nextjs?.request_path;
  return {
    ...event,
    ...(nextjs && {
      contexts: { ...event.contexts, nextjs: { ...nextjs, request_path: typeof path === "string" ? plainUrl(path) : undefined } },
    }),
    request: url ? { url: plainUrl(url) } : undefined,
    user: undefined,
    server_name: undefined,
    breadcrumbs: undefined,
  };
}

// What is not worth a report: a tab that kept an old build across a deploy (the error page offers a reload), a browser
// that went offline, the browser's own harmless loop notice, and a scanner posting a broken form to a page (Next answers
// it with a 500 from the body parser, nothing of ours failed).
export const ignoredErrors = [
  /ChunkLoadError/,
  /Loading chunk [\w-]+ failed/,
  /Failed to fetch dynamically imported module/,
  /Failed to load chunk/,
  /Failed to fetch/,
  /NetworkError when attempting to fetch/,
  /Load failed/,
  /ResizeObserver loop/,
  /Non-Error promise rejection captured/,
  /Failed to parse body as FormData/,
];

/** The options both sides share. `release` is the commit Railway built; `dsn` is already checked by dsnOf. */
export function sentryOptions(dsn: string, release: string | undefined) {
  return {
    dsn,
    release: release || undefined,
    environment: process.env.RAILWAY_ENVIRONMENT || "local",
    sendDefaultPii: false,
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    ignoreErrors: ignoredErrors,
    beforeSend: scrubEvent,
    beforeBreadcrumb: () => null,
  };
}
