import { brainAddress, brainProxyTarget, isBrainPath, toBrainHeaders, toBrowserHeaders } from "@/lib/brain-proxy";
import { redactPath } from "@/lib/error-tracking";

// Brain's paths on web's own address (lib/brain-proxy.ts). next.config.ts rewrites each of them to /brain-proxy/<path>; this
// forwards the call to BRAIN_PROXY_URL, streaming the body each way (an upload is never held in memory) and passing redirects
// and cookies through untouched. With BRAIN_PROXY_URL unset it answers 404 and nothing leaves this server.
async function forward(req: Request): Promise<Response> {
  const target = brainProxyTarget();
  if (!target) return Response.json({ error: "not_found" }, { status: 404 });
  const url = new URL(req.url);
  // The route is reachable by its own address, so it enforces the same list next.config.ts rewrites.
  if (!isBrainPath(url.pathname)) return Response.json({ error: "not_found" }, { status: 404 });
  const upstream = brainAddress(target, url.pathname, url.search);
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method: req.method,
    headers: toBrainHeaders(req.headers, url.host, url.protocol.replace(":", "")),
    redirect: "manual",
    signal: req.signal,
    ...(hasBody ? { body: req.body, duplex: "half" as const } : {}),
  };
  try {
    const res = await fetch(upstream, init);
    return new Response(req.method === "HEAD" ? null : res.body, { status: res.status, statusText: res.statusText, headers: toBrowserHeaders(res.headers) });
  } catch (err) {
    console.error("brain-proxy: brain did not answer", req.method, redactPath(url.pathname), err instanceof Error ? err.message : String(err));
    return Response.json({ error: "brain_unreachable" }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const HEAD = forward;
export const OPTIONS = forward;
