// @vitest-environment node
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/brain-proxy/[...path]/route";
import { BRAIN_EXACT, BRAIN_PREFIXES, brainAddress, brainProxyTarget, brainRewrites, isBrainPath, toBrainHeaders } from "@/lib/brain-proxy";
import { config } from "@/proxy";

afterEach(() => vi.unstubAllEnvs());

describe("brainProxyTarget", () => {
  it("is off unless BRAIN_PROXY_URL is an http address", () => {
    expect(brainProxyTarget({})).toBeNull();
    expect(brainProxyTarget({ BRAIN_PROXY_URL: "  " })).toBeNull();
    expect(brainProxyTarget({ BRAIN_PROXY_URL: "not a url" })).toBeNull();
    expect(brainProxyTarget({ BRAIN_PROXY_URL: "ftp://brain" })).toBeNull();
    expect(brainProxyTarget({ BRAIN_PROXY_URL: "http://brain.railway.internal:8080" })?.host).toBe("brain.railway.internal:8080");
  });
});

describe("addresses and headers", () => {
  it("maps /brain-proxy/<path>?<query> to brain's address", () => {
    const target = new URL("http://brain:8080");
    expect(brainAddress(target, "/brain-proxy/v1/me", "?a=1").href).toBe("http://brain:8080/v1/me?a=1");
    expect(brainAddress(new URL("http://brain:8080/"), "/brain-proxy/mcp/sr_x", "").href).toBe("http://brain:8080/mcp/sr_x");
  });

  it("drops hop and caller-chosen forwarding headers and says where the call came from", () => {
    const out = toBrainHeaders(
      new Headers({
        cookie: "a=b",
        connection: "close",
        host: "x",
        authorization: "Bearer t",
        "accept-encoding": "gzip",
        expect: "100-continue",
        forwarded: "for=203.0.113.9;proto=http",
        "x-forwarded-for": "203.0.113.9",
        "x-forwarded-host": "evil.test",
        "x-forwarded-proto": "http",
        "x-real-ip": "203.0.113.9",
      }),
      "socialreins.com",
      "https",
    );
    expect(out.get("cookie")).toBe("a=b");
    expect(out.get("authorization")).toBe("Bearer t");
    expect(out.get("connection")).toBeNull();
    expect(out.get("host")).toBeNull();
    expect(out.get("expect")).toBeNull();
    expect(out.get("accept-encoding")).toBe("identity");
    expect(out.get("forwarded")).toBeNull();
    expect(out.get("x-real-ip")).toBeNull();
    expect(out.get("x-forwarded-for")).toBe("203.0.113.9");
    expect(out.get("x-forwarded-host")).toBe("socialreins.com");
    expect(out.get("x-forwarded-proto")).toBe("https");
  });
});

