// One address for web and brain. Sign-in needs both on one registrable domain, and platforms such as Railway give each service its
// own address under a public suffix, which is a different site for every service. With BRAIN_PROXY_URL set (brain's private
// address), web forwards brain's paths itself, so BRAIN_URL can be web's own address and nothing else has to be set up.
// Unset, none of this runs: two addresses on one domain work as before.

/** Whole families of paths that are brain's, under one first segment. */
export const BRAIN_PREFIXES = ["/v1", "/auth", "/mcp", "/connect", "/webhooks", "/media", "/pictures", "/review-login", "/oauth/clients"] as const;

/** Single paths that are brain's. `/oauth/authorize` is web's own page (its POST is sent on in proxy.ts), and `/connections` is a team page (only `/connections/<network>/redirect` is brain's). */
export const BRAIN_EXACT = ["/openapi.json", "/oauth/register", "/oauth/token", "/connections/:network/redirect", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"] as const;

/** Where the forwarding route lives (app/brain-proxy). */
export const PROXY_PREFIX = "/brain-proxy";

/** The rewrites for next.config.ts: each brain path to the forwarding route. */
export const brainRewrites = (): { source: string; destination: string }[] => [
  ...BRAIN_PREFIXES.map((path) => ({ source: `${path}/:rest*`, destination: `${PROXY_PREFIX}${path}/:rest*` })),
  ...BRAIN_EXACT.map((path) => ({ source: path, destination: `${PROXY_PREFIX}${path}` })),
];

// `proxy.ts` sends this one through by method instead of a rewrite, since its GET is web's own page.
const ROUTE_ONLY = ["/oauth/authorize"] as const;
const ROUTE_EXACT = [...BRAIN_EXACT, ...ROUTE_ONLY];

/** Whether `pathname` is one of the brain paths the rewrites publish, with or without the route's own prefix. */
export function isBrainPath(pathname: string): boolean {
  const path = pathname.startsWith(`${PROXY_PREFIX}/`) ? pathname.slice(PROXY_PREFIX.length) : pathname;
  if (BRAIN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return true;
  const parts = path.split("/");
  return ROUTE_EXACT.some((exact) => {
    const want = exact.split("/");
    return want.length === parts.length && want.every((segment, i) => (segment.startsWith(":") ? parts[i] !== "" : segment === parts[i]));
  });
}

/** Brain's private address for forwarding, or null when this install uses two addresses. */
export function brainProxyTarget(env: Record<string, string | undefined> = process.env): URL | null {
  const raw = env.BRAIN_PROXY_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

// Headers that belong to one hop, never forwarded either way (`expect` too: curl sends 100-continue on a big body and fetch refuses it). `content-encoding` and `content-length` go on the way back:
// the body is read decoded.
const HOP = ["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "host", "expect"];
// Forwarding metadata the route itself builds. X-Forwarded-For stays: brain uses the rightmost address, which the public edge appends.
const FORWARDED = ["forwarded", "x-forwarded-host", "x-forwarded-proto", "x-real-ip"];

/** The request headers for brain: the caller's own, plus where the request really came from. */
export function toBrainHeaders(incoming: Headers, host: string | null, proto: string | null): Headers {
  const out = new Headers();
  incoming.forEach((value, key) => {
    const k = key.toLowerCase();
    if (!HOP.includes(k) && !FORWARDED.includes(k)) out.set(key, value);
  });
  // The body is passed on as it is: compressing is left to the edge.
  out.set("accept-encoding", "identity");
  if (host) out.set("x-forwarded-host", host);
  if (proto) out.set("x-forwarded-proto", proto);
  return out;
}

/** What brain answered, as the browser gets it: no hop headers, no encoding or length of a body that was decoded. */
export function toBrowserHeaders(upstream: Headers): Headers {
  const out = new Headers();
  upstream.forEach((value, key) => {
    const k = key.toLowerCase();
    if (!HOP.includes(k) && k !== "content-encoding" && k !== "content-length" && k !== "set-cookie") out.append(key, value);
  });
  // Several cookies stay several headers.
  for (const cookie of upstream.getSetCookie()) out.append("set-cookie", cookie);
  return out;
}

/** The address on brain for a request to `/brain-proxy/<path>?<query>`. */
export function brainAddress(target: URL, pathname: string, search: string): URL {
  const rest = pathname.startsWith(PROXY_PREFIX) ? pathname.slice(PROXY_PREFIX.length) : pathname;
  const base = target.pathname.replace(/\/+$/, "");
  return new URL(`${base}${rest}${search}`, target.origin);
}
