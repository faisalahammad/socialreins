// A team invitation opened while signed out, kept in this browser until its reader has signed in. Every way in (email link, Google,
// passkey) ends on the current team's home, so the shell takes it from here and goes back to the invitation. It is kept in the browser and
// never put in an address: the token is a secret, and an address reaches logs and analytics.
const KEY = "sr-invitation";
// As long as the invitation itself is good for.
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const isToken = (t: unknown): t is string => typeof t === "string" && /^[\w-]{1,128}$/.test(t);

export function rememberInvitation(token: string, now = Date.now()) {
  if (!isToken(token)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ token, at: now }));
  } catch {
    // No storage (a private window, a full disk): the reader opens the link again, as the page says.
  }
}

export function forgetInvitation() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** The path of the invitation to go back to, once: it is forgotten as it is read. */
export function takeInvitation(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;
    localStorage.removeItem(KEY);
    const kept = JSON.parse(raw) as { token?: unknown; at?: unknown } | null;
    if (!isToken(kept?.token) || typeof kept?.at !== "number" || now - kept.at > MAX_AGE_MS) return null;
    return `/invitations/${kept.token}`;
  } catch {
    return null;
  }
}