describe("rewrites and the proxy matcher", () => {
  it("rewrite every brain path to the route", () => {
    const rules = brainRewrites();
    expect(rules).toContainEqual({ source: "/v1/:rest*", destination: "/brain-proxy/v1/:rest*" });
    expect(rules).toContainEqual({ source: "/oauth/token", destination: "/brain-proxy/oauth/token" });
    expect(rules.map((r) => r.source)).not.toContain("/oauth/authorize");
    expect(rules.map((r) => r.source)).not.toContain("/connections/:rest*");
  });

  it("keep proxy.ts out of exactly those paths", () => {
    const re = new RegExp(`^${config.matcher}$`);
    const inProxy = (p: string) => re.test(p);
    for (const p of BRAIN_PREFIXES) {
      expect(inProxy(p), p).toBe(false);
      expect(inProxy(`${p}/deep/path`), p).toBe(false);
      expect(inProxy(`${p}x`), `${p}x is not brain's`).toBe(true);
    }
    for (const p of BRAIN_EXACT) expect(inProxy(p.replace(":network", "meta")), p).toBe(false);
    // Web's own pages stay with the proxy.
    for (const p of ["/", "/connections", "/oauth/authorize", "/docs/mcp", "/t/abc/connections", "/media-kit", "/v10"]) expect(inProxy(p), p).toBe(true);
  });

  it("forwards only the paths the rewrites publish", () => {
    for (const path of ["/v1", "/v1/posts", "/auth/magic/abc", "/mcp/sr_x", "/media/photo.jpg", "/connections/meta/redirect", "/oauth/authorize", "/openapi.json", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/mcp", "/brain-proxy/v1/posts"]) {
      expect(isBrainPath(path), path).toBe(true);
    }
    for (const path of ["/", "/internal-only-path", "/v10", "/health", "/connections/meta", "/connections/meta/redirect/x", "/openapi.json/x", "/t/acme/posts", "/brain-proxy/internal-only-path"]) {
      expect(isBrainPath(path), path).toBe(false);
    }
  });
});

describe("the forwarding route", () => {
  let server: Server;
  let base = "";
  const seen: { method?: string; url?: string; headers: IncomingMessage["headers"]; body: string }[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        seen.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() });
        if (req.url?.startsWith("/auth/magic")) {
          res.writeHead(302, { location: "https://example.test/welcome", "set-cookie": ["a=1; Path=/; HttpOnly", "b=2; Path=/"] });
          return res.end();
        }
        res.writeHead(201, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, echoed: Buffer.concat(chunks).length }));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());

  it("answers 404 and sends nothing when BRAIN_PROXY_URL is unset", async () => {
    vi.stubEnv("BRAIN_PROXY_URL", "");
    const before = seen.length;
    const res = await GET(new Request("http://web.test/brain-proxy/v1/me"));
    expect(res.status).toBe(404);
    expect(seen.length).toBe(before);
  });

  it("forwards method, path, query, body and headers, and returns brain's answer", async () => {
    vi.stubEnv("BRAIN_PROXY_URL", base);
    const res = await POST(
      new Request("http://web.test/brain-proxy/v1/posts?x=1", {
        method: "POST",
        body: JSON.stringify({ hello: "world" }),
        headers: {
          authorization: "Bearer sr_t",
          "content-type": "application/json",
          host: "web.test",
          forwarded: "for=203.0.113.9;proto=https",
          "x-forwarded-for": "203.0.113.9",
          "x-forwarded-host": "evil.test",
          "x-forwarded-proto": "https",
          "x-real-ip": "203.0.113.9",
        },
      }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, echoed: 17 });
    const last = seen.at(-1)!;
    expect(last.method).toBe("POST");
    expect(last.url).toBe("/v1/posts?x=1");
    expect(last.body).toBe('{"hello":"world"}');
    expect(last.headers.authorization).toBe("Bearer sr_t");
    expect(last.headers["x-forwarded-for"]).toBe("203.0.113.9");
    expect(last.headers["x-forwarded-host"]).toBe("web.test");
    expect(last.headers["x-forwarded-proto"]).toBe("http");
    expect(last.headers.forwarded).toBeUndefined();
    expect(last.headers["x-real-ip"]).toBeUndefined();
  });

  it("does not forward a path outside the public allowlist", async () => {
    vi.stubEnv("BRAIN_PROXY_URL", base);
    const before = seen.length;
    const res = await GET(new Request("http://web.test/brain-proxy/internal-only-path"));
    expect(res.status).toBe(404);
    expect(seen.length).toBe(before);
  });

  it("passes redirects and every cookie through untouched", async () => {
    vi.stubEnv("BRAIN_PROXY_URL", base);
    const res = await GET(new Request("http://web.test/brain-proxy/auth/magic?token=t"));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://example.test/welcome");
    expect(res.headers.getSetCookie()).toEqual(["a=1; Path=/; HttpOnly", "b=2; Path=/"]);
  });

  it("answers 502 when brain cannot be reached", async () => {
    vi.stubEnv("BRAIN_PROXY_URL", "http://127.0.0.1:1");
    const res = await GET(new Request("http://web.test/brain-proxy/v1/me"));
    expect(res.status).toBe(502);
  });

  it("never writes a token path to the log when brain cannot be reached", async () => {
    vi.stubEnv("BRAIN_PROXY_URL", "http://127.0.0.1:1");
    const token = "0123456789abcdef".repeat(4);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await GET(new Request(`http://web.test/brain-proxy/v1/public/review/${token}`));
      expect(res.status).toBe(502);
      expect(logged).toHaveBeenCalled();
      const line = logged.mock.calls.flat().map(String).join(" ");
      expect(line).not.toContain(token);
      expect(line).toContain("/v1/public/review/{token}");
    } finally {
      logged.mockRestore();
    }
  });
});
