import { serverKey } from "@/lib/wall-address";

// Short links: /l/<code> shares its address with link in bio (/l/<handle>), and proxy.ts tells them
// apart here. Server only. brain makes the codes and counts the clicks; this asks where a code goes and redirects.

// brain's alphabet (core::short): letters and digits without the look-alikes 0, O, o, 1, I, i and l.
const CODE = /^[2-9A-HJ-NP-Za-hjkmnp-z]{7}$/;
// A code is 7 of those with at least one capital. A bio handle is lower case only, so a handle is never a code.
export const isShortCode = (s: string) => CODE.test(s) && /[A-Z]/.test(s);

const ASK_MS = 3_000;
const AGENT_MAX = 512;

// Whether a request is a person's visit that may be counted: a GET that is not a browser or router loading ahead.
export function isVisit(method: string, headers: Headers): boolean {
  if (method !== "GET") return false;
  const ahead = /prefetch|prerender|preview/i;
  if (["purpose", "sec-purpose", "x-purpose", "x-moz"].some((h) => ahead.test(headers.get(h) ?? ""))) return false;
  return !headers.has("next-router-prefetch") && !headers.has("rsc");
}

// Where a code goes: `to` (an http or https address), "gone" (switched off, or its post or team was deleted),
// "none" (brain knows no such link) or "error" (brain did not give an answer to act on).
export type ShortLink = { to: string } | "gone" | "none" | "error";

// Asks brain's public route. `agent` is the visitor's own user agent, sent on only for a visit that may be counted:
// brain counts the click when it gets one and it is a browser's. Nothing about the visitor is kept here.
export async function resolveShortLink(code: string, brain: string, agent: string | null, get: typeof fetch = fetch): Promise<ShortLink> {
  const key = serverKey();
  const headers: Record<string, string> = { ...(key && { "x-web-key": key }), ...(agent && { "x-visitor-user-agent": agent.slice(0, AGENT_MAX) }) };
  try {
    const res = await get(`${brain}/v1/public/short-links/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(ASK_MS), cache: "no-store", headers });
    if (res.status === 404) return "none";
    if (res.status === 410) return "gone";
    if (res.status !== 200) return "error";
    const url = ((await res.json()) as { url?: unknown } | null)?.url;
    const to = typeof url === "string" ? httpAddress(url) : null;
    return to ? { to } : "error";
  } catch {
    return "error";
  }
}

// The address as the browser will read it, or null for anything that is not http or https.
export function httpAddress(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

const words = {
  gone: { status: 410, title: "This link was switched off", text: "It no longer leads anywhere. Ask whoever shared it for a new one." },
  error: { status: 503, title: "This link couldn't be opened", text: "Something went wrong on our side. Try again in a moment." },
} as const;

// The whole page for a link that is gone or could not be read. Plain HTML from proxy.ts, since only a response made
// there can carry its own status (410, 503); the colours are the site's.
export function shortLinkPage(kind: keyof typeof words): { status: number; html: string } {
  const { status, title, text } = words[kind];
  const style =
    "body{margin:0;background:#faf8f6;color:#121212;font:1rem/1.5 system-ui,-apple-system,'Segoe UI',sans-serif}main{max-width:42rem;margin:0 auto;padding:2.5rem 1rem}h1{font-size:1.5rem;line-height:1.25;margin:0 0 1rem}p{margin:0 0 2rem;color:#57534e}a{color:#121212;font-weight:700}a:focus-visible{outline:3px solid #c2330a;outline-offset:3px}";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title}</title><style>${style}</style></head><body><main><h1>${title}</h1><p>${text}</p><a href="/">SocialReins</a></main></body></html>`;
  return { status, html };
}
