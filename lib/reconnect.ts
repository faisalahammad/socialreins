import { attention, connectUrl, metaPickPending, type Connection } from "@/lib/connections";

// The one wording for an account that must be connected again before it can reply. The banner and the reader's hint put it after
// the account's network chip (`<NetworkAccount>: Reconnect to reply`); a refused send that knows no account says "this account".
export const RECONNECT_TO_REPLY = "Reconnect to reply";
export const reconnectToReply = (name: string) => `Reconnect ${name} to reply`;
export const RECONNECT_BANNER = "reconnect-banner";

// Its sign-in ended or was refused, or (Threads, Mastodon) it was connected before replies were asked for.
export const needsReconnectToReply = (c: Connection) => attention(c) === "reconnect" || ((c.provider === "threads" || c.provider === "mastodon") && c.replies_denied === true);

// Brain's connect flow in a popup, then `done` once it is over: brain's callback brought it back to this site, or the person closed it.
// A blocked popup falls back to the full-page flow, which Accounts has always used. A Meta choice (?pick=meta) stays open to be made.
// `inbox` asks X for its inbox scopes as well, for a reconnect from the reply screens.
export function reconnectInPopup(provider: string, done: () => void, inbox = false) {
  const url = connectUrl(provider, inbox);
  const popup = window.open(url, "reconnect", "popup,width=520,height=720");
  if (!popup) return window.location.assign(url);
  const timer = setInterval(() => {
    let back = false;
    try {
      // The platform's own pages are another origin and throw; this site's page reads, so the callback is over.
      const at = new URL(popup.location.href);
      back = !popup.closed && at.origin === window.location.origin && at.pathname !== new URL(url).pathname && at.href !== "about:blank" && !metaPickPending(at.search);
    } catch {
      back = false;
    }
    if (back) popup.close();
    if (back || popup.closed) {
      clearInterval(timer);
      done();
    }
  }, 500);
}
